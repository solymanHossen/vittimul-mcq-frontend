import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  generateInviteCode,
  getPlatformState,
} from "@/lib/server/platform-store"
import { createChallengeSchema } from "@/lib/validators/platform"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { FriendChallenge } from "@/types/domain"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const state = getPlatformState()
  return apiSuccess(
    { challenges: state.challenges },
    "Friend challenges retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = createChallengeSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const state = getPlatformState()
  const exam = state.exams.find(
    (e) => e.id === parsed.data.examId && e.status === "PUBLISHED"
  )
  if (!exam) {
    return apiError("Exam not found.", 404, "EXAM_NOT_FOUND")
  }

  const now = Date.now()
  const challenge: FriendChallenge = {
    id: `chl_${randomUUID().slice(0, 12)}`,
    hostId: auth.user.id,
    hostName: auth.user.name || auth.user.email,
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
