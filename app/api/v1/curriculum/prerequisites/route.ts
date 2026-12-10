import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { addPrerequisiteSchema } from "@/lib/validators/platform"
import { wouldCreatePrerequisiteCycle } from "@/lib/engine/curriculum"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (
    auth.user.role !== "ADMIN" &&
    auth.user.role !== "SUPER_ADMIN" &&
    auth.user.role !== "TEACHER"
  ) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/curriculum/prerequisites" },
    })
    return apiError("Teacher or Admin role required.", 403, "FORBIDDEN")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = addPrerequisiteSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const state = getPlatformState()
  const { topicId, prerequisiteId } = parsed.data

  if (
    !state.topics.some((t) => t.id === topicId) ||
    !state.topics.some((t) => t.id === prerequisiteId)
  ) {
    return apiError("Topic or prerequisite not found.", 404, "TOPIC_NOT_FOUND")
  }

  if (
    wouldCreatePrerequisiteCycle(state.prerequisites, topicId, prerequisiteId)
  ) {
    return apiError(
      "Circular prerequisite detected. Curriculum graph must remain a DAG.",
      400,
      "CYCLE_DETECTED"
    )
  }

  const exists = state.prerequisites.some(
    (e) => e.topicId === topicId && e.prerequisiteId === prerequisiteId
  )
  if (!exists) {
    state.prerequisites.push({ topicId, prerequisiteId })
  }

  return apiSuccess(
    { edge: { topicId, prerequisiteId } },
    "Prerequisite added to curriculum DAG.",
    201
  )
}
