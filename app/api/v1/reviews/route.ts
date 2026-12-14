import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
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
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { OptionKey, Question, UserQuestionProgress } from "@/types/domain"

async function handleGetReviews(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const now = Date.now()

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
    const progressMap = getUserProgressMap(auth.user.id)
    const published = state.questions.filter(
      (q) => q.status === "PUBLISHED" && !lockedQuestionIds.has(q.id)
    )
    const dueIds = selectDueMicroDrillIds(progressMap, published, now, 15)
    const byId = new Map(published.map((q) => [q.id, q]))
    const cards = dueIds
      .map((qId) => {
        const q = byId.get(qId)
        if (!q) return null
        const progress = progressMap[qId] ?? createInitialProgress(qId, now)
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

    return apiSuccess({ dueCount: cards.length, cards }, "FSRS review queue retrieved.")
  }

  const activeAttempts = await prisma.examAttempt.findMany({
    where: {
      userId: auth.user.id,
      status: "IN_PROGRESS",
      expiresAt: { gt: new Date(now) },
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

  const [dueProgressRows, allAttemptedProgress] = await Promise.all([
    prisma.userQuestionProgress.findMany({
      where: {
        userId: auth.user.id,
        nextReviewAt: { lte: new Date(now) },
        ...(lockedQuestionIds.length > 0
          ? { questionId: { notIn: lockedQuestionIds } }
          : {}),
      },
      orderBy: { nextReviewAt: "asc" },
      take: 15,
    }),
    prisma.userQuestionProgress.findMany({
      where: { userId: auth.user.id },
      select: { questionId: true },
      take: 500,
    }),
  ])

  const attemptedIds = Array.from(
    new Set([...allAttemptedProgress.map((p) => p.questionId), ...lockedQuestionIds])
  )
  const dueQuestionIds = dueProgressRows.map((p) => p.questionId)
  const remainingNeeded = Math.max(0, 15 - dueQuestionIds.length)

  const unseenRows =
    remainingNeeded > 0
      ? await prisma.question.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            ...(attemptedIds.length > 0 ? { id: { notIn: attemptedIds } } : {}),
          },
          select: { id: true },
          orderBy: { createdAt: "desc" },
          take: remainingNeeded,
        })
      : []

  const selectedIds = [...dueQuestionIds, ...unseenRows.map((q) => q.id)]

  const dbQuestions =
    selectedIds.length > 0
      ? await prisma.question.findMany({
          where: {
            id: { in: selectedIds },
            status: "PUBLISHED",
            deletedAt: null,
          },
          include: {
            options: { orderBy: { order: "asc" } },
            examSources: { include: { examSource: true } },
          },
        })
      : []

  const progressMap: Record<string, UserQuestionProgress> = {}
  for (const p of dueProgressRows) {
    progressMap[p.questionId] = {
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
    }
  }

  const published: Question[] = dbQuestions.map((q) => ({
    id: q.id,
    topicId: q.topicId,
    isVideoCheckpoint: q.isVideoCheckpoint,
    statement: q.statement,
    explanation: q.explanation ?? "",
    difficulty: q.difficulty,
    contentHash: q.contentHash ?? "",
    status: q.status,
    latestVersion: q.latestVersion,
    createdById: q.createdById ?? "usr_author",
    examSourceNames: q.examSources.map((e) => e.examSource.name),
    options: q.options.map((o) => ({
      optionKey: o.optionKey as OptionKey,
      label: o.label,
      explanation: o.explanation ?? undefined,
      isCorrect: o.isCorrect,
      order: o.order,
    })),
    revisions: [],
    stats: { totalAttempts: 0, totalCorrect: 0, avgTimeSec: 30 },
  }))

  const dueIds = selectDueMicroDrillIds(progressMap, published, now, 15)
  const byId = new Map(published.map((q) => [q.id, q]))
  const cards = dueIds
    .map((qId) => {
      const q = byId.get(qId)
      if (!q) return null
      const progress = progressMap[qId] ?? createInitialProgress(qId, now)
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

  return apiSuccess({ dueCount: cards.length, cards }, "FSRS review queue retrieved.")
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
      bucketMinute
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
    return apiSuccess({ deduplicated: false, progress: updated, event }, "Review recorded.", 201)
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
        lastReviewedAtMs: prev.lastReviewedAt ? prev.lastReviewedAt.getTime() : null,
      }
    : createInitialProgress(question.id, now)

  const eventKey = buildReviewEventKey(
    auth.user.id,
    question.id,
    current.repetitions,
    bucketMinute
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

  await prisma.userQuestionProgress.upsert({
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

  await prisma.reviewEvent.create({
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

  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  await Promise.all([
    prisma.dailyLearningActivity.upsert({
      where: { userId_day: { userId: auth.user.id, day: today } },
      create: {
        userId: auth.user.id,
        day: today,
        studySec: 30,
        questionsAnswered: 1,
        reviewsCompleted: 1,
      },
      update: {
        studySec: { increment: 30 },
        questionsAnswered: { increment: 1 },
        reviewsCompleted: { increment: 1 },
      },
    }),
    prisma.user.update({
      where: { id: auth.user.id },
      data: { contributorPoints: { increment: 3 } },
    }),
  ])

  return apiSuccess(
    { deduplicated: false, progress: updated },
    "Review recorded.",
    201
  )
}

export const GET = withApiGuard(handleGetReviews, {
  rateLimit: { scope: "reviews-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostReview, {
  rateLimit: { scope: "reviews-write", ...RATE_LIMIT_POLICIES.mutation },
})
