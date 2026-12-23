import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import {
  deleteMemoryDeckCard,
  updateMemoryDeckCard,
} from "@/lib/server/deck-memory-store"
import { updateStudyDeckCardSchema } from "@/lib/validators/platform"
import {
  FSRS_SCHEDULER_VERSION,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { UserQuestionProgress } from "@/types/domain"

type RouteContext = { params: Promise<{ deckId: string; cardId: string }> }

async function handleUpdateDeckCard(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId, cardId } = await context.params
  const body = await parseValidatedBody(request, updateStudyDeckCardSchema)
  if (!body.ok) return body.response

  if (isMemoryTestMode()) {
    const res = updateMemoryDeckCard(auth.user.id, deckId, cardId, body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    return apiSuccess(res.data, res.message)
  }

  const card = await prisma.studyDeckCard.findFirst({
    where: { id: cardId, deckId, userId: auth.user.id },
  })
  if (!card) {
    return apiError("Card not found.", 404, "CARD_NOT_FOUND")
  }

  // 1. Move card to another deck
  if (body.data.targetDeckId && body.data.targetDeckId !== deckId) {
    const targetDeck = await prisma.studyDeck.findFirst({
      where: { id: body.data.targetDeckId, userId: auth.user.id },
      select: { id: true, name: true },
    })
    if (!targetDeck) {
      return apiError("Target deck not found.", 404, "DECK_NOT_FOUND")
    }
    if (card.questionId) {
      const duplicate = await prisma.studyDeckCard.findUnique({
        where: {
          deckId_questionId: {
            deckId: targetDeck.id,
            questionId: card.questionId,
          },
        },
        select: { id: true },
      })
      if (duplicate) {
        await prisma.studyDeckCard.delete({ where: { id: card.id } })
        return apiSuccess(
          { moved: true, deduplicated: true, targetDeckId: targetDeck.id },
          `Already in ${targetDeck.name}; removed duplicate.`
        )
      }
    }
    const moved = await prisma.studyDeckCard.update({
      where: { id: card.id },
      data: { deckId: targetDeck.id },
    })
    return apiSuccess(
      { card: moved, moved: true, targetDeckId: targetDeck.id },
      `Moved to ${targetDeck.name}.`
    )
  }

  // 2. Submit FSRS review rating (1..4)
  if (body.data.rating) {
    const now = Date.now()
    if (card.questionId) {
      const { hasActiveRankedOrLive } = await getActiveExamLockState(
        auth.user.id,
        now
      )
      if (hasActiveRankedOrLive) {
        return apiError(
          "MCQ review ratings are paused while a live exam is in progress.",
          403,
          "LIVE_EXAM_IN_PROGRESS"
        )
      }
    }
    const current: UserQuestionProgress = {
      questionId: card.questionId ?? card.id,
      schedulerVersion: card.schedulerVersion || FSRS_SCHEDULER_VERSION,
      repetitions: card.repetitions,
      intervalDays: card.intervalDays,
      easeFactor: card.easeFactor,
      stability: card.stability,
      difficulty: card.difficulty,
      mistakeCount: card.mistakeCount,
      isBookmarked: false,
      personalNote: card.note ?? "",
      nextReviewAtMs: card.nextReviewAt.getTime(),
      lastReviewedAtMs: card.lastReviewedAt
        ? card.lastReviewedAt.getTime()
        : null,
    }

    const updated = scheduleFsrsReview(current, body.data.rating, now)
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)

    await prisma.$transaction(async (tx) => {
      await tx.studyDeckCard.update({
        where: { id: card.id },
        data: {
          repetitions: updated.repetitions,
          intervalDays: updated.intervalDays,
          easeFactor: updated.easeFactor,
          stability: updated.stability,
          difficulty: updated.difficulty,
          mistakeCount: updated.mistakeCount,
          nextReviewAt: new Date(updated.nextReviewAtMs),
          lastReviewedAt: new Date(now),
        },
      })

      // Keep platform-wide UserQuestionProgress synced when reviewing a linked MCQ
      if (card.questionId) {
        await tx.userQuestionProgress.upsert({
          where: {
            userId_questionId: {
              userId: auth.user.id,
              questionId: card.questionId,
            },
          },
          create: {
            userId: auth.user.id,
            questionId: card.questionId,
            schedulerVersion: FSRS_SCHEDULER_VERSION,
            repetitions: updated.repetitions,
            intervalDays: updated.intervalDays,
            easeFactor: updated.easeFactor,
            stability: updated.stability,
            difficulty: updated.difficulty,
            mistakeCount: updated.mistakeCount,
            isBookmarked: false,
            nextReviewAt: new Date(updated.nextReviewAtMs),
            lastReviewedAt: new Date(now),
          },
          update: {
            repetitions: updated.repetitions,
            intervalDays: updated.intervalDays,
            easeFactor: updated.easeFactor,
            stability: updated.stability,
            difficulty: updated.difficulty,
            mistakeCount: updated.mistakeCount,
            nextReviewAt: new Date(updated.nextReviewAtMs),
            lastReviewedAt: new Date(now),
          },
        })
      }

      const dailyActivity = await tx.dailyLearningActivity.upsert({
        where: { userId_day: { userId: auth.user.id, day: today } },
        create: {
          userId: auth.user.id,
          day: today,
          studySec: 25,
          questionsAnswered: 1,
          reviewsCompleted: 1,
        },
        update: {
          studySec: { increment: 25 },
          questionsAnswered: { increment: 1 },
          reviewsCompleted: { increment: 1 },
        },
        select: { reviewsCompleted: true },
      })

      const wasDue =
        card.lastReviewedAt === null || card.nextReviewAt.getTime() <= now
      if (
        card.questionId !== null &&
        wasDue &&
        dailyActivity.reviewsCompleted <= 60
      ) {
        await tx.user.update({
          where: { id: auth.user.id },
          data: { contributorPoints: { increment: 2 } },
        })
      }
    })

    return apiSuccess({ progress: updated }, "Card review saved.")
  }

  // 3. Edit manual flashcard content
  if (card.questionId !== null) {
    return apiError(
      "Platform MCQ text cannot be edited directly.",
      400,
      "IMMUTABLE_MCQ_CARD"
    )
  }

  const edited = await prisma.studyDeckCard.update({
    where: { id: card.id },
    data: {
      ...(body.data.front !== undefined ? { front: body.data.front } : {}),
      ...(body.data.back !== undefined ? { back: body.data.back } : {}),
      ...(body.data.note !== undefined ? { note: body.data.note || null } : {}),
    },
  })

  return apiSuccess({ card: edited }, "Flashcard updated.")
}

async function handleDeleteDeckCard(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId, cardId } = await context.params
  if (isMemoryTestMode()) {
    const deleted = deleteMemoryDeckCard(auth.user.id, deckId, cardId)
    if (!deleted) {
      return apiError("Card not found.", 404, "CARD_NOT_FOUND")
    }
    return apiSuccess({ deletedId: cardId }, "Card removed from deck.")
  }
  const existing = await prisma.studyDeckCard.findFirst({
    where: { id: cardId, deckId, userId: auth.user.id },
    select: { id: true },
  })
  if (!existing) {
    return apiError("Card not found.", 404, "CARD_NOT_FOUND")
  }

  await prisma.studyDeckCard.delete({ where: { id: existing.id } })
  return apiSuccess({ deletedId: existing.id }, "Card removed from deck.")
}

export const PATCH = withApiGuard(handleUpdateDeckCard, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const DELETE = withApiGuard(handleDeleteDeckCard, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})
