import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import {
  bumpDailyActivityPrisma,
  getDhakaDateForDb,
  isMemoryTestMode,
} from "@/lib/server/hub-db"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import {
  submitReviewSchema,
  toggleBookmarkSchema,
} from "@/lib/validators/platform"
import {
  buildReviewEventKey,
  createInitialProgress,
  FSRS_SCHEDULER_VERSION,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import { excludeReservedLiveExamQuestionsWhere } from "@/lib/server/review-helpers"
import type { Prisma, TargetTrack as PrismaTargetTrack } from "@/lib/generated/prisma/client"
import type { OptionKey, UserQuestionProgress } from "@/types/domain"

export type ReviewDeckMode = "TODAY" | "DUE" | "MISTAKES" | "FAVORITES" | "NEW"
export type ReviewCardState = "RELEARN" | "DUE" | "FAVORITE" | "NEW"

const VALID_MODES = new Set<ReviewDeckMode>([
  "TODAY",
  "DUE",
  "MISTAKES",
  "FAVORITES",
  "NEW",
])

const TARGET_TRACK_VALUES = new Set<string>([
  "BCS",
  "NTRCA",
  "BANK",
  "PRIMARY",
  "GENERAL",
])

const DECK_BATCH_SIZE = 15
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000

function parseMode(raw: string | null): ReviewDeckMode {
  const upper = (raw ?? "TODAY").trim().toUpperCase() as ReviewDeckMode
  return VALID_MODES.has(upper) ? upper : "TODAY"
}

function classifyCardState(
  progress: UserQuestionProgress,
  nowMs: number,
  isReviewed: boolean
): ReviewCardState {
  if (!isReviewed) {
    return progress.isBookmarked ? "FAVORITE" : "NEW"
  }
  if (progress.mistakeCount > 0 && progress.repetitions === 0) {
    return "RELEARN"
  }
  if (progress.nextReviewAtMs <= nowMs) {
    return "DUE"
  }
  return progress.isBookmarked ? "FAVORITE" : "DUE"
}

function buildCategoryQuestionWhere(
  rawCategory: string | null
): Prisma.QuestionWhereInput | undefined {
  const trimmed = (rawCategory ?? "").trim()
  if (!trimmed || trimmed.toUpperCase() === "ALL") return undefined
  const upper = trimmed.toUpperCase()
  const isTrack = TARGET_TRACK_VALUES.has(upper)

  const examOr: Prisma.ExamWhereInput[] = [
    { categoryRef: { code: upper } },
    { categoryId: trimmed },
    ...(isTrack ? [{ targetTrack: upper as PrismaTargetTrack }] : []),
  ]

  const orClauses: Prisma.QuestionWhereInput[] = [
    {
      examQuestions: {
        some: {
          exam: {
            deletedAt: null,
            OR: examOr,
          },
        },
      },
    },
    ...(isTrack
      ? [
          {
            examSources: {
              some: {
                examSource: {
                  track: upper as PrismaTargetTrack,
                },
              },
            },
          },
        ]
      : []),
  ]

  return { OR: orClauses }
}

async function handleGetReviews(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const now = Date.now()
  const nowDate = new Date(now)
  const bookmarksOnly = request.nextUrl.searchParams.get("bookmarksOnly") === "1"

  // Fast, anti-cheat-safe lookup returning ONLY starred question IDs (no answers/statements)
  if (bookmarksOnly) {
    if (isMemoryTestMode()) {
      const progressMap = getUserProgressMap(auth.user.id)
      const bookmarkedIds = Object.values(progressMap)
        .filter((p) => p.isBookmarked)
        .map((p) => p.questionId)
      return apiSuccess({ bookmarkedIds }, "Bookmarked question IDs retrieved.")
    }

    const rows = await prisma.userQuestionProgress.findMany({
      where: { userId: auth.user.id, isBookmarked: true },
      select: { questionId: true },
      take: 2000,
    })
    return apiSuccess(
      { bookmarkedIds: rows.map((r) => r.questionId) },
      "Bookmarked question IDs retrieved."
    )
  }

  const mode = parseMode(request.nextUrl.searchParams.get("mode"))
  const rawCategory = request.nextUrl.searchParams.get("category")
  const subjectId = (request.nextUrl.searchParams.get("subjectId") ?? "").trim()
  const catUpper = (rawCategory ?? "").trim().toUpperCase()
  const hasCategoryFilter = Boolean(catUpper && catUpper !== "ALL")

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const activeAttempts = state.attempts.filter(
      (a) =>
        a.userId === auth.user.id &&
        a.status === "IN_PROGRESS" &&
        a.expiresAtMs > now
    )
    const hasActiveRankedOrLive = activeAttempts.some(
      (a) =>
        a.examType === "LIVE_MODEL_TEST" || a.examType === "FRIEND_CHALLENGE"
    )
    if (hasActiveRankedOrLive) {
      return apiError(
        "Review cards are locked while a live exam or friend challenge is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }

    const lockedQuestionIds = new Set(
      activeAttempts.flatMap((a) =>
        (a.liveQuestions ?? []).map((q) => q.questionId)
      )
    )
    const categoryQuestionIds = hasCategoryFilter
      ? new Set(
          state.exams
            .filter(
              (e) =>
                e.targetTrack.toUpperCase() === catUpper ||
                e.categoryId === rawCategory ||
                e.categoryCode?.toUpperCase() === catUpper
            )
            .flatMap((e) => e.questionIds)
        )
      : null

    const progressMap = getUserProgressMap(auth.user.id)
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]))

    const published = state.questions.filter((q) => {
      if (q.status !== "PUBLISHED" || lockedQuestionIds.has(q.id)) return false
      if (categoryQuestionIds && !categoryQuestionIds.has(q.id)) return false
      return true
    })
    const publishedById = new Map(published.map((q) => [q.id, q]))

    const isReviewed = (p: UserQuestionProgress) =>
      p.lastReviewedAtMs !== null || p.repetitions > 0 || p.mistakeCount > 0

    const dueList = published
      .filter((q) => {
        const p = progressMap[q.id]
        return Boolean(p && (isReviewed(p) || !p.isBookmarked) && p.nextReviewAtMs <= now)
      })
      .sort(
        (a, b) =>
          (progressMap[a.id]?.nextReviewAtMs ?? 0) -
          (progressMap[b.id]?.nextReviewAtMs ?? 0)
      )

    const mistakeList = published
      .filter((q) => (progressMap[q.id]?.mistakeCount ?? 0) > 0)
      .sort(
        (a, b) =>
          (progressMap[b.id]?.mistakeCount ?? 0) -
          (progressMap[a.id]?.mistakeCount ?? 0)
      )

    const favoriteList = published.filter((q) => progressMap[q.id]?.isBookmarked)
    const newList = published.filter((q) => {
      const p = progressMap[q.id]
      return !p || !isReviewed(p)
    })

    let selectedIds: string[] = []
    if (mode === "DUE") {
      selectedIds = dueList.slice(0, DECK_BATCH_SIZE).map((q) => q.id)
    } else if (mode === "MISTAKES") {
      selectedIds = mistakeList.slice(0, DECK_BATCH_SIZE).map((q) => q.id)
    } else if (mode === "FAVORITES") {
      selectedIds = favoriteList.slice(0, DECK_BATCH_SIZE).map((q) => q.id)
    } else if (mode === "NEW") {
      selectedIds = newList.slice(0, DECK_BATCH_SIZE).map((q) => q.id)
    } else {
      const dueIds = dueList.slice(0, DECK_BATCH_SIZE).map((q) => q.id)
      const picked = new Set(dueIds)
      const fillIds = newList
        .filter((q) => !picked.has(q.id))
        .slice(0, Math.max(0, DECK_BATCH_SIZE - dueIds.length))
        .map((q) => q.id)
      selectedIds = [...dueIds, ...fillIds]
    }

    const cards = selectedIds
      .map((qId) => {
        const q = publishedById.get(qId)
        if (!q) return null
        const existing = progressMap[qId]
        const progress = existing ?? createInitialProgress(qId, now)
        const reviewed = Boolean(existing && isReviewed(existing))
        const topic = topicById.get(q.topicId)
        const subject = topic ? subjectById.get(topic.subjectId) : undefined
        return {
          question: {
            id: q.id,
            topicId: q.topicId,
            topicName: topic?.name ?? "",
            subjectName: subject?.name ?? "",
            statement: q.statement,
            explanation: q.explanation,
            difficulty: q.difficulty,
            examSourceNames: q.examSourceNames,
            options: q.options,
          },
          progress,
          cardState: classifyCardState(progress, now, reviewed),
          intervalPreviews: previewFsrsIntervals(progress, now),
        }
      })
      .filter(Boolean)

    const counts = {
      due: dueList.length,
      mistakes: mistakeList.length,
      favorites: favoriteList.length,
      new: newList.length,
      today: Math.min(DECK_BATCH_SIZE, dueList.length + newList.length),
    }

    return apiSuccess(
      { dueCount: counts.due, counts, mode, cards },
      "FSRS review queue retrieved."
    )
  }

  const activeAttempts = await prisma.examAttempt.findMany({
    where: {
      userId: auth.user.id,
      status: "IN_PROGRESS",
      expiresAt: { gt: nowDate },
    },
    select: {
      exam: { select: { type: true } },
      questions: {
        select: {
          revisionQuestion: {
            select: { questionRevision: { select: { questionId: true } } },
          },
        },
      },
    },
    take: 10,
  })

  if (
    activeAttempts.some(
      (a) =>
        a.exam.type === "LIVE_MODEL_TEST" ||
        a.exam.type === "FRIEND_CHALLENGE"
    )
  ) {
    return apiError(
      "Review cards are locked while a live exam or friend challenge is in progress.",
      403,
      "LIVE_EXAM_IN_PROGRESS"
    )
  }

  const lockedQuestionIds = Array.from(
    new Set(
      activeAttempts.flatMap((a) =>
        a.questions.map((q) => q.revisionQuestion.questionRevision.questionId)
      )
    )
  )

  const categoryWhere = buildCategoryQuestionWhere(rawCategory)
  const baseQuestionWhere: Prisma.QuestionWhereInput = {
    status: "PUBLISHED",
    deletedAt: null,
    ...(subjectId && subjectId !== "ALL"
      ? { topic: { subjectId, deletedAt: null } }
      : {}),
    ...(lockedQuestionIds.length > 0
      ? { id: { notIn: lockedQuestionIds } }
      : {}),
    AND: [
      excludeReservedLiveExamQuestionsWhere(new Date(now)),
      ...(categoryWhere ? [categoryWhere] : []),
    ],
  }

  const reviewedProgressCondition: Prisma.UserQuestionProgressWhereInput = {
    userId: auth.user.id,
    OR: [
      { lastReviewedAt: { not: null } },
      { repetitions: { gt: 0 } },
      { mistakeCount: { gt: 0 } },
    ],
  }

  const dueWhere: Prisma.UserQuestionProgressWhereInput = {
    userId: auth.user.id,
    nextReviewAt: { lte: nowDate },
    OR: [
      { lastReviewedAt: { not: null } },
      { repetitions: { gt: 0 } },
      { mistakeCount: { gt: 0 } },
      { isBookmarked: false },
    ],
    question: baseQuestionWhere,
  }

  const mistakesWhere: Prisma.UserQuestionProgressWhereInput = {
    userId: auth.user.id,
    mistakeCount: { gt: 0 },
    question: baseQuestionWhere,
  }

  const favoritesWhere: Prisma.UserQuestionProgressWhereInput = {
    userId: auth.user.id,
    isBookmarked: true,
    question: baseQuestionWhere,
  }

  const newQuestionWhere: Prisma.QuestionWhereInput = {
    ...baseQuestionWhere,
    userProgress: {
      none: reviewedProgressCondition,
    },
  }

  // Parallel indexed counts for the Anki deck bar
  const [dueTotal, mistakesTotal, favoritesTotal, newTotal] = await Promise.all(
    [
      prisma.userQuestionProgress.count({ where: dueWhere }),
      prisma.userQuestionProgress.count({ where: mistakesWhere }),
      prisma.userQuestionProgress.count({ where: favoritesWhere }),
      prisma.question.count({ where: newQuestionWhere }),
    ]
  )

  let selectedIds: string[] = []
  if (mode === "DUE") {
    const rows = await prisma.userQuestionProgress.findMany({
      where: dueWhere,
      select: { questionId: true },
      orderBy: [{ nextReviewAt: "asc" }],
      take: DECK_BATCH_SIZE,
    })
    selectedIds = rows.map((r) => r.questionId)
  } else if (mode === "MISTAKES") {
    const rows = await prisma.userQuestionProgress.findMany({
      where: mistakesWhere,
      select: { questionId: true },
      orderBy: [{ mistakeCount: "desc" }, { nextReviewAt: "asc" }],
      take: DECK_BATCH_SIZE,
    })
    selectedIds = rows.map((r) => r.questionId)
  } else if (mode === "FAVORITES") {
    const rows = await prisma.userQuestionProgress.findMany({
      where: favoritesWhere,
      select: { questionId: true },
      orderBy: [{ updatedAt: "desc" }],
      take: DECK_BATCH_SIZE,
    })
    selectedIds = rows.map((r) => r.questionId)
  } else if (mode === "NEW") {
    const rows = await prisma.question.findMany({
      where: newQuestionWhere,
      select: { id: true },
      orderBy: [{ createdAt: "desc" }],
      take: DECK_BATCH_SIZE,
    })
    selectedIds = rows.map((r) => r.id)
  } else {
    // TODAY: Anki daily queue — due cards first (most overdue first), filled with new unseen cards
    const dueRows = await prisma.userQuestionProgress.findMany({
      where: dueWhere,
      select: { questionId: true },
      orderBy: [{ nextReviewAt: "asc" }],
      take: DECK_BATCH_SIZE,
    })
    const dueIds = dueRows.map((r) => r.questionId)
    const remainingNeeded = Math.max(0, DECK_BATCH_SIZE - dueIds.length)
    const unseenRows =
      remainingNeeded > 0
        ? await prisma.question.findMany({
            where: {
              ...newQuestionWhere,
              ...(dueIds.length > 0 ? { id: { notIn: dueIds } } : {}),
            },
            select: { id: true },
            orderBy: [{ createdAt: "desc" }],
            take: remainingNeeded,
          })
        : []
    selectedIds = [...dueIds, ...unseenRows.map((r) => r.id)]
  }

  const [dbQuestions, progressRows] =
    selectedIds.length > 0
      ? await Promise.all([
          prisma.question.findMany({
            where: {
              id: { in: selectedIds },
              status: "PUBLISHED",
              deletedAt: null,
            },
            include: {
              topic: {
                select: {
                  name: true,
                  subject: { select: { name: true } },
                },
              },
              options: { orderBy: { order: "asc" } },
              examSources: { include: { examSource: true } },
            },
          }),
          prisma.userQuestionProgress.findMany({
            where: {
              userId: auth.user.id,
              questionId: { in: selectedIds },
            },
          }),
        ])
      : [[], []]

  const progressById = new Map<
    string,
    { progress: UserQuestionProgress; reviewed: boolean }
  >()
  for (const p of progressRows) {
    const reviewed =
      p.lastReviewedAt !== null || p.repetitions > 0 || p.mistakeCount > 0
    progressById.set(p.questionId, {
      reviewed,
      progress: {
        questionId: p.questionId,
        schedulerVersion: p.schedulerVersion,
        repetitions: p.repetitions,
        intervalDays: p.intervalDays,
        easeFactor: p.easeFactor,
        stability: p.stability,
        difficulty: p.difficulty,
        mistakeCount: p.mistakeCount,
        isBookmarked: p.isBookmarked,
        personalNote: p.personalNote ?? "",
        nextReviewAtMs: p.nextReviewAt.getTime(),
        lastReviewedAtMs: p.lastReviewedAt ? p.lastReviewedAt.getTime() : null,
      },
    })
  }

  const questionById = new Map(dbQuestions.map((q) => [q.id, q]))
  const cards = selectedIds
    .map((qId) => {
      const q = questionById.get(qId)
      if (!q) return null
      const entry = progressById.get(qId)
      const progress = entry?.progress ?? createInitialProgress(qId, now)
      const reviewed = entry?.reviewed ?? false
      return {
        question: {
          id: q.id,
          topicId: q.topicId,
          topicName: q.topic?.name ?? "",
          subjectName: q.topic?.subject?.name ?? "",
          statement: q.statement,
          explanation: q.explanation ?? "",
          difficulty: q.difficulty,
          examSourceNames: q.examSources.map((e) => e.examSource.name),
          options: q.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
        },
        progress,
        cardState: classifyCardState(progress, now, reviewed),
        intervalPreviews: previewFsrsIntervals(progress, now),
      }
    })
    .filter(Boolean)

  const counts = {
    due: dueTotal,
    mistakes: mistakesTotal,
    favorites: favoritesTotal,
    new: newTotal,
    today: Math.min(DECK_BATCH_SIZE, dueTotal + newTotal),
  }

  return apiSuccess(
    { dueCount: counts.due, counts, mode, cards },
    "FSRS review queue retrieved."
  )
}

async function handlePostReview(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, submitReviewSchema)
  if (!body.ok) {
    return body.response
  }

  const parsed = { data: body.data }

  const now = Date.now()
  const bucketMinute = Math.floor(now / 60_000)

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const question = state.questions.find(
      (q) => q.id === parsed.data.questionId && q.status === "PUBLISHED"
    )
    if (!question) {
      return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
    }
    const progressMap = getUserProgressMap(auth.user.id)
    const current =
      progressMap[question.id] ?? createInitialProgress(question.id, now)
    const eventKey = buildReviewEventKey(
      auth.user.id,
      question.id,
      current.repetitions,
      bucketMinute,
      parsed.data.rating
    )
    const existingEvent = state.reviewEvents.find(
      (e) => e.eventKey === eventKey
    )

    if (existingEvent) {
      return apiSuccess(
        { deduplicated: true, progress: current, event: existingEvent },
        "Duplicate review event ignored (idempotent)."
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
      { deduplicated: false, progress: updated, event },
      "Review recorded.",
      201
    )
  }

  const question = await prisma.question.findFirst({
    where: { id: parsed.data.questionId, status: "PUBLISHED", deletedAt: null },
  })
  if (!question) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  const prev = await prisma.userQuestionProgress.findUnique({
    where: {
      userId_questionId: { userId: auth.user.id, questionId: question.id },
    },
  })
  const current: UserQuestionProgress = prev
    ? {
        questionId: prev.questionId,
        schedulerVersion: prev.schedulerVersion,
        repetitions: prev.repetitions,
        intervalDays: prev.intervalDays,
        easeFactor: prev.easeFactor,
        stability: prev.stability,
        difficulty: prev.difficulty,
        mistakeCount: prev.mistakeCount,
        isBookmarked: prev.isBookmarked,
        personalNote: prev.personalNote ?? "",
        nextReviewAtMs: prev.nextReviewAt.getTime(),
        lastReviewedAtMs: prev.lastReviewedAt
          ? prev.lastReviewedAt.getTime()
          : null,
      }
    : createInitialProgress(question.id, now)

  const eventKey = buildReviewEventKey(
    auth.user.id,
    question.id,
    current.repetitions,
    bucketMinute,
    parsed.data.rating
  )
  const existingEvent = await prisma.reviewEvent.findUnique({
    where: { eventKey },
  })
  if (existingEvent) {
    return apiSuccess(
      { deduplicated: true, progress: current },
      "Duplicate review event ignored (idempotent)."
    )
  }

  const updated = scheduleFsrsReview(current, parsed.data.rating, now)
  const today = getDhakaDateForDb(now)
  const wasDueForXp =
    current.lastReviewedAtMs === null || current.nextReviewAtMs <= now

  try {
    await prisma.$transaction(async (tx) => {
      // Insert ReviewEvent FIRST inside transaction so unique eventKey blocks concurrent duplicates atomically
      await tx.reviewEvent.create({
        data: {
          userId: auth.user.id,
          questionId: question.id,
          eventKey,
          rating: parsed.data.rating,
          schedulerVersion: FSRS_SCHEDULER_VERSION,
          beforeState: { intervalDays: current.intervalDays },
          afterState: { intervalDays: updated.intervalDays },
        },
      })

      await tx.userQuestionProgress.upsert({
        where: {
          userId_questionId: { userId: auth.user.id, questionId: question.id },
        },
        create: {
          userId: auth.user.id,
          questionId: question.id,
          schedulerVersion: updated.schedulerVersion,
          repetitions: updated.repetitions,
          intervalDays: updated.intervalDays,
          easeFactor: updated.easeFactor,
          stability: updated.stability,
          difficulty: updated.difficulty,
          mistakeCount: updated.mistakeCount,
          isBookmarked: updated.isBookmarked,
          personalNote: updated.personalNote,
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

      if (wasDueForXp) {
        const existingDaily = await tx.dailyLearningActivity.findUnique({
          where: { userId_day: { userId: auth.user.id, day: today } },
          select: { reviewsCompleted: true },
        })
        if ((existingDaily?.reviewsCompleted ?? 0) < 60) {
          await tx.user.update({
            where: { id: auth.user.id },
            data: { contributorPoints: { increment: 3 } },
          })
        }
      }
    })
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return apiSuccess(
        { deduplicated: true, progress: current },
        "Duplicate review event ignored (idempotent)."
      )
    }
    throw err
  }

  await bumpDailyActivityPrisma(auth.user.id, 1, 30, 1)

  return apiSuccess(
    { deduplicated: false, progress: updated },
    "Review recorded.",
    201
  )
}

/**
 * Toggle or set a question's Favorite (Save for later study) flag.
 * Safe during live exams because it never reads or returns answers/explanations.
 */
async function handlePatchReviewBookmark(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, toggleBookmarkSchema)
  if (!body.ok) {
    return body.response
  }

  const { questionId, isBookmarked: explicitValue } = body.data
  const now = Date.now()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const exists = state.questions.some(
      (q) => q.id === questionId && q.status === "PUBLISHED"
    )
    if (!exists) {
      return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
    }
    const progressMap = getUserProgressMap(auth.user.id)
    const prev = progressMap[questionId]
    const nextValue =
      typeof explicitValue === "boolean" ? explicitValue : !prev?.isBookmarked

    if (prev) {
      progressMap[questionId] = { ...prev, isBookmarked: nextValue }
    } else {
      progressMap[questionId] = {
        ...createInitialProgress(questionId, now),
        isBookmarked: nextValue,
        nextReviewAtMs: now + ONE_YEAR_MS,
      }
    }

    return apiSuccess(
      { questionId, isBookmarked: nextValue },
      nextValue ? "Saved to favorites." : "Removed from favorites."
    )
  }

  const exists = await prisma.question.findFirst({
    where: { id: questionId, status: "PUBLISHED", deletedAt: null },
    select: { id: true },
  })
  if (!exists) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  const prev = await prisma.userQuestionProgress.findUnique({
    where: { userId_questionId: { userId: auth.user.id, questionId } },
    select: { isBookmarked: true },
  })
  const nextValue =
    typeof explicitValue === "boolean" ? explicitValue : !prev?.isBookmarked

  await prisma.userQuestionProgress.upsert({
    where: { userId_questionId: { userId: auth.user.id, questionId } },
    create: {
      userId: auth.user.id,
      questionId,
      schedulerVersion: FSRS_SCHEDULER_VERSION,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      stability: 0.4,
      difficulty: 5.0,
      mistakeCount: 0,
      isBookmarked: nextValue,
      nextReviewAt: new Date(now + ONE_YEAR_MS),
      lastReviewedAt: null,
    },
    update: {
      isBookmarked: nextValue,
    },
  })

  return apiSuccess(
    { questionId, isBookmarked: nextValue },
    nextValue ? "Saved to favorites." : "Removed from favorites."
  )
}

export const GET = withApiGuard(handleGetReviews, {
  rateLimit: { scope: "reviews-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostReview, {
  rateLimit: { scope: "reviews-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const PATCH = withApiGuard(handlePatchReviewBookmark, {
  rateLimit: { scope: "reviews-bookmark", ...RATE_LIMIT_POLICIES.mutation },
})
