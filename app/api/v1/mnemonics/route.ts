import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { isStaffRole } from "@/auth.config"
import { requireAuth } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { getPlatformState } from "@/lib/server/platform-store"
import { createMnemonicSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

async function handleGetMnemonics(request: NextRequest) {
  const authResult = await requireAuth(request)
  if (!authResult.ok) return authResult.response
  const auth = authResult
  const questionId = request.nextUrl.searchParams.get("questionId")
  const isStaff = isStaffRole(auth.user.role)

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    let items = state.mnemonics.filter(
      (m) =>
        m.status === "PUBLISHED" || isStaff || m.authorId === auth.user.id
    )
    if (questionId) items = items.filter((m) => m.questionId === questionId)
    const formatted = items
      .sort((a, b) => b.upvotesCount - a.upvotesCount)
      .map((m) => ({
        id: m.id,
        questionId: m.questionId,
        authorId: m.authorId,
        authorName: m.authorName,
        content: m.content,
        upvotesCount: m.upvotesCount,
        upvotedByMe: m.voterIds.includes(auth.user.id),
        status: m.status,
        createdAtMs: m.createdAtMs,
      }))
    return apiSuccess({ mnemonics: formatted }, "Mnemonics retrieved.")
  }

  const { hasActiveRankedOrLive } = await getActiveExamLockState(
    auth.user.id,
    Date.now()
  )
  if (hasActiveRankedOrLive) {
    return apiError(
      "Mnemonics are paused while a live or friend challenge exam is in progress.",
      403,
      "LIVE_EXAM_IN_PROGRESS"
    )
  }

  const rows = await prisma.questionMnemonic.findMany({
    where: {
      deletedAt: null,
      ...(questionId ? { questionId } : {}),
      question: {
        deletedAt: null,
        NOT: {
          examQuestions: {
            some: {
              exam: {
                type: "LIVE_MODEL_TEST",
                status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
                deletedAt: null,
                OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
              },
            },
          },
        },
      },
      ...(isStaff
        ? {}
        : {
            OR: [{ status: "PUBLISHED" }, { userId: auth.user.id }],
          }),
    },
    include: {
      user: { select: { name: true } },
      votes: {
        where: { userId: auth.user.id },
        select: { userId: true },
        take: 1,
      },
    },
    orderBy: { upvotesCount: "desc" },
    take: 40,
  })

  const formatted = rows.map((m) => ({
    id: m.id,
    questionId: m.questionId,
    authorId: m.userId,
    authorName: m.user.name?.trim() || "Aspirant",
    content: m.content,
    upvotesCount: m.upvotesCount,
    upvotedByMe: m.votes.length > 0,
    status: m.status,
    createdAtMs: m.createdAt.getTime(),
  }))

  return apiSuccess({ mnemonics: formatted }, "Mnemonics retrieved.")
}

async function handlePostMnemonic(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const parsed = await parseValidatedBody(request, createMnemonicSchema)
  if (!parsed.ok) return parsed.response

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const question = state.questions.find(
      (q) => q.id === parsed.data.questionId && q.status === "PUBLISHED"
    )
    if (!question) {
      return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
    }
    const mnemonic = {
      id: `mne_${randomUUID().slice(0, 12)}`,
      questionId: question.id,
      authorId: auth.user.id,
      authorName: auth.user.name || auth.user.email,
      content: parsed.data.content,
      upvotesCount: 0,
      voterIds: [],
      status: "IN_REVIEW" as const,
      createdAtMs: Date.now(),
    }
    state.mnemonics.unshift(mnemonic)
    return apiSuccess(
      {
        mnemonic: {
          id: mnemonic.id,
          questionId: mnemonic.questionId,
          authorId: mnemonic.authorId,
          authorName: mnemonic.authorName,
          content: mnemonic.content,
          upvotesCount: 0,
          upvotedByMe: false,
          status: mnemonic.status,
          createdAtMs: mnemonic.createdAtMs,
        },
      },
      "Mnemonic submitted for moderation.",
      201
    )
  }

  const question = await prisma.question.findFirst({
    where: { id: parsed.data.questionId, status: "PUBLISHED", deletedAt: null },
  })
  if (!question) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  const created = await prisma.questionMnemonic.create({
    data: {
      questionId: question.id,
      userId: auth.user.id,
      content: parsed.data.content,
      upvotesCount: 0,
      status: "IN_REVIEW",
    },
  })

  return apiSuccess(
    {
      mnemonic: {
        id: created.id,
        questionId: created.questionId,
        authorId: created.userId,
        authorName: auth.user.name || auth.user.email,
        content: created.content,
        upvotesCount: 0,
        upvotedByMe: false,
        status: created.status,
        createdAtMs: created.createdAt.getTime(),
      },
    },
    "Mnemonic submitted for moderation.",
    201
  )
}

export const GET = withApiGuard(handleGetMnemonics, {
  rateLimit: { scope: "mnemonics-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostMnemonic, {
  rateLimit: { scope: "mnemonics-write", ...RATE_LIMIT_POLICIES.mutation },
})
