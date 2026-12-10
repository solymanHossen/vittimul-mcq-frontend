import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ code: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { code } = await context.params
  const normalized = code.trim().toUpperCase()
  const state = getPlatformState()

  const challenge = state.challenges.find((c) => c.inviteCode === normalized)
  if (!challenge) {
    return apiError(
      "Challenge room not found for that invite code.",
      404,
      "CHALLENGE_NOT_FOUND"
    )
  }

  if (challenge.status !== "OPEN" || challenge.expiresAtMs <= Date.now()) {
    return apiError(
      "This challenge is closed or has expired.",
      400,
      "CHALLENGE_CLOSED"
    )
  }

  if (!challenge.participantIds.includes(auth.user.id)) {
    challenge.participantIds.push(auth.user.id)
  }

  return apiSuccess({ challenge }, "Joined challenge room.")
}
