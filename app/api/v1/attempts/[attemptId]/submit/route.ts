import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import {
  getExamParticipantCount,
  getLiveExamMeritList,
} from "@/lib/server/live-result-service"
import {
  buildQuestionCrowdStats,
  buildSubjectMarkSheet,
} from "@/lib/server/ecosystem-service"
import { prisma } from "@/lib/server/prisma"
import { getPlatformState } from "@/lib/server/platform-store"
import { isMemoryTestMode } from "@/lib/server/hub-db"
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

  // Resolve subject lookup so we can render the Subject-Wise Mark Sheet immediately on submit
  const topicSubjectMap = new Map<string, { subjectId: string; subjectName: string }>()
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    for (const t of state.topics) {
      topicSubjectMap.set(t.id, {
        subjectId: t.subjectId,
        subjectName: subById.get(t.subjectId) ?? "General",
      })
    }
  } else {
    const topicIds = Array.from(
      new Set(
        graded.gradedQuestions
          .map((gq) => questionsById.get(gq.questionId)?.topicId)
          .filter((id): id is string => Boolean(id))
      )
    )
    if (topicIds.length > 0) {
      const topicRows = await prisma.topic.findMany({
        where: { id: { in: topicIds } },
        select: { id: true, subject: { select: { id: true, name: true } } },
      })
      for (const tr of topicRows) {
        topicSubjectMap.set(tr.id, {
          subjectId: tr.subject.id,
          subjectName: tr.subject.name,
        })
      }
    }
  }

  const enrichedReview = graded.gradedQuestions.map((gq) => {
    const q = questionsById.get(gq.questionId)
    const statement = q?.statement ?? ""
    const explanation = q?.explanation ?? ""
    const options = q?.options ?? []
    const subInfo = q?.topicId ? topicSubjectMap.get(q.topicId) : undefined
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
      subjectId: subInfo?.subjectId ?? "general",
      subjectName: subInfo?.subjectName ?? "General",
      options,
      examSourceNames: q?.examSourceNames ?? [],
      crowdStats: buildQuestionCrowdStats({
        totalAttempts: q?.stats?.totalAttempts ?? 0,
        totalCorrect: q?.stats?.totalCorrect ?? 0,
        totalSkipped: q?.stats?.totalSkipped ?? 0,
        optionCounts: q?.stats?.optionCounts,
        correctOptionKey: gq.correctOptionKey,
      }),
    }
  })

  const subjectMarkSheet = buildSubjectMarkSheet(
    enrichedReview.map((r) => ({
      subjectId: r.subjectId,
      subjectName: r.subjectName,
      isCorrect: r.isCorrect,
      awardedMarksCenti: r.awardedMarksCenti,
    }))
  )

  const meritList =
    graded.examType === "LIVE_MODEL_TEST" || graded.isArchivePractice
      ? await getLiveExamMeritList(graded.examId, auth.user.id, {
          hypotheticalScoreCenti: graded.finalScoreCenti,
          hypotheticalDurationSec: graded.durationSec,
          isArchivePractice: Boolean(graded.isArchivePractice),
        })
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
        examMode: graded.examMode ?? "IN_APP",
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
        subjectMarkSheet,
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
