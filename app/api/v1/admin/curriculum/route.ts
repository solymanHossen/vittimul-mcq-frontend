import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

function isAdmin(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

const createCurriculumSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("SUBJECT"),
    name: z.string().trim().min(2).max(120),
    order: z.number().int().min(0).max(999).optional(),
  }),
  z.object({
    entity: z.literal("TOPIC"),
    subjectId: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional(),
    order: z.number().int().min(0).max(999).optional(),
  }),
])

async function handleGetCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role) && auth.user.role !== "TEACHER") {
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const data = await adminDb.curriculum.list()
  return apiSuccess(data, "Curriculum retrieved.")
}

async function handleCreateCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON body.", 400, "INVALID_JSON")
  }

  const parsed = createCurriculumSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  if (parsed.data.entity === "SUBJECT") {
    const subject = await adminDb.curriculum.createSubject(parsed.data)
    await recordAuditEvent({
      request,
      action: "ADMIN_SUBJECT_CREATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { subjectId: subject.id },
    })
    return apiSuccess({ subject }, "Subject created.", 201)
  }

  const topic = await adminDb.curriculum.createTopic(parsed.data)
  if (!topic) {
    return apiError("Parent subject not found.", 404, "SUBJECT_NOT_FOUND")
  }
  await recordAuditEvent({
    request,
    action: "ADMIN_TOPIC_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { topicId: topic.id, subjectId: topic.subjectId },
  })
  return apiSuccess({ topic }, "Topic created.", 201)
}

async function handleDeleteCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const entity = request.nextUrl.searchParams.get("entity")
  const id = request.nextUrl.searchParams.get("id")
  if (!id || (entity !== "SUBJECT" && entity !== "TOPIC")) {
    return apiError("Valid entity and id required.", 400, "INVALID_PARAMS")
  }

  const ok =
    entity === "SUBJECT"
      ? await adminDb.curriculum.deleteSubject(id)
      : await adminDb.curriculum.deleteTopic(id)
  if (!ok) {
    return apiError("Item not found.", 404, "NOT_FOUND")
  }
  return apiSuccess({ deleted: true, id }, `${entity} deleted.`)
}

export const GET = withApiGuard(handleGetCurriculum, {
  rateLimit: { scope: "admin-curriculum-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateCurriculum, {
  rateLimit: { scope: "admin-curriculum-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const DELETE = withApiGuard(handleDeleteCurriculum, {
  rateLimit: { scope: "admin-curriculum-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
