import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import { submitAttemptSchema } from "@/lib/validators/platform"
import { gradeExamAttempt } from "@/lib/engine/scoring"
import { createInitialProgress, scheduleFsrsReview } from "@/lib/engine/fsrs"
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
  const state = getPlatformState()
  const attemptIdx = state.attempts.findIndex((a) => a.id === attemptId)
  if (attemptIdx === -1) {
    return apiError("Attempt not found.", 404, "ATTEMPT_NOT_FOUND")
  }

  const existing = state.attempts[attemptIdx]!
  if (existing.userId !== auth.user.id) {
    return apiError(
      "You cannot submit another user's attempt.",
      403,
      "FORBIDDEN"
    )
  }

  // Terminal-state immutability guard (prevents post-submit tampering)
  if (existing.status !== "IN_PROGRESS") {
    return apiError(
      "This attempt has already been submitted and is locked.",
      409,
      "ATTEMPT_ALREADY_SUBMITTED"
    )
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = submitAttemptSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const exam = state.exams.find((e) => e.id === existing.examId)
  if (!exam) {
    return apiError("Associated exam not found.", 404, "EXAM_NOT_FOUND")
  }

  const answerByQid = new Map(
    parsed.data.answers.map((a) => [a.questionId, a])
  )

  const mergedLiveQuestions = (existing.liveQuestions ?? []).map((lq) => {
    const ans = answerByQid.get(lq.questionId)
    if (!ans) return lq
    return {
      ...lq,
      selectedOptionKey: ans.selectedOptionKey,
      firstSelectedOptionKey: ans.firstSelectedOptionKey,
      eliminatedOptionKeys: ans.eliminatedOptionKeys,
      confidence: ans.confidence,
      timeSpentSec: ans.timeSpentSec,
      changedCount: ans.changedCount,
    }
  })

  const submittedAtMs = Date.now()
  const graded = gradeExamAttempt({
    attemptId: existing.id,
    userId: auth.user.id,
    exam,
    liveQuestions: mergedLiveQuestions,
    answerKeyPool: state.questions,
    startedAtMs: existing.startedAtMs,
    expiresAtMs: existing.expiresAtMs,
    submittedAtMs,
    tabSwitchCount: parsed.data.tabSwitchCount,
    status: parsed.data.status,
    challengeId: existing.challengeId,
  })

  state.attempts[attemptIdx] = graded

  // Update FSRS progress for each answered question
  const progressMap = getUserProgressMap(auth.user.id)
  for (const gq of graded.gradedQuestions) {
    if (gq.isCorrect === null) continue
    const current =
      progressMap[gq.questionId] ??
      createInitialProgress(gq.questionId, submittedAtMs)
    const rating = gq.isCorrect ? (gq.confidence === "SURE" ? 3 : 2) : 1
    progressMap[gq.questionId] = scheduleFsrsReview(
      current,
      rating,
      submittedAtMs
    )
  }

  // Record leaderboard entry if linked to an OPEN friend challenge
  if (graded.challengeId) {
    const challenge = state.challenges.find((c) => c.id === graded.challengeId)
    if (challenge && challenge.status === "OPEN") {
      if (!challenge.participantIds.includes(auth.user.id)) {
        challenge.participantIds.push(auth.user.id)
      }
      const existingEntryIdx = challenge.entries.findIndex(
        (e) => e.userId === auth.user.id
      )
      const entry = {
        userId: auth.user.id,
        displayName: auth.user.name || auth.user.email,
        finalScoreCenti: graded.finalScoreCenti,
        durationSec: graded.durationSec,
        submittedAtMs,
      }
      if (existingEntryIdx >= 0) {
        challenge.entries[existingEntryIdx] = entry
      } else {
        challenge.entries.push(entry)
      }
      challenge.entries.sort((a, b) =>
        b.finalScoreCenti !== a.finalScoreCenti
          ? b.finalScoreCenti - a.finalScoreCenti
          : a.durationSec - b.durationSec
      )
    }
  }

  // Attach full explanations & answer keys now that the attempt is SUBMITTED
  const explanationsByQuestionId: Record<
    string,
    { statement: string; explanation: string; correctOptionKey: string }
  > = {}
  for (const gq of graded.gradedQuestions) {
    const q = state.questions.find((item) => item.id === gq.questionId)
    if (q) {
      explanationsByQuestionId[q.id] = {
        statement: q.statement,
        explanation: q.explanation,
        correctOptionKey: gq.correctOptionKey,
      }
    }
  }

  return apiSuccess(
    {
      attempt: graded,
      explanations: explanationsByQuestionId,
    },
    "Exam graded successfully."
  )
}
