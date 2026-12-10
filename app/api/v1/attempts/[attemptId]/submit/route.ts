import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { submitAttemptSchema } from "@/lib/validators/platform"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ attemptId: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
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
  const enrichedReview = graded.gradedQuestions.map((gq) => {
    const q = questionsById.get(gq.questionId)
    return {
      ...gq,
      statement: q?.statement ?? "",
      explanation: q?.explanation ?? "",
      options: q?.options ?? [],
      examSourceNames: q?.examSourceNames ?? [],
    }
  })

  return apiSuccess(
    {
      attempt: {
        id: graded.id,
        examId: graded.examId,
        examTitle: graded.examTitle,
        status: graded.status,
        durationSec: graded.durationSec,
        totalCorrect: graded.totalCorrect,
        totalWrong: graded.totalWrong,
        totalSkipped: graded.totalSkipped,
        finalScoreCenti: graded.finalScoreCenti,
        whatIfNoGuessScoreCenti: graded.whatIfNoGuessScoreCenti,
        secondThoughtLossCenti: graded.secondThoughtLossCenti,
        tabSwitchCount: graded.tabSwitchCount,
        review: enrichedReview,
      },
    },
    "Attempt graded and submitted."
  )
}
