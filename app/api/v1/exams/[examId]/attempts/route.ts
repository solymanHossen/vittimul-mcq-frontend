import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { startAttemptSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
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
  const contentLength = request.headers.get("content-length")
  if (contentLength && Number(contentLength) > 0) {
    const body = await parseJsonBody(request)
    if (!body.ok) {
      return apiError("Invalid JSON request body", 400, "INVALID_JSON")
    }
    const parsed = startAttemptSchema.safeParse(body.data)
    if (!parsed.success) {
      return apiValidationError(parsed.error)
    }
    challengeId = parsed.data.challengeId ?? null
  }

  const result = await hubDb.attempts.startForExam(
    auth.user.id,
    examId,
    challengeId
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
        status: attempt.status,
        durationMin: exam.durationMin,
        marksPerCorrectCenti: attempt.marksPerCorrectCenti,
        negativeMarkCenti: attempt.negativeMarkCenti,
        startedAtMs: attempt.startedAtMs,
        expiresAtMs: attempt.expiresAtMs,
        questions: attempt.liveQuestions ?? [],
      },
    },
    "Attempt started.",
    201
  )
}

export const POST = withApiGuard(handleStartAttempt, {
  rateLimit: { scope: "attempt-start", ...RATE_LIMIT_POLICIES.mutation },
})
