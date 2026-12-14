import type { NextRequest } from "next/server"
import { z } from "zod"
import { isAdminRole } from "@/auth.config"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { createQuestionSchema } from "@/lib/validators/platform"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

const adminCreateQuestionSchema = createQuestionSchema.extend({
  publishImmediately: z.boolean().optional(),
})

async function handleGetAdminQuestions(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/questions",
  })
  if (!auth.ok) return auth.response

  const cursor = request.nextUrl.searchParams.get("cursor") || undefined
  const limitParam = Number(request.nextUrl.searchParams.get("limit"))
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 50

  const { questions, nextCursor } = await adminDb.questions.listCursor({
    cursor,
    limit,
  })
  return apiSuccess({ questions, nextCursor }, "Studio questions retrieved.")
}

async function handleCreateAdminQuestion(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/questions",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, adminCreateQuestionSchema)
  if (!body.ok) return body.response

  const publishImmediately =
    body.data.publishImmediately === true && isAdminRole(auth.user.role)

  const created = await adminDb.questions.create(auth.user.id, {
    ...body.data,
    publishImmediately,
  })
  if (!created.ok) {
    return apiError(created.message, created.status, created.code)
  }

  await recordAuditEvent({
    request,
    action: publishImmediately
      ? "ADMIN_QUESTION_PUBLISHED"
      : "ADMIN_QUESTION_DRAFT_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { questionId: created.question.id },
  })

  return apiSuccess(
    { question: created.question },
    publishImmediately
      ? "Question created and published."
      : "Question draft created.",
    201
  )
}

async function handleDeleteAdminQuestion(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/questions",
  })
  if (!auth.ok) return auth.response

  const id = request.nextUrl.searchParams.get("id")
  if (!id) {
    return apiError("Question id required.", 400, "INVALID_PARAMS")
  }

  const ok = await adminDb.questions.archive(id)
  if (!ok) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_QUESTION_ARCHIVED",
    severity: "WARN",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { questionId: id },
  })

  return apiSuccess({ archived: true, id }, "Question archived.")
}

export const GET = withApiGuard(handleGetAdminQuestions, {
  rateLimit: { scope: "admin-questions-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateAdminQuestion, {
  rateLimit: { scope: "admin-questions-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const DELETE = withApiGuard(handleDeleteAdminQuestion, {
  rateLimit: { scope: "admin-questions-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
