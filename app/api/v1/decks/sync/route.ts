import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import {
  bumpDailyActivityPrisma,
  getDhakaDateForDb,
  isMemoryTestMode,
} from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { updateMemoryDeckCard } from "@/lib/server/deck-memory-store"
import {
  ankiStudyPrefsSchema,
  ankiSyncBatchSchema,
} from "@/lib/validators/platform"
import {
  DEFAULT_ANKI_PREFS,
  normalizeAnkiPrefs,
  type AnkiStudyPrefs,
  type AnkiSyncBatchResult,
} from "@/lib/anki-sync"
import { FSRS_SCHEDULER_VERSION, scheduleFsrsReview } from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { Prisma } from "@/lib/generated/prisma/client"
import type { UserQuestionProgress } from "@/types/domain"

const globalMem = globalThis as unknown as {
  __vittimulMemoryAnkiPrefs?: Map<string, AnkiStudyPrefs>
  __vittimulMemoryAnkiEvents?: Set<string>
}

function getMemPrefsStore() {
  if (!globalMem.__vittimulMemoryAnkiPrefs) {
    globalMem.__vittimulMemoryAnkiPrefs = new Map()
  }
  if (!globalMem.__vittimulMemoryAnkiEvents) {
    globalMem.__vittimulMemoryAnkiEvents = new Set()
  }
  return {
    prefs: globalMem.__vittimulMemoryAnkiPrefs,
    events: globalMem.__vittimulMemoryAnkiEvents,
  }
}

async function handleGetSyncSettings(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const nowMs = Date.now()
  if (isMemoryTestMode()) {
    const store = getMemPrefsStore()
    const prefs = store.prefs.get(auth.user.id) ?? { ...DEFAULT_ANKI_PREFS }
    return apiSuccess(
      { prefs, serverTimeMs: nowMs },
      "Sync settings retrieved."
    )
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { ankiPrefs: true },
  })
  const prefs = normalizeAnkiPrefs(user?.ankiPrefs)
  return apiSuccess(
    { prefs, serverTimeMs: nowMs },
    "Sync settings retrieved."
  )
}

async function handleUpdateSyncSettings(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, ankiStudyPrefsSchema)
  if (!body.ok) return body.response

  const normalized = normalizeAnkiPrefs(body.data)
  const nowMs = Date.now()

  if (isMemoryTestMode()) {
    getMemPrefsStore().prefs.set(auth.user.id, normalized)
    return apiSuccess(
      { prefs: normalized, serverTimeMs: nowMs },
      "Sync settings saved."
    )
  }

  await prisma.user.update({
    where: { id: auth.user.id },
    data: { ankiPrefs: normalized as unknown as Prisma.InputJsonValue },
  })

  return apiSuccess(
    { prefs: normalized, serverTimeMs: nowMs },
    "Sync settings saved."
  )
}

async function handleBatchSync(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, ankiSyncBatchSchema)
  if (!body.ok) return body.response

  const nowMs = Date.now()
  const syncedKeys: string[] = []
  const deduplicatedKeys: string[] = []
  const lockedKeys: string[] = []
  const missingKeys: string[] = []
  const failedKeys: string[] = []

  // Sort oldest-first so repeated ratings on the same card replay accurately
  const ratings = [...body.data.ratings].sort(
    (a, b) => (a.reviewedAtMs ?? nowMs) - (b.reviewedAtMs ?? nowMs)
  )

  if (isMemoryTestMode()) {
    const store = getMemPrefsStore()
    for (const item of ratings) {
      if (store.events.has(item.eventKey)) {
        deduplicatedKeys.push(item.eventKey)
        continue
      }
      const res = updateMemoryDeckCard(auth.user.id, item.deckId, item.cardId, {
        rating: item.rating,
      })
      if (res.ok) {
        store.events.add(item.eventKey)
        syncedKeys.push(item.eventKey)
      } else if (res.code === "LIVE_EXAM_IN_PROGRESS") {
        lockedKeys.push(item.eventKey)
      } else if (res.status === 404) {
        missingKeys.push(item.eventKey)
      } else {
        failedKeys.push(item.eventKey)
      }
    }
    const payload: AnkiSyncBatchResult = {
      syncedKeys,
      deduplicatedKeys,
      lockedKeys,
      missingKeys,
      failedKeys,
      serverTimeMs: nowMs,
    }
    return apiSuccess(payload, "Batch sync complete.")
  }

  const { hasActiveRankedOrLive } = await getActiveExamLockState(
    auth.user.id,
    nowMs
  )

  // Prefetch existing review event keys so retries are strictly idempotent
  const incomingKeys = ratings.map((r) => r.eventKey)
  const existingEvents = await prisma.reviewEvent.findMany({
    where: { eventKey: { in: incomingKeys } },
    select: { eventKey: true },
  })
  const seenKeys = new Set(existingEvents.map((e) => e.eventKey))

  let newlySyncedCount = 0
  let totalPointsDelta = 0
  const todayDbDate = getDhakaDateForDb(nowMs)
  const existingDaily = await prisma.dailyLearningActivity.findUnique({
    where: { userId_day: { userId: auth.user.id, day: todayDbDate } },
    select: { reviewsCompleted: true },
  })
  let dailyReviewsSoFar = existingDaily?.reviewsCompleted ?? 0

  for (const item of ratings) {
    if (seenKeys.has(item.eventKey)) {
      deduplicatedKeys.push(item.eventKey)
      continue
    }

    try {
      const card = await prisma.studyDeckCard.findFirst({
        where: {
          id: item.cardId,
          deckId: item.deckId,
          userId: auth.user.id,
        },
      })
      if (!card) {
        missingKeys.push(item.eventKey)
        continue
      }

      if (card.questionId && hasActiveRankedOrLive) {
        lockedKeys.push(item.eventKey)
        continue
      }

      const reviewTs = Math.min(
        Math.max(item.reviewedAtMs ?? nowMs, nowMs - 30 * 86_400_000),
        nowMs
      )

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

      const updated = scheduleFsrsReview(current, item.rating, reviewTs)
      const wasDue =
        card.lastReviewedAt === null || card.nextReviewAt.getTime() <= reviewTs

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
            lastReviewedAt: new Date(reviewTs),
          },
        })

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
              lastReviewedAt: new Date(reviewTs),
            },
            update: {
              repetitions: updated.repetitions,
              intervalDays: updated.intervalDays,
              easeFactor: updated.easeFactor,
              stability: updated.stability,
              difficulty: updated.difficulty,
              mistakeCount: updated.mistakeCount,
              nextReviewAt: new Date(updated.nextReviewAtMs),
              lastReviewedAt: new Date(reviewTs),
            },
          })

          await tx.reviewEvent.create({
            data: {
              userId: auth.user.id,
              questionId: card.questionId,
              eventKey: item.eventKey.slice(0, 64),
              rating: item.rating,
              schedulerVersion: FSRS_SCHEDULER_VERSION,
              beforeState: {
                repetitions: current.repetitions,
                intervalDays: current.intervalDays,
                stability: current.stability,
                difficulty: current.difficulty,
              },
              afterState: {
                repetitions: updated.repetitions,
                intervalDays: updated.intervalDays,
                stability: updated.stability,
                difficulty: updated.difficulty,
              },
              reviewedAt: new Date(reviewTs),
            },
          })
        }
      })

      seenKeys.add(item.eventKey)
      syncedKeys.push(item.eventKey)
      newlySyncedCount += 1
      if (card.questionId !== null && wasDue && dailyReviewsSoFar < 60) {
        totalPointsDelta += 2
        dailyReviewsSoFar += 1
      }
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : ""
      if (code === "P2002") {
        seenKeys.add(item.eventKey)
        deduplicatedKeys.push(item.eventKey)
      } else {
        failedKeys.push(item.eventKey)
      }
    }
  }

  if (totalPointsDelta > 0) {
    await prisma.user.update({
      where: { id: auth.user.id },
      data: { contributorPoints: { increment: totalPointsDelta } },
    })
  }

  if (newlySyncedCount > 0) {
    await bumpDailyActivityPrisma(
      auth.user.id,
      newlySyncedCount,
      newlySyncedCount * 25,
      newlySyncedCount
    )
  }

  const payload: AnkiSyncBatchResult = {
    syncedKeys,
    deduplicatedKeys,
    lockedKeys,
    missingKeys,
    failedKeys,
    serverTimeMs: nowMs,
  }

  return apiSuccess(
    payload,
    newlySyncedCount > 0
      ? `Synced ${newlySyncedCount} review${newlySyncedCount === 1 ? "" : "s"} to database.`
      : lockedKeys.length > 0
        ? "Some reviews are paused until your live exam ends."
        : "Already up to date."
  )
}

export const GET = withApiGuard(handleGetSyncSettings, {
  rateLimit: { scope: "decks-sync-read", ...RATE_LIMIT_POLICIES.read },
})

export const PUT = withApiGuard(handleUpdateSyncSettings, {
  rateLimit: { scope: "decks-sync-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const POST = withApiGuard(handleBatchSync, {
  rateLimit: { scope: "decks-sync-batch", ...RATE_LIMIT_POLICIES.mutation },
})
