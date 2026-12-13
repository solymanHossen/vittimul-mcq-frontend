import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { addPrerequisiteSchema } from "@/lib/validators/platform"
import { wouldCreatePrerequisiteCycle } from "@/lib/engine/curriculum"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleAddPrerequisite(request: NextRequest) {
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

  const body = await parseValidatedBody(request, addPrerequisiteSchema)
  if (!body.ok) {
    return body.response
  }

  const state = getPlatformState()
  const { topicId, prerequisiteId } = body.data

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

export const POST = withApiGuard(handleAddPrerequisite, {
  rateLimit: { scope: "curriculum-prereq", ...RATE_LIMIT_POLICIES.adminMutation },
})
