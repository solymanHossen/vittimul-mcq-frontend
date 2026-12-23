import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

/**
 * Transitions all concluded LIVE_MODEL_TEST exams (`endsAt < now`) to ARCHIVED
 * cleanly while leaving active IN_PROGRESS attempts intact for grace completion.
 */
async function handleAutoArchive(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/archive/auto-run",
  })
  if (!auth.ok) return auth.response

  const summary = await archiveService.autoArchiveConcludedLiveExams(
    auth.user.id
  )

  if (summary.archivedCount > 0) {
    await recordAuditEvent({
      request,
      action: "ADMIN_EXAM_AUTO_ARCHIVED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: summary,
    })
  }

  return apiSuccess(
    summary,
    summary.archivedCount > 0
      ? `Auto-archived ${summary.archivedCount} concluded live exam(s).`
      : "No concluded live exams needed archiving."
  )
}

export const POST = withApiGuard(handleAutoArchive, {
  rateLimit: {
    scope: "admin-archive-autorun",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
