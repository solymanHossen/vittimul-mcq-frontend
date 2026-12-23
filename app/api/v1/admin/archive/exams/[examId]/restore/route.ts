import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { restoreExamActionSchema } from "@/lib/validators/archive"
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

async function handleRestoreExam(request: NextRequest, context: RouteContext) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/archive/exams/[examId]/restore",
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

  const parsed = restoreExamActionSchema.safeParse(payload)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const res = await archiveService.restoreExam(auth.user.id, examId, parsed.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_EXAM_RESTORED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      examId,
      targetStatus: res.status,
      slugAdjusted: res.slugAdjusted,
      slug: res.slug,
      reason: parsed.data.reason ?? null,
    },
  })

  return apiSuccess(
    res,
    res.slugAdjusted
      ? "Exam restored with an updated unique URL slug."
      : "Exam restored successfully."
  )
}

export const POST = withApiGuard(handleRestoreExam, {
  rateLimit: {
    scope: "admin-archive-restore",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
