import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import {
  buildCategoryQuestionWhere,
  excludeReservedLiveExamQuestionsWhere,
  getActiveExamLockState,
} from "@/lib/server/review-helpers"
import {
  getMemoryDeckIdsByQuestion,
  hasMemoryActiveRankedExam,
} from "@/lib/server/deck-memory-store"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"
import type { Prisma } from "@/lib/generated/prisma/client"
import type { OptionKey } from "@/types/domain"
import type { FavoriteQuestionItem } from "@/types/study-deck"

async function handleGetFavorites(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const now = Date.now()
  const rawCategory = request.nextUrl.searchParams.get("category")
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100)
  const { page, pageSize, skip } = parsePaginationParams(
    request.nextUrl.searchParams,
    12,
    50
  )

  if (isMemoryTestMode()) {
    const { hasActiveRankedOrLive, lockedQuestionIds } =
      hasMemoryActiveRankedExam(auth.user.id, now)
    if (hasActiveRankedOrLive) {
      return apiError(
        "Saved answers are paused while a live exam or friend challenge is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }

    const state = getPlatformState()
    const progressMap = getUserProgressMap(auth.user.id)
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]))
    const deckIdsByQ = getMemoryDeckIdsByQuestion(auth.user.id)
    const lower = q.toLowerCase()
    const catUpper = (rawCategory ?? "").trim().toUpperCase()
    const hasCat = Boolean(catUpper && catUpper !== "ALL")
    const categoryQIds = hasCat
      ? new Set(
          state.exams
            .filter(
              (e) =>
                e.targetTrack.toUpperCase() === catUpper ||
                e.categoryId === rawCategory
            )
            .flatMap((e) => e.questionIds)
        )
      : null

    const matched: FavoriteQuestionItem[] = state.questions
      .filter((item) => {
        if (item.status !== "PUBLISHED" || lockedQuestionIds.has(item.id)) {
          return false
        }
        if (categoryQIds && !categoryQIds.has(item.id)) return false
        const p = progressMap[item.id]
        if (!p?.isBookmarked) return false
        if (lower && !item.statement.toLowerCase().includes(lower)) return false
        return true
      })
      .map((item) => {
        const p = progressMap[item.id]!
        const topic = topicById.get(item.topicId)
        const subject = topic ? subjectById.get(topic.subjectId) : undefined
        return {
          questionId: item.id,
          statement: item.statement,
          explanation: item.explanation,
          difficulty: item.difficulty,
          topicId: item.topicId,
          topicName: topic?.name ?? "",
          subjectId: subject?.id ?? "",
          subjectName: subject?.name ?? "",
          examSourceNames: item.examSourceNames,
          options: item.options,
          mistakeCount: p.mistakeCount,
          repetitions: p.repetitions,
          intervalDays: p.intervalDays,
          isDue:
            (p.lastReviewedAtMs !== null ||
              p.repetitions > 0 ||
              p.mistakeCount > 0) &&
            p.nextReviewAtMs <= now,
          savedAt: new Date(p.lastReviewedAtMs ?? now).toISOString(),
          deckIds: deckIdsByQ.get(item.id) ?? [],
        }
      })

    return apiSuccess(
      {
        items: matched.slice(skip, skip + pageSize),
        pagination: buildPaginationMeta(matched.length, page, pageSize),
      },
      "Favorite questions retrieved."
    )
  }

  const { hasActiveRankedOrLive, lockedQuestionIds } =
    await getActiveExamLockState(auth.user.id, now)
  if (hasActiveRankedOrLive) {
    return apiError(
      "Saved answers are paused while a live exam or friend challenge is in progress.",
      403,
      "LIVE_EXAM_IN_PROGRESS"
    )
  }

  const categoryWhere = buildCategoryQuestionWhere(rawCategory)
  const questionWhere: Prisma.QuestionWhereInput = {
    status: "PUBLISHED",
    deletedAt: null,
    ...(lockedQuestionIds.length > 0
      ? { id: { notIn: lockedQuestionIds } }
      : {}),
    AND: [
      excludeReservedLiveExamQuestionsWhere(new Date(now)),
      ...(categoryWhere ? [categoryWhere] : []),
    ],
    ...(q
      ? {
          OR: [
            { statement: { contains: q } },
            { explanation: { contains: q } },
            { topic: { name: { contains: q } } },
            { topic: { subject: { name: { contains: q } } } },
          ],
        }
      : {}),
  }

  const whereClause: Prisma.UserQuestionProgressWhereInput = {
    userId: auth.user.id,
    isBookmarked: true,
    question: questionWhere,
  }

  const [rows, total] = await Promise.all([
    prisma.userQuestionProgress.findMany({
      where: whereClause,
      orderBy: { updatedAt: "desc" },
      skip,
      take: pageSize,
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
            examSources: { include: { examSource: true } },
          },
        },
      },
    }),
    prisma.userQuestionProgress.count({ where: whereClause }),
  ])

  const questionIds = rows.map((r) => r.questionId)
  const deckLinks =
    questionIds.length > 0
      ? await prisma.studyDeckCard.findMany({
          where: {
            userId: auth.user.id,
            questionId: { in: questionIds },
          },
          select: { questionId: true, deckId: true },
        })
      : []

  const deckIdsByQ = new Map<string, string[]>()
  for (const link of deckLinks) {
    if (!link.questionId) continue
    const list = deckIdsByQ.get(link.questionId) ?? []
    list.push(link.deckId)
    deckIdsByQ.set(link.questionId, list)
  }

  const items: FavoriteQuestionItem[] = rows.map((r) => ({
    questionId: r.questionId,
    statement: r.question.statement,
    explanation: r.question.explanation ?? "",
    difficulty: r.question.difficulty,
    topicId: r.question.topicId,
    topicName: r.question.topic?.name ?? "",
    subjectId: r.question.topic?.subject?.id ?? "",
    subjectName: r.question.topic?.subject?.name ?? "",
    examSourceNames: r.question.examSources.map((e) => e.examSource.name),
    options: r.question.options.map((o) => ({
      optionKey: o.optionKey as OptionKey,
      label: o.label,
      isCorrect: o.isCorrect,
      order: o.order,
    })),
    mistakeCount: r.mistakeCount,
    repetitions: r.repetitions,
    intervalDays: r.intervalDays,
    isDue:
      (r.lastReviewedAt !== null || r.repetitions > 0 || r.mistakeCount > 0) &&
      r.nextReviewAt.getTime() <= now,
    savedAt: r.updatedAt.toISOString(),
    deckIds: deckIdsByQ.get(r.questionId) ?? [],
  }))

  return apiSuccess(
    {
      items,
      pagination: buildPaginationMeta(total, page, pageSize),
    },
    "Favorite questions retrieved."
  )
}

export const GET = withApiGuard(handleGetFavorites, {
  rateLimit: { scope: "favorites-read", ...RATE_LIMIT_POLICIES.read },
})
