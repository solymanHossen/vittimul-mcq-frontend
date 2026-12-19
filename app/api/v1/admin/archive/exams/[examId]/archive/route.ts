import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { archiveExamActionSchema } from "@/lib/validators/archive"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleArchiveExam(request: NextRequest, context: RouteContext) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/archive/exams/[examId]/archive",
  })
  if (!auth.ok) return auth.response

  const { examId } = await context.params

  let payload: Record<string, unknown> = {}
  const rawBody = await request.text()
  if (rawBody.trim().length > 0) {
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>
    } catch {
      return apiError("Invalid JSON request body.", 400, "INVALID_JSON")
    }
  }

  const parsed = archiveExamActionSchema.safeParse(payload)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const res = await archiveService.archiveExam(auth.user.id, examId, parsed.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_EXAM_ARCHIVED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      examId,
      previousStatus: res.previousStatus,
      reason: parsed.data.reason ?? null,
      activeAttemptsInGrace: res.activeAttemptsInGrace,
    },
  })

  return apiSuccess(
    res,
    res.activeAttemptsInGrace > 0
      ? `Exam archived. ${res.activeAttemptsInGrace} active attempt(s) will finish gracefully.`
      : "Exam archived successfully."
  )
}

export const POST = withApiGuard(handleArchiveExam, {
  rateLimit: {
    scope: "admin-archive-write",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
