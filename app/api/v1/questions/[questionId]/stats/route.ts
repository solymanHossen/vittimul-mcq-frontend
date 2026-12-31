import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getQuestionCrowdStats } from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ questionId: string }>
}

async function handleGetQuestionStats(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { questionId } = await context.params
  const stats = await getQuestionCrowdStats(questionId)
  if (!stats) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  return apiSuccess({ questionId, stats }, "Question analytics retrieved.")
}

export const GET = withApiGuard(handleGetQuestionStats, {
  rateLimit: { scope: "question-stats-read", ...RATE_LIMIT_POLICIES.read },
})
