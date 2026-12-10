import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { generateLocalTutorReply, getHubState } from "@/lib/server/hub-store"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { AiTutorSession } from "@/types/domain"

const tutorActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("NEW_SESSION"),
  }),
  z.object({
    action: z.literal("SEND_MESSAGE"),
    sessionId: z.string().optional(),
    message: z.string().trim().min(1, "Please enter a question").max(2000),
  }),
])

function ensureDefaultSession(userId: string): AiTutorSession[] {
  const hub = getHubState()
  const existing = hub.aiSessions.filter((s) => s.userId === userId)
  if (existing.length > 0) {
    return existing.sort((a, b) => b.updatedAtMs - a.updatedAtMs)
  }
  const now = Date.now()
  const fresh: AiTutorSession = {
    id: `ais_${randomUUID().slice(0, 10)}`,
    userId,
    title: "New Conversation",
    messages: [],
    createdAtMs: now,
    updatedAtMs: now,
  }
  hub.aiSessions.unshift(fresh)
  return [fresh]
}

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const sessions = ensureDefaultSession(auth.user.id)
  const totalUserMessages = sessions.reduce(
    (sum, s) => sum + s.messages.filter((m) => m.role === "user").length,
    0
  )

  return apiSuccess(
    {
      sessions,
      usageCount: totalUserMessages,
      dailyLimit: 50,
    },
    "AI Tutor sessions retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = tutorActionSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const hub = getHubState()
  const now = Date.now()

  if (parsed.data.action === "NEW_SESSION") {
    const session: AiTutorSession = {
      id: `ais_${randomUUID().slice(0, 10)}`,
      userId: auth.user.id,
      title: "New Conversation",
      messages: [],
      createdAtMs: now,
      updatedAtMs: now,
    }
    hub.aiSessions.unshift(session)
    return apiSuccess({ session }, "New AI Tutor session created.", 201)
  }

  const { sessionId, message } = parsed.data
  let session = sessionId
    ? hub.aiSessions.find(
        (s) => s.id === sessionId && s.userId === auth.user.id
      )
    : undefined

  if (!session) {
    session = {
      id: `ais_${randomUUID().slice(0, 10)}`,
      userId: auth.user.id,
      title: message.slice(0, 42),
      messages: [],
      createdAtMs: now,
      updatedAtMs: now,
    }
    hub.aiSessions.unshift(session)
  }

  if (session.messages.length === 0) {
    session.title =
      message.length > 42 ? `${message.slice(0, 42)}…` : message
  }

  const userMsg = {
    id: `aim_${randomUUID().slice(0, 10)}`,
    role: "user" as const,
    content: message,
    createdAtMs: now,
  }
  session.messages.push(userMsg)

  const generated = generateLocalTutorReply(message)
  const assistantMsg = {
    id: `aim_${randomUUID().slice(0, 10)}`,
    role: "assistant" as const,
    content: generated.reply,
    relatedTopic: generated.relatedTopic,
    createdAtMs: Date.now(),
  }
  session.messages.push(assistantMsg)
  session.updatedAtMs = assistantMsg.createdAtMs

  hub.xpBonusByUser[auth.user.id] = (hub.xpBonusByUser[auth.user.id] ?? 0) + 2

  return apiSuccess(
    {
      session,
      reply: assistantMsg,
    },
    "AI Tutor replied."
  )
}
