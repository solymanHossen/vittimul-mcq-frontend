import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

const createQbSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("FOLDER"),
    name: z.string().trim().min(2).max(160),
    shortCode: z.string().trim().min(1).max(20),
    subtitle: z.string().trim().min(2).max(255),
    categoryId: z.string().trim().min(2).max(60),
    parentId: z.string().trim().max(60).nullable().optional(),
  }),
  z.object({
    entity: z.literal("PAPER"),
    folderId: z.string().trim().min(2).max(60),
    title: z.string().trim().min(2).max(200),
    subtitle: z.string().trim().max(255).optional().default(""),
    unitCode: z.string().trim().min(1).max(32),
    year: z.string().trim().min(2).max(16),
    durationMin: z.number().int().min(5).max(240).default(60),
    negativeMarkCenti: z.number().int().min(0).max(100).default(25),
    questionIds: z.array(z.string()).optional().default([]),
  }),
])

async function handleGetAdminQb(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/question-bank",
  })
  if (!auth.ok) return auth.response

  const data = await adminDb.questionBank.listTree()
  return apiSuccess(data, "Question bank hierarchy retrieved.")
}

async function handleCreateAdminQb(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/question-bank",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, createQbSchema)
  if (!body.ok) return body.response

  if (body.data.entity === "FOLDER") {
    const res = await adminDb.questionBank.createFolder(body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    await recordAuditEvent({
      request,
      action: "ADMIN_QB_FOLDER_CREATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { folderId: res.folder.id, path: res.folder.path },
    })
    return apiSuccess({ folder: res.folder }, "Question bank folder created.", 201)
  }

  const res = await adminDb.questionBank.createPaper(auth.user.id, body.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }
  await recordAuditEvent({
    request,
    action: "ADMIN_QB_PAPER_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      paperId: res.paperId,
      examId: res.examId,
      questionCount: res.questionCount,
    },
  })
  return apiSuccess(
    res,
    "Reusable practice test set created and linked to canonical exam.",
    201
  )
}

async function handleDeleteAdminQb(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/question-bank",
  })
  if (!auth.ok) return auth.response

  const entity = request.nextUrl.searchParams.get("entity")
  const id = request.nextUrl.searchParams.get("id")
  if (!id || (entity !== "FOLDER" && entity !== "PAPER")) {
    return apiError("Valid entity and id required.", 400, "INVALID_PARAMS")
  }

  const ok =
    entity === "FOLDER"
      ? await adminDb.questionBank.deleteFolder(id)
      : await adminDb.questionBank.deletePaper(id)
  if (!ok) {
    return apiError("Item not found.", 404, "NOT_FOUND")
  }
  await recordAuditEvent({
    request,
    action: `ADMIN_QB_${entity}_DELETED`,
    severity: "WARN",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { entity, id },
  })
  return apiSuccess({ deleted: true, id }, `${entity} deleted.`)
}

export const GET = withApiGuard(handleGetAdminQb, {
  rateLimit: { scope: "admin-qb-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateAdminQb, {
  rateLimit: { scope: "admin-qb-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const DELETE = withApiGuard(handleDeleteAdminQb, {
  rateLimit: { scope: "admin-qb-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
