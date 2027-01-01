import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { createStudyDeckSchema } from "@/lib/validators/platform"
import { normalizeDeckPath } from "@/lib/anki-deck-tree"
import { normalizeHexColor, DEFAULT_BRAND_COLOR } from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"
import {
  createMemoryDeck,
  getMemoryDeckMemberships,
  listMemoryDecks,
} from "@/lib/server/deck-memory-store"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import { Prisma } from "@/lib/generated/prisma/client"
import type { StudyDeckSummary } from "@/types/study-deck"

async function handleGetDecks(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const membershipsOnly =
    request.nextUrl.searchParams.get("membershipsOnly") === "1"

  if (isMemoryTestMode()) {
    if (membershipsOnly) {
      return apiSuccess(
        getMemoryDeckMemberships(auth.user.id),
        "Deck memberships retrieved."
      )
    }
    const rawCat = request.nextUrl.searchParams.get("category") ?? undefined
    return apiSuccess(
      { decks: listMemoryDecks(auth.user.id, rawCat) },
      "Study decks retrieved."
    )
  }

  if (membershipsOnly) {
    const [decks, cards] = await Promise.all([
      prisma.studyDeck.findMany({
        where: { userId: auth.user.id },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          accentColor: true,
          iconKey: true,
          _count: { select: { cards: true } },
        },
        take: 100,
      }),
      prisma.studyDeckCard.findMany({
        where: { userId: auth.user.id, questionId: { not: null } },
        select: { questionId: true, deckId: true },
        take: 5000,
      }),
    ])

    const memberships: Record<string, string[]> = {}
    for (const c of cards) {
      if (!c.questionId) continue
      const list = memberships[c.questionId] ?? []
      list.push(c.deckId)
      memberships[c.questionId] = list
    }

    return apiSuccess(
      {
        decks: decks.map((d) => ({
          id: d.id,
          name: d.name,
          accentColor: d.accentColor,
          iconKey: d.iconKey,
          totalCards: d._count.cards,
        })),
        memberships,
      },
      "Deck memberships retrieved."
    )
  }

  const rawCategory = (
    request.nextUrl.searchParams.get("category") ?? ""
  ).trim()
  const catUpper = rawCategory.toUpperCase()
  const hasCategory = Boolean(catUpper && catUpper !== "ALL")

  const whereClause: Prisma.StudyDeckWhereInput = {
    userId: auth.user.id,
    ...(hasCategory
      ? {
          OR: [
            { categoryId: rawCategory },
            { category: { code: catUpper } },
          ],
        }
      : {}),
  }

  const nowDate = new Date()
  const deckRows = await prisma.studyDeck.findMany({
    where: whereClause,
    orderBy: { updatedAt: "desc" },
    include: {
      category: { select: { id: true, name: true, code: true } },
    },
    take: 100,
  })

  const deckIds = deckRows.map((d) => d.id)
  const cardCounts =
    deckIds.length > 0
      ? await prisma.$queryRaw<
          Array<{
            deckId: string
            totalCards: bigint | number
            newCount: bigint | number
            learningCount: bigint | number
            dueCount: bigint | number
          }>
        >`
          SELECT
            deckId,
            COUNT(*) AS totalCards,
            SUM(CASE WHEN lastReviewedAt IS NULL AND repetitions = 0 AND mistakeCount = 0 THEN 1 ELSE 0 END) AS newCount,
            SUM(CASE WHEN (lastReviewedAt IS NOT NULL OR repetitions > 0 OR mistakeCount > 0) AND mistakeCount > 0 AND repetitions = 0 THEN 1 ELSE 0 END) AS learningCount,
            SUM(CASE WHEN (lastReviewedAt IS NOT NULL OR repetitions > 0 OR mistakeCount > 0) AND NOT (mistakeCount > 0 AND repetitions = 0) AND nextReviewAt <= ${nowDate} THEN 1 ELSE 0 END) AS dueCount
          FROM study_deck_cards
          WHERE userId = ${auth.user.id}
            AND deckId IN (${Prisma.join(deckIds)})
          GROUP BY deckId
        `
      : []

  const countsByDeck = new Map(cardCounts.map((c) => [c.deckId, c]))

  const decks: StudyDeckSummary[] = deckRows.map((d) => {
    const agg = countsByDeck.get(d.id)
    return {
      id: d.id,
      name: d.name,
      description: d.description ?? "",
      accentColor: normalizeHexColor(d.accentColor, DEFAULT_BRAND_COLOR),
      iconKey: normalizeBrandIcon(d.iconKey),
      categoryId: d.categoryId,
      categoryName: d.category?.name ?? null,
      categoryCode: d.category?.code ?? null,
      newCount: Number(agg?.newCount ?? 0),
      learningCount: Number(agg?.learningCount ?? 0),
      dueCount: Number(agg?.dueCount ?? 0),
      totalCards: Number(agg?.totalCards ?? 0),
      updatedAt: d.updatedAt.toISOString(),
    }
  })

  return apiSuccess({ decks }, "Study decks retrieved.")
}

async function handleCreateDeck(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, createStudyDeckSchema)
  if (!body.ok) return body.response

  if (isMemoryTestMode()) {
    const created = createMemoryDeck(auth.user.id, body.data)
    if (!created.ok) {
      return apiError(created.message, created.status, created.code)
    }
    return apiSuccess({ deck: created.deck }, "Deck created.", 201)
  }

  const { description, categoryId, accentColor, iconKey } = body.data
  const name = normalizeDeckPath(body.data.name)
  if (!name) {
    return apiError(
      "Please enter a valid deck name.",
      400,
      "INVALID_DECK_NAME"
    )
  }

  const existing = await prisma.studyDeck.findUnique({
    where: { userId_name: { userId: auth.user.id, name } },
    select: { id: true },
  })
  if (existing) {
    return apiError(
      "You already have a deck with this name.",
      409,
      "DECK_NAME_EXISTS"
    )
  }

  let resolvedCategoryId: string | null = null
  if (categoryId) {
    const cat = await prisma.examCategory.findFirst({
      where: { id: categoryId, deletedAt: null },
      select: { id: true },
    })
    if (!cat) {
      return apiError(
        "Selected category does not exist.",
        400,
        "INVALID_CATEGORY"
      )
    }
    resolvedCategoryId = cat.id
  }

  const created = await prisma.studyDeck.create({
    data: {
      userId: auth.user.id,
      name,
      description: description || null,
      categoryId: resolvedCategoryId,
      accentColor: normalizeHexColor(accentColor, DEFAULT_BRAND_COLOR),
      iconKey: normalizeBrandIcon(iconKey),
    },
    include: {
      category: { select: { id: true, name: true, code: true } },
    },
  })

  const deck: StudyDeckSummary = {
    id: created.id,
    name: created.name,
    description: created.description ?? "",
    accentColor: created.accentColor,
    iconKey: created.iconKey,
    categoryId: created.categoryId,
    categoryName: created.category?.name ?? null,
    categoryCode: created.category?.code ?? null,
    newCount: 0,
    learningCount: 0,
    dueCount: 0,
    totalCards: 0,
    updatedAt: created.updatedAt.toISOString(),
  }

  return apiSuccess({ deck }, "Deck created.", 201)
}

export const GET = withApiGuard(handleGetDecks, {
  rateLimit: { scope: "decks-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateDeck, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})
