import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import {
  deleteMemoryDeck,
  getMemoryDeckDetail,
  updateMemoryDeck,
} from "@/lib/server/deck-memory-store"
import { updateStudyDeckSchema } from "@/lib/validators/platform"
import { normalizeDeckPath } from "@/lib/anki-deck-tree"
import { normalizeHexColor, DEFAULT_BRAND_COLOR } from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"
import {
  classifyDeckCardState,
  excludeReservedLiveExamQuestionsWhere,
  getActiveExamLockState,
} from "@/lib/server/review-helpers"
import { FSRS_SCHEDULER_VERSION, previewFsrsIntervals } from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { OptionKey, UserQuestionProgress } from "@/types/domain"
import type {
  StudyDeckCardItem,
  StudyDeckSummary,
} from "@/types/study-deck"

type RouteContext = { params: Promise<{ deckId: string }> }

async function handleGetDeckDetail(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId } = await context.params
  const view =
    request.nextUrl.searchParams.get("view") === "study" ? "study" : "cards"
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase()
  const includeAllStudy =
    request.nextUrl.searchParams.get("all") === "1"
  const nowMs = Date.now()

  if (isMemoryTestMode()) {
    const res = getMemoryDeckDetail(auth.user.id, deckId, {
      view,
      q: q || undefined,
      includeAllStudy,
    })
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    return apiSuccess({ deck: res.deck, cards: res.cards }, "Deck retrieved.")
  }

  const { hasActiveRankedOrLive, lockedQuestionIds } =
    await getActiveExamLockState(auth.user.id, nowMs)

  const deckRow = await prisma.studyDeck.findFirst({
    where: { id: deckId, userId: auth.user.id },
    include: {
      category: { select: { id: true, name: true, code: true } },
    },
  })
  if (!deckRow) {
    return apiError("Deck not found.", 404, "DECK_NOT_FOUND")
  }

  if (hasActiveRankedOrLive) {
    const hasMcqCard = await prisma.studyDeckCard.count({
      where: {
        deckId: deckRow.id,
        userId: auth.user.id,
        questionId: { not: null },
      },
      take: 1,
    })
    if (hasMcqCard > 0) {
      return apiError(
        "MCQ decks are paused while a live exam or friend challenge is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  const rawCards = await prisma.studyDeckCard.findMany({
    where: {
      deckId: deckRow.id,
      userId: auth.user.id,
      OR: [
        { questionId: null },
        {
          question: {
            deletedAt: null,
            ...excludeReservedLiveExamQuestionsWhere(new Date(nowMs)),
            ...(lockedQuestionIds.length > 0
              ? { id: { notIn: lockedQuestionIds } }
              : {}),
          },
        },
      ],
    },
    orderBy:
      view === "study"
        ? [{ nextReviewAt: "asc" }, { createdAt: "asc" }]
        : [{ updatedAt: "desc" }],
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
    take: view === "study" ? 50 : 250,
  })

  if (hasActiveRankedOrLive && rawCards.some((c) => c.questionId !== null)) {
    return apiError(
      "MCQ decks are paused while a live exam or friend challenge is in progress.",
      403,
      "LIVE_EXAM_IN_PROGRESS"
    )
  }

  const linkedQIds = rawCards
    .map((c) => c.questionId)
    .filter((id): id is string => Boolean(id))

  const bookmarkedRows =
    linkedQIds.length > 0
      ? await prisma.userQuestionProgress.findMany({
          where: {
            userId: auth.user.id,
            questionId: { in: linkedQIds },
            isBookmarked: true,
          },
          select: { questionId: true },
        })
      : []
  const bookmarkedSet = new Set(bookmarkedRows.map((r) => r.questionId))

  let newCount = 0
  let learningCount = 0
  let dueCount = 0

  const mapped: StudyDeckCardItem[] = rawCards.map((c) => {
    const state = classifyDeckCardState(c, nowMs)
    if (state === "NEW") newCount += 1
    else if (state === "RELEARN") learningCount += 1
    else if (state === "DUE") dueCount += 1

    const progressLike: UserQuestionProgress = {
      questionId: c.questionId ?? c.id,
      schedulerVersion: c.schedulerVersion || FSRS_SCHEDULER_VERSION,
      repetitions: c.repetitions,
      intervalDays: c.intervalDays,
      easeFactor: c.easeFactor,
      stability: c.stability,
      difficulty: c.difficulty,
      mistakeCount: c.mistakeCount,
      isBookmarked: c.questionId ? bookmarkedSet.has(c.questionId) : false,
      personalNote: c.note ?? "",
      nextReviewAtMs: c.nextReviewAt.getTime(),
      lastReviewedAtMs: c.lastReviewedAt ? c.lastReviewedAt.getTime() : null,
    }

    const correctOpt = c.question?.options.find((o) => o.isCorrect)
    const isMcq = Boolean(c.question)

    return {
      id: c.id,
      deckId: c.deckId,
      kind: isMcq ? "MCQ" : "CUSTOM",
      questionId: c.questionId,
      front: isMcq ? c.question!.statement : (c.front ?? ""),
      back: isMcq
        ? correctOpt
          ? `${correctOpt.optionKey} — ${correctOpt.label}`
          : ""
        : (c.back ?? ""),
      note: isMcq ? (c.question!.explanation ?? "") : (c.note ?? ""),
      repetitions: c.repetitions,
      intervalDays: c.intervalDays,
      mistakeCount: c.mistakeCount,
      nextReviewAtMs: c.nextReviewAt.getTime(),
      lastReviewedAtMs: c.lastReviewedAt ? c.lastReviewedAt.getTime() : null,
      cardState: state,
      intervalPreviews: previewFsrsIntervals(progressLike, nowMs),
      isBookmarked: progressLike.isBookmarked,
      question: c.question
        ? {
            id: c.question.id,
            topicId: c.question.topicId,
            topicName: c.question.topic?.name ?? "",
            subjectId: c.question.topic?.subject?.id ?? "",
            subjectName: c.question.topic?.subject?.name ?? "",
            statement: c.question.statement,
            explanation: c.question.explanation ?? "",
            difficulty: c.question.difficulty,
            examSourceNames: c.question.examSources.map(
              (e) => e.examSource.name
            ),
            options: c.question.options.map((o) => ({
              optionKey: o.optionKey as OptionKey,
              label: o.label,
              isCorrect: o.isCorrect,
              order: o.order,
            })),
          }
        : null,
    }
  })

  let filtered = mapped
  if (view === "study") {
    const priority: Record<StudyDeckCardItem["cardState"], number> = {
      RELEARN: 0,
      DUE: 1,
      NEW: 2,
      MASTERED: 3,
    }
    const ordered = [...mapped].sort((a, b) => {
      if (priority[a.cardState] !== priority[b.cardState]) {
        return priority[a.cardState] - priority[b.cardState]
      }
      return a.nextReviewAtMs - b.nextReviewAtMs
    })
    filtered = includeAllStudy
      ? ordered.slice(0, 30)
      : ordered.filter((c) => c.cardState !== "MASTERED").slice(0, 20)
  } else if (q) {
    filtered = mapped.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q) ||
        c.question?.subjectName.toLowerCase().includes(q) ||
        c.question?.topicName.toLowerCase().includes(q)
    )
  }

  const deck: StudyDeckSummary = {
    id: deckRow.id,
    name: deckRow.name,
    description: deckRow.description ?? "",
    accentColor: normalizeHexColor(deckRow.accentColor, DEFAULT_BRAND_COLOR),
    iconKey: normalizeBrandIcon(deckRow.iconKey),
    categoryId: deckRow.categoryId,
    categoryName: deckRow.category?.name ?? null,
    categoryCode: deckRow.category?.code ?? null,
    newCount,
    learningCount,
    dueCount,
    totalCards: rawCards.length,
    updatedAt: deckRow.updatedAt.toISOString(),
  }

  return apiSuccess({ deck, cards: filtered }, "Deck retrieved.")
}

async function handleUpdateDeck(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId } = await context.params
  const body = await parseValidatedBody(request, updateStudyDeckSchema)
  if (!body.ok) return body.response

  if (isMemoryTestMode()) {
    const res = updateMemoryDeck(auth.user.id, deckId, body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    return apiSuccess({ deck: res.deck }, "Deck updated.")
  }

  const existing = await prisma.studyDeck.findFirst({
    where: { id: deckId, userId: auth.user.id },
    select: { id: true, name: true },
  })
  if (!existing) {
    return apiError("Deck not found.", 404, "DECK_NOT_FOUND")
  }

  const normalizedName =
    body.data.name !== undefined ? normalizeDeckPath(body.data.name) : undefined
  if (body.data.name !== undefined && !normalizedName) {
    return apiError(
      "Please enter a valid deck name.",
      400,
      "INVALID_DECK_NAME"
    )
  }

  if (normalizedName && normalizedName !== existing.name) {
    const dup = await prisma.studyDeck.findUnique({
      where: { userId_name: { userId: auth.user.id, name: normalizedName } },
      select: { id: true },
    })
    if (dup) {
      return apiError(
        "You already have a deck with this name.",
        409,
        "DECK_NAME_EXISTS"
      )
    }
  }

  if (body.data.categoryId) {
    const cat = await prisma.examCategory.findFirst({
      where: { id: body.data.categoryId, deletedAt: null },
      select: { id: true },
    })
    if (!cat) {
      return apiError(
        "Selected category does not exist.",
        400,
        "INVALID_CATEGORY"
      )
    }
  }

  const updated = await prisma.studyDeck.update({
    where: { id: existing.id },
    data: {
      ...(normalizedName !== undefined ? { name: normalizedName } : {}),
      ...(body.data.description !== undefined
        ? { description: body.data.description || null }
        : {}),
      ...(body.data.categoryId !== undefined
        ? { categoryId: body.data.categoryId || null }
        : {}),
      ...(body.data.accentColor !== undefined
        ? {
            accentColor: normalizeHexColor(
              body.data.accentColor,
              DEFAULT_BRAND_COLOR
            ),
          }
        : {}),
      ...(body.data.iconKey !== undefined
        ? { iconKey: normalizeBrandIcon(body.data.iconKey) }
        : {}),
    },
  })

  return apiSuccess({ deck: updated }, "Deck updated.")
}

async function handleDeleteDeck(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId } = await context.params
  if (isMemoryTestMode()) {
    const deleted = deleteMemoryDeck(auth.user.id, deckId)
    if (!deleted) {
      return apiError("Deck not found.", 404, "DECK_NOT_FOUND")
    }
    return apiSuccess({ deletedId: deckId }, "Deck deleted.")
  }
  const existing = await prisma.studyDeck.findFirst({
    where: { id: deckId, userId: auth.user.id },
    select: { id: true },
  })
  if (!existing) {
    return apiError("Deck not found.", 404, "DECK_NOT_FOUND")
  }

  await prisma.studyDeck.delete({ where: { id: existing.id } })
  return apiSuccess({ deletedId: existing.id }, "Deck deleted.")
}

export const GET = withApiGuard(handleGetDeckDetail, {
  rateLimit: { scope: "decks-read", ...RATE_LIMIT_POLICIES.read },
})

export const PATCH = withApiGuard(handleUpdateDeck, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const DELETE = withApiGuard(handleDeleteDeck, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})
