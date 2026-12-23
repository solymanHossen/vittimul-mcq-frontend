import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { bulkArchiveActionSchema } from "@/lib/validators/archive"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess, parseValidatedBody } from "@/lib/server/response"

async function handleBulkArchive(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/archive/exams/bulk",
  })
  if (!auth.ok) return auth.response

  const parsed = await parseValidatedBody(request, bulkArchiveActionSchema)
  if (!parsed.ok) return parsed.response

  const outcome = await archiveService.bulkAction(auth.user.id, parsed.data)

  await recordAuditEvent({
    request,
    action:
      parsed.data.action === "ARCHIVE"
        ? "ADMIN_EXAM_BULK_ARCHIVED"
        : "ADMIN_EXAM_RESTORED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      action: parsed.data.action,
      processed: outcome.processed,
      succeeded: outcome.succeeded,
      skipped: outcome.skipped,
      failed: outcome.failed,
      reason: parsed.data.reason ?? null,
    },
  })

  return apiSuccess(
    outcome,
    `${outcome.succeeded} exam(s) ${parsed.data.action === "ARCHIVE" ? "archived" : "restored"}.`
  )
}

export const POST = withApiGuard(handleBulkArchive, {
  rateLimit: {
    scope: "admin-archive-bulk",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
