import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { planService } from "@/lib/server/plan-service"
import {
  generateInviteCode,
  getPlatformState,
} from "@/lib/server/platform-store"
import { createChallengeSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { FriendChallenge } from "@/types/domain"

async function handleGetChallenges(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const visible = state.challenges.filter(
      (c) =>
        c.hostId === auth.user.id || c.participantIds.includes(auth.user.id)
    )
    return apiSuccess(
      { challenges: visible },
      "Friend challenges retrieved."
    )
  }

  const rows = await prisma.friendChallenge.findMany({
    where: {
      exam: { deletedAt: null },
      OR: [
        { hostId: auth.user.id },
        { participants: { some: { userId: auth.user.id } } },
      ],
    },
    include: {
      host: { select: { name: true } },
      exam: { select: { title: true, latestVersion: true } },
      participants: { select: { userId: true } },
      attempts: {
        where: { submittedAt: { not: null } },
        include: { user: { select: { name: true } } },
        orderBy: [{ finalScoreCenti: "desc" }, { durationSec: "asc" }],
      },
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  })

  const challenges: FriendChallenge[] = rows.map((c) => ({
    id: c.id,
    hostId: c.hostId,
    hostName: c.host.name?.trim() || "Aspirant",
    examId: c.examId,
    examTitle: c.exam.title,
    examRevisionVersion: c.exam.latestVersion,
    inviteCode: c.inviteCode,
    status: c.status,
    expiresAtMs: c.expiresAt.getTime(),
    createdAtMs: c.createdAt.getTime(),
    participantIds: c.participants.map((p) => p.userId),
    entries: c.attempts.map((a) => ({
      userId: a.userId,
      displayName: a.user.name?.trim() || "Aspirant",
      finalScoreCenti: a.finalScoreCenti,
      durationSec: a.durationSec,
      submittedAtMs: (a.submittedAt ?? a.startedAt).getTime(),
    })),
  }))

  return apiSuccess({ challenges }, "Friend challenges retrieved.")
}

async function handlePostChallenge(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, createChallengeSchema)
  if (!parsed.ok) return parsed.response

  const quota = await planService.assertDailyQuota(auth.user, "CHALLENGE")
  if (!quota.allowed) {
    return apiError(quota.message, quota.status, quota.code)
  }

  const now = Date.now()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const exam = state.exams.find(
      (e) =>
        e.id === parsed.data.examId &&
        e.status === "PUBLISHED" &&
        e.type !== "LIVE_MODEL_TEST" &&
        (e.visibility === "PUBLIC" || e.ownerId === auth.user.id)
    )
    if (!exam) {
      return apiError(
        "Eligible exam not found. Active Live Model Tests cannot be cloned into friend challenges.",
        404,
        "EXAM_NOT_FOUND"
      )
    }
    const challenge: FriendChallenge = {
      id: `chl_${randomUUID().slice(0, 12)}`,
      hostId: auth.user.id,
      hostName: auth.user.name?.trim() || "Aspirant",
      examId: exam.id,
      examTitle: exam.title,
      examRevisionVersion: exam.latestVersion,
      inviteCode: generateInviteCode(),
      status: "OPEN",
      expiresAtMs: now + parsed.data.expiresInHours * 3600_000,
      createdAtMs: now,
      participantIds: [auth.user.id],
      entries: [],
    }
    state.challenges.unshift(challenge)
    return apiSuccess({ challenge }, "Friend challenge room created.", 201)
  }

  const dbExam = await prisma.exam.findFirst({
    where: {
      id: parsed.data.examId,
      status: "PUBLISHED",
      type: { not: "LIVE_MODEL_TEST" },
      deletedAt: null,
      OR: [{ visibility: "PUBLIC" }, { createdById: auth.user.id }],
    },
    include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
  })
  if (!dbExam) {
    return apiError(
      "Eligible exam not found. Active Live Model Tests cannot be cloned into friend challenges.",
      404,
      "EXAM_NOT_FOUND"
    )
  }

  let revisionId = dbExam.revisions[0]?.id
  if (!revisionId) {
    const rev = await prisma.examRevision.create({
      data: {
        examId: dbExam.id,
        version: Math.max(1, dbExam.latestVersion),
        title: dbExam.title,
        durationMin: dbExam.durationMin,
        marksPerCorrectCenti: dbExam.marksPerCorrectCenti,
        negativeMarkCenti: dbExam.negativeMarkCenti,
        shuffleQuestions: dbExam.shuffleQuestions,
        shuffleOptions: dbExam.shuffleOptions,
      },
    })
    revisionId = rev.id
  }

  const created = await prisma.friendChallenge.create({
    data: {
      hostId: auth.user.id,
      examId: dbExam.id,
      examRevisionId: revisionId,
      inviteCode: generateInviteCode(),
      status: "OPEN",
      expiresAt: new Date(now + parsed.data.expiresInHours * 3600_000),
      participants: {
        create: { userId: auth.user.id },
      },
    },
  })

  const challenge: FriendChallenge = {
    id: created.id,
    hostId: created.hostId,
    hostName: auth.user.name?.trim() || "Aspirant",
    examId: dbExam.id,
    examTitle: dbExam.title,
    examRevisionVersion: dbExam.latestVersion,
    inviteCode: created.inviteCode,
    status: created.status,
    expiresAtMs: created.expiresAt.getTime(),
    createdAtMs: created.createdAt.getTime(),
    participantIds: [auth.user.id],
    entries: [],
  }

  return apiSuccess({ challenge }, "Friend challenge room created.", 201)
}

export const GET = withApiGuard(handleGetChallenges, {
  rateLimit: { scope: "challenges-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostChallenge, {
  rateLimit: { scope: "challenges-write", ...RATE_LIMIT_POLICIES.mutation },
})
