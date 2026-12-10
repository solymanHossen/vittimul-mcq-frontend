import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import { submitReviewSchema } from "@/lib/validators/platform"
import {
  buildReviewEventKey,
  createInitialProgress,
  FSRS_SCHEDULER_VERSION,
  previewFsrsIntervals,
  scheduleFsrsReview,
  selectDueMicroDrillIds,
} from "@/lib/engine/fsrs"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const state = getPlatformState()
  const progressMap = getUserProgressMap(auth.user.id)
  const now = Date.now()
  const published = state.questions.filter((q) => q.status === "PUBLISHED")

  const dueIds = selectDueMicroDrillIds(progressMap, published, now, 15)
  const byId = new Map(published.map((q) => [q.id, q]))

  const cards = dueIds
    .map((qId) => {
      const q = byId.get(qId)
      if (!q) return null
      const progress =
        progressMap[qId] ?? createInitialProgress(qId, now)
      return {
        question: {
          id: q.id,
          topicId: q.topicId,
          statement: q.statement,
          explanation: q.explanation,
          difficulty: q.difficulty,
          examSourceNames: q.examSourceNames,
          options: q.options,
        },
        progress,
        intervalPreviews: previewFsrsIntervals(progress, now),
      }
    })
    .filter(Boolean)

  return apiSuccess(
    {
      dueCount: cards.length,
      cards,
    },
    "FSRS review queue retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = submitReviewSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const state = getPlatformState()
  const question = state.questions.find(
    (q) => q.id === parsed.data.questionId && q.status === "PUBLISHED"
  )
  if (!question) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  const now = Date.now()
  const progressMap = getUserProgressMap(auth.user.id)
  const current =
    progressMap[question.id] ?? createInitialProgress(question.id, now)

  const bucketMinute = Math.floor(now / 60_000)
  const eventKey = buildReviewEventKey(
    auth.user.id,
    question.id,
    current.repetitions,
    bucketMinute
  )

  const duplicateEvent = state.reviewEvents.find(
    (e) => e.eventKey === eventKey
  )
  if (duplicateEvent) {
    return apiSuccess(
      {
        progress: current,
        event: duplicateEvent,
        deduplicated: true,
      },
      "Review already recorded."
    )
  }

  const updated = scheduleFsrsReview(current, parsed.data.rating, now)
  progressMap[question.id] = updated

  const event = {
    id: `rev_${randomUUID().slice(0, 12)}`,
    userId: auth.user.id,
    eventKey,
    questionId: question.id,
    rating: parsed.data.rating,
    schedulerVersion: FSRS_SCHEDULER_VERSION,
    reviewedAtMs: now,
    beforeIntervalDays: current.intervalDays,
    afterIntervalDays: updated.intervalDays,
  }
  state.reviewEvents.unshift(event)

  return apiSuccess(
    {
      progress: updated,
      event,
      deduplicated: false,
    },
    "FSRS review scheduled.",
    201
  )
}
