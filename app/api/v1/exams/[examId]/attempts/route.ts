import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { startAttemptSchema } from "@/lib/validators/platform"
import { buildLiveAttemptQuestions } from "@/lib/engine/scoring"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { ExamAttempt } from "@/types/domain"

interface RouteContext {
  params: Promise<{ examId: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params
  const state = getPlatformState()
  const exam = state.exams.find(
    (e) =>
      e.id === examId &&
      e.status === "PUBLISHED" &&
      (e.visibility === "PUBLIC" || e.ownerId === auth.user.id)
  )

  if (!exam) {
    return apiError("Exam not found.", 404, "EXAM_NOT_FOUND")
  }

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

  if (challengeId) {
    const challenge = state.challenges.find((c) => c.id === challengeId)
    if (!challenge) {
      return apiError("Challenge not found.", 404, "CHALLENGE_NOT_FOUND")
    }
    if (challenge.status !== "OPEN" || challenge.expiresAtMs <= Date.now()) {
      return apiError(
        "This challenge is closed or has expired.",
        400,
        "CHALLENGE_CLOSED"
      )
    }
  }

  const now = Date.now()
  const seed = (now ^ auth.user.id.length * 2654435761) >>> 0
  // Anti-Cheat DTO Stripper: removes isCorrect & explanation from options
  const liveQuestions = buildLiveAttemptQuestions(exam, state.questions, seed)

  const attempt: ExamAttempt = {
    id: `att_${randomUUID().slice(0, 12)}`,
    userId: auth.user.id,
    examId: exam.id,
    examTitle: exam.title,
    examType: exam.type,
    examRevisionVersion: exam.latestVersion,
    challengeId,
    status: "IN_PROGRESS",
    marksPerCorrectCenti: exam.marksPerCorrectCenti,
    negativeMarkCenti: exam.negativeMarkCenti,
    startedAtMs: now,
    expiresAtMs: now + exam.durationMin * 60 * 1000,
    submittedAtMs: null,
    durationSec: 0,
    totalCorrect: 0,
    totalWrong: 0,
    totalSkipped: 0,
    finalScoreCenti: 0,
    whatIfNoGuessScoreCenti: 0,
    secondThoughtLossCenti: 0,
    tabSwitchCount: 0,
    liveQuestions,
    gradedQuestions: [],
  }

  state.attempts.unshift(attempt)

  return apiSuccess(
    {
      attempt: {
        id: attempt.id,
        examId: attempt.examId,
        examTitle: attempt.examTitle,
        examType: attempt.examType,
        status: attempt.status,
        durationMin: exam.durationMin,
        marksPerCorrectCenti: exam.marksPerCorrectCenti,
        negativeMarkCenti: exam.negativeMarkCenti,
        startedAtMs: attempt.startedAtMs,
        expiresAtMs: attempt.expiresAtMs,
        questions: liveQuestions,
      },
    },
    "Live exam attempt started.",
    201
  )
}
