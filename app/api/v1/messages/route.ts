import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getUserChatThreads } from "@/lib/server/hub-store"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const sendMessageSchema = z.object({
  threadId: z.string().min(1),
  content: z.string().trim().min(1, "Message cannot be empty").max(1500),
})

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase()
  const threads = getUserChatThreads(auth.user.id)
  const filtered = q
    ? threads.filter(
        (t) =>
          t.participantName.toLowerCase().includes(q) ||
          t.participantHandle.toLowerCase().includes(q)
      )
    : threads

  return apiSuccess({ threads: filtered }, "Chat threads retrieved.")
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

  const parsed = sendMessageSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const threads = getUserChatThreads(auth.user.id)
  const thread = threads.find((t) => t.id === parsed.data.threadId)
  if (!thread) {
    return apiError("Conversation not found.", 404, "THREAD_NOT_FOUND")
  }

  const senderName = auth.user.name || auth.user.email.split("@")[0] || "You"
  const message = {
    id: `msg_${randomUUID().slice(0, 10)}`,
    senderId: auth.user.id,
    senderName,
    content: parsed.data.content,
    createdAtMs: Date.now(),
  }

  thread.messages.push(message)
  thread.lastMessagePreview = parsed.data.content
  thread.unreadCount = 0

  return apiSuccess({ thread, message }, "Message sent.", 201)
}
