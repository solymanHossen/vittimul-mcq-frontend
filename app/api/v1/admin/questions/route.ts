import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { createQuestionSchema } from "@/lib/validators/platform"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

function isStaff(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "TEACHER"
}

async function handleGetAdminQuestions(request: NextRequest) {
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

  const rawBody = body.data as Record<string, unknown>
  const publishImmediately =
    rawBody.publishImmediately === true &&
    (auth.user.role === "ADMIN" || auth.user.role === "SUPER_ADMIN")

  const created = await adminDb.questions.create(auth.user.id, {
    ...parsed.data,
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
    publishImmediately ? "Question created and published." : "Question draft created.",
    201
  )
}

async function handleDeleteAdminQuestion(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (auth.user.role !== "ADMIN" && auth.user.role !== "SUPER_ADMIN") {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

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
