import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { createQuestionSchema } from "@/lib/validators/platform"
import { computeContentHash } from "@/lib/engine/curriculum"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { Question } from "@/types/domain"

function isStaff(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "TEACHER"
}

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isStaff(auth.user.role)) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/admin/questions", method: "GET" },
    })
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const state = getPlatformState()
  return apiSuccess(
    { questions: state.questions },
    "Studio questions retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isStaff(auth.user.role)) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/admin/questions", method: "POST" },
    })
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = createQuestionSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const state = getPlatformState()
  if (!state.topics.some((t) => t.id === parsed.data.topicId)) {
    return apiError("Topic not found.", 404, "TOPIC_NOT_FOUND")
  }

  const contentHash = computeContentHash(
    parsed.data.statement,
    parsed.data.options.map((o) => o.label)
  )

  const question: Question = {
    id: `q_${randomUUID().slice(0, 12)}`,
    topicId: parsed.data.topicId,
    statement: parsed.data.statement,
    explanation: parsed.data.explanation,
    difficulty: parsed.data.difficulty,
    isVideoCheckpoint: false,
    contentHash,
    status: "IN_REVIEW",
    latestVersion: 0,
    createdById: auth.user.id,
    reviewedById: null,
    examSourceNames: parsed.data.examSourceNames,
    options: parsed.data.options.map((o, idx) => ({
      optionKey: o.optionKey,
      label: o.label,
      isCorrect: o.isCorrect,
      order: idx + 1,
    })),
    revisions: [],
    stats: {
      totalAttempts: 0,
      totalCorrect: 0,
      avgTimeSec: 0,
    },
  }

  state.questions.unshift(question)
  return apiSuccess({ question }, "Question draft created.", 201)
}
