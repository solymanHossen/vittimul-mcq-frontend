import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { id } = await context.params
  const state = getPlatformState()
  const mnemonic = state.mnemonics.find((m) => m.id === id)
  if (!mnemonic) {
    return apiError("Mnemonic not found.", 404, "MNEMONIC_NOT_FOUND")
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
    {
      id: mnemonic.id,
      upvotesCount: mnemonic.upvotesCount,
      upvotedByMe,
    },
    upvotedByMe ? "Mnemonic upvoted." : "Upvote removed."
  )
}
