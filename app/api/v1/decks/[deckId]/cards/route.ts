import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { addMemoryDeckCard } from "@/lib/server/deck-memory-store"
import { addStudyDeckCardSchema } from "@/lib/validators/platform"
import { buildCategoryQuestionWhere } from "@/lib/server/review-helpers"
import { FSRS_SCHEDULER_VERSION } from "@/lib/engine/fsrs"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { Prisma } from "@/lib/generated/prisma/client"

type RouteContext = { params: Promise<{ deckId: string }> }

async function handleAddDeckCards(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { deckId } = await context.params
  const body = await parseValidatedBody(request, addStudyDeckCardSchema)
  if (!body.ok) return body.response

  if (isMemoryTestMode()) {
    const res = addMemoryDeckCard(auth.user.id, deckId, body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    return apiSuccess(res.data, res.message, res.status)
  }

  const deck = await prisma.studyDeck.findFirst({
    where: { id: deckId, userId: auth.user.id },
    select: { id: true, name: true },
  })
  if (!deck) {
    return apiError("Deck not found.", 404, "DECK_NOT_FOUND")
  }

  const payload = body.data

  if (payload.mode === "MANUAL") {
    const card = await prisma.studyDeckCard.create({
      data: {
        deckId: deck.id,
        userId: auth.user.id,
        front: payload.front,
        back: payload.back,
        note: payload.note || null,
        schedulerVersion: FSRS_SCHEDULER_VERSION,
      },
    })
    await prisma.studyDeck.update({
      where: { id: deck.id },
      data: { updatedAt: new Date() },
    })
    return apiSuccess({ card, addedCount: 1 }, "Flashcard added.", 201)
  }

  if (payload.mode === "QUESTION") {
    if (payload.remove) {
      await prisma.studyDeckCard.deleteMany({
        where: {
          deckId: deck.id,
          userId: auth.user.id,
          questionId: payload.questionId,
        },
      })
      return apiSuccess(
        { deckId: deck.id, questionId: payload.questionId, added: false },
        `Removed from ${deck.name}.`
      )
    }

    const now = new Date()
    const q = await prisma.question.findFirst({
      where: {
        id: payload.questionId,
        status: "PUBLISHED",
        deletedAt: null,
      },
      select: {
        id: true,
        examQuestions: {
          where: {
            exam: {
              type: "LIVE_MODEL_TEST",
              status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
              deletedAt: null,
              OR: [{ endsAt: null }, { endsAt: { gt: now } }],
            },
          },
          select: { examId: true },
          take: 1,
        },
      },
    })
    if (!q) {
      return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
    }
    if (q.examQuestions.length > 0) {
      return apiError(
        "This question is reserved for an upcoming or active Live Model Test and cannot be added to a deck yet.",
        403,
        "QUESTION_LOCKED_FOR_LIVE_EXAM"
      )
    }

    const card = await prisma.studyDeckCard.upsert({
      where: {
        deckId_questionId: { deckId: deck.id, questionId: q.id },
      },
      create: {
        deckId: deck.id,
        userId: auth.user.id,
        questionId: q.id,
        schedulerVersion: FSRS_SCHEDULER_VERSION,
      },
      update: {},
    })
    await prisma.studyDeck.update({
      where: { id: deck.id },
      data: { updatedAt: new Date() },
    })
    return apiSuccess(
      { card, deckId: deck.id, questionId: q.id, added: true },
      `Added to ${deck.name}.`,
      201
    )
  }

  // IMPORT mode: bulk import up to `limit` questions by Subject / Chapter / Category / Mistakes / Favorites
  const categoryWhere = buildCategoryQuestionWhere(payload.categoryId)
  const nowImport = new Date()
  const andConditions: Prisma.QuestionWhereInput[] = [
    {
      NOT: {
        examQuestions: {
          some: {
            exam: {
              type: "LIVE_MODEL_TEST",
              status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
              deletedAt: null,
              OR: [{ endsAt: null }, { endsAt: { gt: nowImport } }],
            },
          },
        },
      },
    },
    ...(categoryWhere ? [categoryWhere] : []),
    ...(payload.onlyFavorites
      ? [
          {
            userProgress: {
              some: { userId: auth.user.id, isBookmarked: true },
            },
          },
        ]
      : []),
    ...(payload.onlyMistakes
      ? [
          {
            userProgress: {
              some: { userId: auth.user.id, mistakeCount: { gt: 0 } },
            },
          },
        ]
      : []),
  ]

  const whereClause: Prisma.QuestionWhereInput = {
    status: "PUBLISHED",
    deletedAt: null,
    ...(payload.topicId ? { topicId: payload.topicId } : {}),
    ...(payload.subjectId
      ? { topic: { subjectId: payload.subjectId, deletedAt: null } }
      : {}),
    ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    // Exclude questions already in this deck
    deckCards: {
      none: { deckId: deck.id, userId: auth.user.id },
    },
  }

  const candidates = await prisma.question.findMany({
    where: whereClause,
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: payload.limit,
  })

  if (candidates.length === 0) {
    return apiSuccess(
      { addedCount: 0, deckId: deck.id },
      "No new matching questions to import."
    )
  }

  const result = await prisma.studyDeckCard.createMany({
    data: candidates.map((c) => ({
      deckId: deck.id,
      userId: auth.user.id,
      questionId: c.id,
      schedulerVersion: FSRS_SCHEDULER_VERSION,
    })),
    skipDuplicates: true,
  })

  await prisma.studyDeck.update({
    where: { id: deck.id },
    data: { updatedAt: new Date() },
  })

  return apiSuccess(
    { addedCount: result.count, deckId: deck.id },
    `Imported ${result.count} question${result.count === 1 ? "" : "s"} into ${deck.name}.`,
    201
  )
}

export const POST = withApiGuard(handleAddDeckCards, {
  rateLimit: { scope: "decks-write", ...RATE_LIMIT_POLICIES.mutation },
})
