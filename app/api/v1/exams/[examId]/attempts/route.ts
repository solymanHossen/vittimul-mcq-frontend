import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { planService } from "@/lib/server/plan-service"
import { getExamVideoGateForUser } from "@/lib/server/video-gate-service"
import { startAttemptSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleStartAttempt(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params

  let challengeId: string | null = null
  let examMode: "IN_APP" | "OMR" = "IN_APP"
  const rawBody = await request.text()
  if (rawBody.trim().length > 0) {
    if (Buffer.byteLength(rawBody, "utf8") > 64 * 1024) {
      return apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
    }
    let jsonData: unknown
    try {
      jsonData = JSON.parse(rawBody)
    } catch {
      return apiError("Invalid JSON request body", 400, "INVALID_JSON")
    }
    if (!jsonData || typeof jsonData !== "object" || Array.isArray(jsonData)) {
      return apiError("Invalid JSON request body", 400, "INVALID_JSON")
    }
    const parsed = startAttemptSchema.safeParse(jsonData)
    if (!parsed.success) {
      return apiValidationError(parsed.error)
    }
    challengeId = parsed.data.challengeId ?? null
    examMode = parsed.data.examMode ?? "IN_APP"
  }

  const isResuming = await hubDb.attempts.hasActiveInProgress(
    auth.user.id,
    examId,
    challengeId
  )
  if (!isResuming) {
    const gate = await getExamVideoGateForUser(
      auth.user.id,
      examId,
      challengeId
    )
    if (gate && gate.videoLesson && gate.requireVideoBeforeExam && !gate.canStartExam) {
      return apiError(
        `Watch at least ${gate.minVideoWatchPercent}% of the video lesson before starting this MCQ exam.`,
        403,
        "VIDEO_PREREQUISITE_REQUIRED"
      )
    }
    const quota = await planService.assertDailyQuota(auth.user, "EXAM")
    if (!quota.allowed) {
      return apiError(quota.message, quota.status, quota.code)
    }
  }

  const result = await hubDb.attempts.startForExam(
    auth.user.id,
    examId,
    challengeId,
    { examMode }
  )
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
        examMode: attempt.examMode ?? examMode,
        isRanked: attempt.isRanked ?? true,
        isArchivePractice: attempt.isArchivePractice ?? false,
        status: attempt.status,
        durationMin: exam.durationMin,
        marksPerCorrectCenti: attempt.marksPerCorrectCenti,
        negativeMarkCenti: attempt.negativeMarkCenti,
        startedAtMs: attempt.startedAtMs,
        expiresAtMs: attempt.expiresAtMs,
        questions: attempt.liveQuestions ?? [],
      },
    },
    result.resumed ? "Resumed active attempt." : "Attempt started.",
    result.resumed ? 200 : 201
  )
}

export const POST = withApiGuard(handleStartAttempt, {
  rateLimit: { scope: "attempt-start", ...RATE_LIMIT_POLICIES.mutation },
})
