import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { createMnemonicSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

async function handleGetMnemonics(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const questionId = request.nextUrl.searchParams.get("questionId")
  const isStaff =
    auth?.user.role === "ADMIN" ||
    auth?.user.role === "SUPER_ADMIN" ||
    auth?.user.role === "TEACHER"

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    let items = state.mnemonics.filter(
      (m) =>
        m.status === "PUBLISHED" ||
        isStaff ||
        (auth && m.authorId === auth.user.id)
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
        upvotedByMe: auth ? m.voterIds.includes(auth.user.id) : false,
        status: m.status,
        createdAtMs: m.createdAtMs,
      }))
    return apiSuccess({ mnemonics: formatted }, "Mnemonics retrieved.")
  }

  const rows = await prisma.questionMnemonic.findMany({
    where: {
      deletedAt: null,
      ...(questionId ? { questionId } : {}),
      ...(isStaff
        ? {}
        : {
            OR: [
              { status: "PUBLISHED" },
              ...(auth ? [{ userId: auth.user.id }] : []),
            ],
          }),
    },
    include: {
      user: { select: { name: true, email: true } },
      votes: { select: { userId: true } },
    },
    orderBy: { upvotesCount: "desc" },
    take: 40,
  })

  const formatted = rows.map((m) => ({
    id: m.id,
    questionId: m.questionId,
    authorId: m.userId,
    authorName: m.user.name || m.user.email,
    content: m.content,
    upvotesCount: m.upvotesCount,
    upvotedByMe: auth ? m.votes.some((v) => v.userId === auth.user.id) : false,
    status: m.status,
    createdAtMs: m.createdAt.getTime(),
  }))

  return apiSuccess({ mnemonics: formatted }, "Mnemonics retrieved.")
}

async function handlePostMnemonic(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = createMnemonicSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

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
