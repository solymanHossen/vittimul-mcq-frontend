import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getExamResultForUser } from "@/lib/server/live-result-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleGetExamResult(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params
  const attemptId = request.nextUrl.searchParams.get("attemptId")

  const result = await getExamResultForUser(auth.user.id, examId, {
    attemptId,
  })
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    {
      resultPublished: result.resultPublished,
      resultReleaseAtMs: result.resultReleaseAtMs,
      participantCount: result.participantCount,
      attempt: result.attempt,
      meritList: result.meritList,
      explanations: result.explanations,
    },
    result.resultPublished
      ? "Exam result and merit list retrieved."
      : "Submission confirmed. Results will be published when the live exam closes."
  )
}

export const GET = withApiGuard(handleGetExamResult, {
  rateLimit: { scope: "exam-result-read", ...RATE_LIMIT_POLICIES.read },
})
