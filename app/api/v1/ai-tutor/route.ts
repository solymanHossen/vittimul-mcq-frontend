import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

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

async function handleGetSessions(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await hubDb.aiTutor.listSessions(auth.user.id)
  return apiSuccess(result, "AI Tutor sessions retrieved.")
}

async function handlePostMessage(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, tutorActionSchema)
  if (!body.ok) {
    return body.response
  }

  if (body.data.action === "NEW_SESSION") {
    const session = await hubDb.aiTutor.createSession(auth.user.id)
    return apiSuccess({ session }, "New AI Tutor session created.", 201)
  }

  const { sessionId, message } = body.data
  const result = await hubDb.aiTutor.sendMessage(
    auth.user.id,
    sessionId,
    message
  )
  return apiSuccess(result, "AI Tutor replied.")
}

export const GET = withApiGuard(handleGetSessions, {
  rateLimit: { scope: "ai-tutor-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostMessage, {
  rateLimit: { scope: "ai-tutor", ...RATE_LIMIT_POLICIES.aiTutor },
})
