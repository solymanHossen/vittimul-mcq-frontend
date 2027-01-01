import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { getDhakaDateForDb, isMemoryTestMode } from "@/lib/server/hub-db"
import { listMemoryDecks, getMemoryDeckDetail } from "@/lib/server/deck-memory-store"
import {
  classifyDeckCardState,
  excludeReservedLiveExamQuestionsWhere,
  getActiveExamLockState,
} from "@/lib/server/review-helpers"
import { FSRS_SCHEDULER_VERSION, previewFsrsIntervals } from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"
import type { OptionKey, UserQuestionProgress } from "@/types/domain"
import type {
  DeckOverviewPayload,
  BrowseDeckCardItem,
} from "@/types/study-deck"

const WEEKDAY_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "Asia/Dhaka",
})

function formatDayLabel(ms: number, isToday: boolean): string {
  return isToday ? "Today" : WEEKDAY_FMT.format(new Date(ms))
}

async function handleGetDeckOverview(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const includeCards = request.nextUrl.searchParams.get("includeCards") === "1"
  const search = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase()
  const nowMs = Date.now()
  const nowDate = new Date(nowMs)

  if (isMemoryTestMode()) {
    const decks = listMemoryDecks(auth.user.id)
    let newCount = 0
    let learningCount = 0
    let dueCount = 0
    let totalCards = 0
    const browseCards: BrowseDeckCardItem[] = []

    for (const d of decks) {
      newCount += d.newCount
      learningCount += d.learningCount
      dueCount += d.dueCount
      totalCards += d.totalCards
      if (includeCards) {
        const detail = getMemoryDeckDetail(auth.user.id, d.id, {
          view: "cards",
          q: search || undefined,
        })
        if (detail.ok) {
          for (const c of detail.cards) {
            browseCards.push({ ...c, deckName: d.name })
          }
        }
      }
    }

    const futureDue = Array.from({ length: 7 }).map((_, i) => {
      const ts = nowMs + i * 86_400_000
      return {
        dayLabel: formatDayLabel(ts, i === 0),
        count: i === 0 ? newCount + learningCount + dueCount : 0,
        isToday: i === 0,
      }
    })

    const payload: DeckOverviewPayload = {
      today: { reviewedCount: 0, studySec: 0, avgSecPerCard: 0 },
      cardCounts: {
        newCount,
        learningCount,
        youngCount: Math.max(0, dueCount),
        matureCount: Math.max(0, totalCards - newCount - learningCount - dueCount),
        totalCards,
      },
      futureDue,
      retentionPct: null,
      suggestedDeckPaths: [],
      activeLiveExam: null,
      cards: includeCards ? browseCards : undefined,
    }
    return apiSuccess(payload, "Deck overview retrieved.")
  }

  const todayDbDate = getDhakaDateForDb(nowMs)
  const thirtyDaysAgo = new Date(nowMs - 30 * 86_400_000)

  const [activityRow, reviewAgg, decks, sampleTopics, activeLiveAttempt] =
    await Promise.all([
      prisma.dailyLearningActivity.findUnique({
        where: { userId_day: { userId: auth.user.id, day: todayDbDate } },
        select: {
          reviewsCompleted: true,
          questionsAnswered: true,
          studySec: true,
        },
      }),
      prisma.reviewEvent.findMany({
        where: { userId: auth.user.id, reviewedAt: { gte: thirtyDaysAgo } },
        select: { rating: true },
        take: 2000,
      }),
      prisma.studyDeck.findMany({
        where: { userId: auth.user.id },
        select: { id: true, name: true },
        take: 100,
      }),
      prisma.topic.findMany({
        orderBy: { order: "asc" },
        select: {
          name: true,
          subject: { select: { name: true } },
        },
        take: 6,
      }),
      prisma.examAttempt.findFirst({
        where: {
          userId: auth.user.id,
          status: "IN_PROGRESS",
          expiresAt: { gt: nowDate },
          exam: {
            type: { in: ["LIVE_MODEL_TEST", "FRIEND_CHALLENGE"] },
          },
        },
        orderBy: { expiresAt: "asc" },
        select: {
          id: true,
          expiresAt: true,
          exam: { select: { id: true, title: true } },
        },
      }),
    ])

  const activeLiveExam = activeLiveAttempt
    ? {
        examId: activeLiveAttempt.exam.id,
        title: activeLiveAttempt.exam.title,
        attemptId: activeLiveAttempt.id,
        expiresAtMs: activeLiveAttempt.expiresAt.getTime(),
      }
    : null

  const suggestedDeckPaths = sampleTopics.map(
    (t) => `${t.subject.name}::${t.name}`
  )

  const deckNameById = new Map(decks.map((d) => [d.id, d.name]))
  const deckIds = decks.map((d) => d.id)

  const allCardMeta =
    deckIds.length > 0
      ? await prisma.studyDeckCard.findMany({
          where: { userId: auth.user.id, deckId: { in: deckIds } },
          select: {
            deckId: true,
            lastReviewedAt: true,
            repetitions: true,
            mistakeCount: true,
            intervalDays: true,
            nextReviewAt: true,
          },
          take: 5000,
        })
      : []

  let newCount = 0
  let learningCount = 0
  let youngCount = 0
  let matureCount = 0
  const futureBuckets = [0, 0, 0, 0, 0, 0, 0]
  const startOfTodayMs = todayDbDate.getTime()

  for (const c of allCardMeta) {
    const isNew = c.lastReviewedAt === null && c.repetitions === 0 && c.mistakeCount === 0
    const isLearning = !isNew && c.mistakeCount > 0 && c.repetitions === 0
    if (isNew) newCount += 1
    else if (isLearning) learningCount += 1
    else if (c.intervalDays >= 21) matureCount += 1
    else youngCount += 1

    const nextMs = c.nextReviewAt.getTime()
    if (nextMs <= nowMs) {
      futureBuckets[0]! += 1
    } else {
      const dayDiff = Math.floor((nextMs - startOfTodayMs) / 86_400_000)
      if (dayDiff >= 0 && dayDiff < 7) {
        futureBuckets[dayDiff]! += 1
      }
    }
  }

  const futureDue = futureBuckets.map((count, i) => {
    const ts = startOfTodayMs + i * 86_400_000
    return {
      dayLabel: formatDayLabel(ts, i === 0),
      count,
      isToday: i === 0,
    }
  })

  const reviewedCount = activityRow?.reviewsCompleted ?? 0
  const studySec = activityRow?.studySec ?? 0
  const totalStudiedToday = Math.max(reviewedCount, activityRow?.questionsAnswered ?? 0)
  const avgSecPerCard =
    totalStudiedToday > 0 && studySec > 0
      ? Math.round((studySec / totalStudiedToday) * 10) / 10
      : 0

  const retentionPct =
    reviewAgg.length > 0
      ? Math.round(
          (reviewAgg.filter((r) => r.rating >= 3).length / reviewAgg.length) * 100
        )
      : null

  let browseCards: BrowseDeckCardItem[] | undefined = undefined
  if (includeCards && deckIds.length > 0) {
    const { hasActiveRankedOrLive, lockedQuestionIds } =
      await getActiveExamLockState(auth.user.id, nowMs)

    const rawCards = await prisma.studyDeckCard.findMany({
      where: {
        userId: auth.user.id,
        deckId: { in: deckIds },
        ...(hasActiveRankedOrLive
          ? { questionId: null }
          : {
              OR: [
                { questionId: null },
                {
                  question: {
                    deletedAt: null,
                    ...excludeReservedLiveExamQuestionsWhere(nowDate),
                    ...(lockedQuestionIds.length > 0
                      ? { id: { notIn: lockedQuestionIds } }
                      : {}),
                  },
                },
              ],
            }),
      },
      orderBy: [{ nextReviewAt: "asc" }, { updatedAt: "desc" }],
      include: {
        question: {
          include: {
            topic: {
              select: {
                id: true,
                name: true,
                subject: { select: { id: true, name: true } },
              },
            },
            options: { orderBy: { order: "asc" } },
            examSources: { include: { examSource: { select: { name: true } } } },
          },
        },
      },
      take: 300,
    })

    const mapped: BrowseDeckCardItem[] = rawCards.map((c) => {
      const progress: UserQuestionProgress = {
        questionId: c.questionId ?? c.id,
        schedulerVersion: c.schedulerVersion || FSRS_SCHEDULER_VERSION,
        repetitions: c.repetitions,
        intervalDays: c.intervalDays,
        easeFactor: c.easeFactor,
        stability: c.stability,
        difficulty: c.difficulty,
        mistakeCount: c.mistakeCount,
        isBookmarked: false,
        personalNote: c.note ?? "",
        nextReviewAtMs: c.nextReviewAt.getTime(),
        lastReviewedAtMs: c.lastReviewedAt ? c.lastReviewedAt.getTime() : null,
      }
      const cardState = classifyDeckCardState(c, nowMs)
      const q = c.question
      return {
        id: c.id,
        deckId: c.deckId,
        deckName: deckNameById.get(c.deckId) ?? "Deck",
        kind: q ? "MCQ" : "CUSTOM",
        questionId: c.questionId,
        front: q ? q.statement : c.front ?? "",
        back: q
          ? (() => {
              const correct = q.options.find((o) => o.isCorrect)
              return correct ? `${correct.optionKey}: ${correct.label}` : ""
            })()
          : c.back ?? "",
        note: q ? q.explanation ?? "" : c.note ?? "",
        repetitions: c.repetitions,
        intervalDays: c.intervalDays,
        mistakeCount: c.mistakeCount,
        nextReviewAtMs: c.nextReviewAt.getTime(),
        lastReviewedAtMs: c.lastReviewedAt ? c.lastReviewedAt.getTime() : null,
        cardState,
        intervalPreviews: previewFsrsIntervals(progress, nowMs),
        isBookmarked: false,
        question: q
          ? {
              id: q.id,
              topicId: q.topic.id,
              topicName: q.topic.name,
              subjectId: q.topic.subject.id,
              subjectName: q.topic.subject.name,
              statement: q.statement,
              explanation: q.explanation ?? "",
              difficulty: q.difficulty,
              examSourceNames: q.examSources.map((s) => s.examSource.name),
              options: q.options.map((o) => ({
                optionKey: o.optionKey as OptionKey,
                label: o.label,
                isCorrect: o.isCorrect,
                order: o.order,
              })),
            }
          : null,
      }
    })

    browseCards = search
      ? mapped.filter(
          (item) =>
            item.front.toLowerCase().includes(search) ||
            item.back.toLowerCase().includes(search) ||
            item.deckName.toLowerCase().includes(search) ||
            item.note.toLowerCase().includes(search)
        )
      : mapped
  }

  const payload: DeckOverviewPayload = {
    today: { reviewedCount, studySec, avgSecPerCard },
    cardCounts: {
      newCount,
      learningCount,
      youngCount,
      matureCount,
      totalCards: allCardMeta.length,
    },
    futureDue,
    retentionPct,
    suggestedDeckPaths,
    activeLiveExam,
    cards: browseCards,
  }

  return apiSuccess(payload, "Deck overview retrieved.")
}

export const GET = withApiGuard(handleGetDeckOverview, {
  rateLimit: { scope: "decks-overview-read", ...RATE_LIMIT_POLICIES.read },
})
