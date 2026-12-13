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

const createExamSchema = z.object({
  title: z.string().trim().min(3).max(200),
  type: z.enum(["LIVE_MODEL_TEST", "PRACTICE"]).default("LIVE_MODEL_TEST"),
  categoryId: z.string().trim().min(2).max(60),
  durationMin: z.number().int().min(5).max(240).default(30),
  marksPerCorrectCenti: z.number().int().min(25).max(500).default(100),
  negativeMarkCenti: z.number().int().min(0).max(200).default(25),
  startsAtIso: z.string().nullable().optional(),
  questionIds: z.array(z.string()).optional().default([]),
})

const patchExamSchema = z.object({
  id: z.string().trim().min(2).max(60),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
})

async function handleGetAdminExams(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role) && auth.user.role !== "TEACHER") {
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const exams = await adminDb.exams.listAll()
  return apiSuccess({ exams }, "Exams retrieved.")
}

async function handleCreateAdminExam(request: NextRequest) {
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
  const parsed = createExamSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const res = await adminDb.exams.create(auth.user.id, parsed.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_EXAM_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { examId: res.exam.id, title: res.exam.title },
  })
  return apiSuccess({ exam: res.exam }, "Exam created and published.", 201)
}

async function handlePatchAdminExam(request: NextRequest) {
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
  const parsed = patchExamSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const ok = await adminDb.exams.updateStatus(parsed.data.id, parsed.data.status)
  if (!ok) {
    return apiError("Exam not found.", 404, "EXAM_NOT_FOUND")
  }
  return apiSuccess({ updated: true }, "Exam status updated.")
}

export const GET = withApiGuard(handleGetAdminExams, {
  rateLimit: { scope: "admin-exams-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateAdminExam, {
  rateLimit: { scope: "admin-exams-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const PATCH = withApiGuard(handlePatchAdminExam, {
  rateLimit: { scope: "admin-exams-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
