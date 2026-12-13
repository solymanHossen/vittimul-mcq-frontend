import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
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

async function handleGetMessages(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim() || undefined
  const threads = await hubDb.messages.listThreads(auth.user.id, q)
  return apiSuccess({ threads }, "Chat threads retrieved.")
}

async function handlePostMessage(request: NextRequest) {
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

  const senderName = auth.user.name || auth.user.email.split("@")[0] || "You"
  const result = await hubDb.messages.sendMessage(
    auth.user.id,
    senderName,
    parsed.data.threadId,
    parsed.data.content
  )
  if (!result) {
    return apiError("Conversation not found.", 404, "THREAD_NOT_FOUND")
  }

  return apiSuccess(result, "Message sent.", 201)
}

export const GET = withApiGuard(handleGetMessages, {
  rateLimit: { scope: "messages-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostMessage, {
  rateLimit: { scope: "messages-write", ...RATE_LIMIT_POLICIES.mutation },
})
