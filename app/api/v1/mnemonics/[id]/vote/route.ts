import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handleVoteMnemonic(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { id } = await context.params

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const mnemonic = state.mnemonics.find((m) => m.id === id)
    if (!mnemonic) {
      return apiError("Mnemonic not found.", 404, "MNEMONIC_NOT_FOUND")
    }
    if (mnemonic.status !== "PUBLISHED") {
      return apiError(
        "Only published mnemonics can receive votes.",
        403,
        "MNEMONIC_NOT_PUBLISHED"
      )
    }
    const idx = mnemonic.voterIds.indexOf(auth.user.id)
    let upvotedByMe: boolean
    if (idx >= 0) {
      mnemonic.voterIds.splice(idx, 1)
      mnemonic.upvotesCount = Math.max(0, mnemonic.upvotesCount - 1)
      upvotedByMe = false
    } else {
      mnemonic.voterIds.push(auth.user.id)
      mnemonic.upvotesCount += 1
      upvotedByMe = true
    }
    return apiSuccess(
      { id: mnemonic.id, upvotesCount: mnemonic.upvotesCount, upvotedByMe },
      upvotedByMe ? "Mnemonic upvoted." : "Upvote removed."
    )
  }

  const mnemonic = await prisma.questionMnemonic.findUnique({ where: { id } })
  if (!mnemonic || mnemonic.deletedAt) {
    return apiError("Mnemonic not found.", 404, "MNEMONIC_NOT_FOUND")
  }
  if (mnemonic.status !== "PUBLISHED") {
    return apiError(
      "Only published mnemonics can receive votes.",
      403,
      "MNEMONIC_NOT_PUBLISHED"
    )
  }

  const existing = await prisma.questionMnemonicVote.findUnique({
    where: { mnemonicId_userId: { mnemonicId: id, userId: auth.user.id } },
  })

  let upvotedByMe: boolean
  let nextCount: number
  if (existing) {
    await prisma.questionMnemonicVote.delete({
      where: { mnemonicId_userId: { mnemonicId: id, userId: auth.user.id } },
    })
    nextCount = Math.max(0, mnemonic.upvotesCount - 1)
    upvotedByMe = false
  } else {
    await prisma.questionMnemonicVote.create({
      data: { mnemonicId: id, userId: auth.user.id },
    })
    nextCount = mnemonic.upvotesCount + 1
    upvotedByMe = true
  }

  await prisma.questionMnemonic.update({
    where: { id },
    data: { upvotesCount: nextCount },
  })

  return apiSuccess(
    { id, upvotesCount: nextCount, upvotedByMe },
    upvotedByMe ? "Mnemonic upvoted." : "Upvote removed."
  )
}

export const POST = withApiGuard(handleVoteMnemonic, {
  rateLimit: { scope: "mnemonic-vote", ...RATE_LIMIT_POLICIES.mutation },
})
