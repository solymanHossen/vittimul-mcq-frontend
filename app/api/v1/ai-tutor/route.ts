import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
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

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await hubDb.aiTutor.listSessions(auth.user.id)
  return apiSuccess(result, "AI Tutor sessions retrieved.")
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

  if (parsed.data.action === "NEW_SESSION") {
    const session = await hubDb.aiTutor.createSession(auth.user.id)
    return apiSuccess({ session }, "New AI Tutor session created.", 201)
  }

  const { sessionId, message } = parsed.data
  const result = await hubDb.aiTutor.sendMessage(
    auth.user.id,
    sessionId,
    message
  )
  return apiSuccess(result, "AI Tutor replied.")
}
