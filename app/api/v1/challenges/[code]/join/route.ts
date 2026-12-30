import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ code: string }>
}

async function handleJoinChallenge(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { code } = await context.params
  const normalized = code.trim().toUpperCase()

  if (isMemoryTestMode()) {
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

  const dbChallenge = await prisma.friendChallenge.findUnique({
    where: { inviteCode: normalized },
    include: {
      host: { select: { name: true } },
      exam: { select: { title: true, latestVersion: true, deletedAt: true } },
      participants: { select: { userId: true } },
    },
  })

  if (!dbChallenge || dbChallenge.exam.deletedAt) {
    return apiError(
      "Challenge room not found for that invite code.",
      404,
      "CHALLENGE_NOT_FOUND"
    )
  }

  if (
    dbChallenge.status !== "OPEN" ||
    dbChallenge.expiresAt.getTime() <= Date.now()
  ) {
    return apiError(
      "This challenge is closed or has expired.",
      400,
      "CHALLENGE_CLOSED"
    )
  }

  await prisma.challengeParticipant.upsert({
    where: {
      challengeId_userId: {
        challengeId: dbChallenge.id,
        userId: auth.user.id,
      },
    },
    create: { challengeId: dbChallenge.id, userId: auth.user.id },
    update: {},
  })

  return apiSuccess(
    {
      challenge: {
        id: dbChallenge.id,
        hostId: dbChallenge.hostId,
        hostName: dbChallenge.host.name?.trim() || "Aspirant",
        examId: dbChallenge.examId,
        examTitle: dbChallenge.exam.title,
        examRevisionVersion: dbChallenge.exam.latestVersion,
        inviteCode: dbChallenge.inviteCode,
        status: dbChallenge.status,
        expiresAtMs: dbChallenge.expiresAt.getTime(),
        createdAtMs: dbChallenge.createdAt.getTime(),
        participantIds: Array.from(
          new Set([
            ...dbChallenge.participants.map((p) => p.userId),
            auth.user.id,
          ])
        ),
        entries: [],
      },
    },
    "Joined challenge room."
  )
}

export const POST = withApiGuard(handleJoinChallenge, {
  rateLimit: { scope: "challenge-join", ...RATE_LIMIT_POLICIES.mutation },
})
