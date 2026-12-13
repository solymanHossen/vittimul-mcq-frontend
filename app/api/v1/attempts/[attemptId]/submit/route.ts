import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { submitAttemptSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ attemptId: string }>
}

async function handleSubmitAttempt(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { attemptId } = await context.params
  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = submitAttemptSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const result = await hubDb.attempts.submitAttempt(
    auth.user.id,
    auth.user.name ?? auth.user.email,
    attemptId,
    parsed.data
  )

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const { graded, questionsById } = result
  const explanations: Record<
    string,
    {
      statement: string
      explanation: string
      correctOptionKey: string
      options: Array<{ optionKey: string; label: string; isCorrect: boolean }>
    }
  > = {}

  const enrichedReview = graded.gradedQuestions.map((gq) => {
    const q = questionsById.get(gq.questionId)
    const statement = q?.statement ?? ""
    const explanation = q?.explanation ?? ""
    const options = q?.options ?? []
    explanations[gq.questionId] = {
      statement,
      explanation,
      correctOptionKey: gq.correctOptionKey,
      options: options.map((o) => ({
        optionKey: o.optionKey,
        label: o.label,
        isCorrect: o.isCorrect,
      })),
    }
    return {
      ...gq,
      statement,
      explanation,
      options,
      examSourceNames: q?.examSourceNames ?? [],
    }
  })

  return apiSuccess(
    {
      attempt: {
        id: graded.id,
        userId: graded.userId,
        examId: graded.examId,
        examTitle: graded.examTitle,
        examType: graded.examType,
        examRevisionVersion: graded.examRevisionVersion,
        status: graded.status,
        marksPerCorrectCenti: graded.marksPerCorrectCenti,
        negativeMarkCenti: graded.negativeMarkCenti,
        startedAtMs: graded.startedAtMs,
        expiresAtMs: graded.expiresAtMs,
        submittedAtMs: graded.submittedAtMs,
        durationSec: graded.durationSec,
        totalCorrect: graded.totalCorrect,
        totalWrong: graded.totalWrong,
        totalSkipped: graded.totalSkipped,
        finalScoreCenti: graded.finalScoreCenti,
        whatIfNoGuessScoreCenti: graded.whatIfNoGuessScoreCenti,
        secondThoughtLossCenti: graded.secondThoughtLossCenti,
        tabSwitchCount: graded.tabSwitchCount,
        gradedQuestions: graded.gradedQuestions,
        review: enrichedReview,
      },
      explanations,
    },
    "Attempt graded and submitted."
  )
}

export const POST = withApiGuard(handleSubmitAttempt, {
  rateLimit: { scope: "attempt-submit", ...RATE_LIMIT_POLICIES.mutation },
})
