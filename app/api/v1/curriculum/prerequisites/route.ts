import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { addPrerequisiteSchema } from "@/lib/validators/platform"
import { wouldCreatePrerequisiteCycle } from "@/lib/engine/curriculum"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

async function handleAddPrerequisite(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/curriculum/prerequisites",
    message: "Teacher or Admin role required.",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, addPrerequisiteSchema)
  if (!body.ok) return body.response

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
