import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { hubDb } from "@/lib/server/hub-db"
import { planService } from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

/**
 * Starts or resumes an isolated Archive Practice attempt (`isRanked: false`, `isArchivePractice: true`).
 * Never affects official live-exam leaderboards while preserving full answer review & FSRS progress.
 */
async function handleStartArchivePractice(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params

  const isResuming = await hubDb.attempts.hasActiveInProgress(
    auth.user.id,
    examId,
    null
  )
  if (!isResuming) {
    const quota = await planService.assertDailyQuota(auth.user, "EXAM")
    if (!quota.allowed) {
      return apiError(quota.message, quota.status, quota.code)
    }
  }

  const result = await archiveService.startArchivePractice(auth.user.id, examId)
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const { attempt, exam } = result
  return apiSuccess(
    {
      attempt: {
        id: attempt.id,
        examId: attempt.examId,
        examTitle: attempt.examTitle,
        examType: attempt.examType,
        isRanked: false,
        isArchivePractice: true,
        status: attempt.status,
        durationMin: exam.durationMin,
        marksPerCorrectCenti: attempt.marksPerCorrectCenti,
        negativeMarkCenti: attempt.negativeMarkCenti,
        startedAtMs: attempt.startedAtMs,
        expiresAtMs: attempt.expiresAtMs,
        questions: attempt.liveQuestions ?? [],
      },
    },
    result.resumed
      ? "Resumed archive practice session."
      : "Archive practice attempt started.",
    result.resumed ? 200 : 201
  )
}

export const POST = withApiGuard(handleStartArchivePractice, {
  rateLimit: { scope: "archive-practice-start", ...RATE_LIMIT_POLICIES.mutation },
})
