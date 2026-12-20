import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getExamVideoGateForUser } from "@/lib/server/video-gate-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleGetExamVideoGate(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params
  const challengeId = request.nextUrl.searchParams.get("challengeId") || null

  const gate = await getExamVideoGateForUser(auth.user.id, examId, challengeId)
  if (!gate) {
    return apiError("Exam not found.", 404, "EXAM_NOT_FOUND")
  }

  return apiSuccess({ gate }, "Exam video lesson status retrieved.")
}

export const GET = withApiGuard(handleGetExamVideoGate, {
  rateLimit: { scope: "exam-video-gate", ...RATE_LIMIT_POLICIES.read },
})
