import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import {
  getExamParticipantCount,
  getLiveExamMeritList,
} from "@/lib/server/live-result-service"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import { submitAttemptSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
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
  const parsed = await parseValidatedBody(request, submitAttemptSchema)
  if (!parsed.ok) return parsed.response

  const result = await hubDb.attempts.submitAttempt(
    auth.user.id,
    auth.user.name ?? auth.user.email,
    attemptId,
    parsed.data
  )

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const { graded, questionsById, examStatus, examEndsAtMs } = result
  const participantCount = await getExamParticipantCount(graded.examId)
  const sealed = isLiveExamResultSealed({
    type: graded.examType,
    status: examStatus,
    endsAtMs: examEndsAtMs,
  })

  // Anti-leak enforcement: while a windowed Live Model Test is still running,
  // never return correct answers, explanations, right/wrong flags, or score.
  if (sealed && typeof examEndsAtMs === "number") {
    const totalAnswered = graded.totalCorrect + graded.totalWrong
    const totalQuestions = totalAnswered + graded.totalSkipped
    return apiSuccess(
      {
        resultPublished: false,
        resultReleaseAtMs: examEndsAtMs,
        participantCount,
        attempt: {
          id: graded.id,
          userId: graded.userId,
          examId: graded.examId,
          examTitle: graded.examTitle,
          examType: graded.examType,
          status: graded.status,
          startedAtMs: graded.startedAtMs,
          expiresAtMs: graded.expiresAtMs,
          submittedAtMs: graded.submittedAtMs,
          durationSec: graded.durationSec,
          totalAnswered,
          totalSkipped: graded.totalSkipped,
          totalQuestions,
          tabSwitchCount: graded.tabSwitchCount,
        },
        meritList: null,
        explanations: {},
      },
      "Answers submitted and sealed. Official result and merit list will publish once the live exam closes."
    )
  }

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

  const meritList =
    graded.examType === "LIVE_MODEL_TEST"
      ? await getLiveExamMeritList(graded.examId, auth.user.id)
      : null

  return apiSuccess(
    {
      resultPublished: true,
      resultReleaseAtMs: examEndsAtMs,
      participantCount,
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
      meritList,
      explanations,
    },
    "Attempt graded and submitted."
  )
}

export const POST = withApiGuard(handleSubmitAttempt, {
  rateLimit: { scope: "attempt-submit", ...RATE_LIMIT_POLICIES.mutation },
})
