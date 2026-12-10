import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { resolveReportSchema } from "@/lib/validators/platform"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (
    auth.user.role !== "ADMIN" &&
    auth.user.role !== "SUPER_ADMIN" &&
    auth.user.role !== "TEACHER"
  ) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/reports/[id]", method: "PATCH" },
    })
    return apiError(
      "Only Teachers or Admins can resolve question reports.",
      403,
      "FORBIDDEN"
    )
  }

  const { id } = await context.params
  const state = getPlatformState()
  const report = state.reports.find((r) => r.id === id)
  if (!report) {
    return apiError("Report not found.", 404, "REPORT_NOT_FOUND")
  }

  if (report.status !== "PENDING") {
    return apiError(
      "This report is already in a terminal state.",
      409,
      "REPORT_ALREADY_RESOLVED"
    )
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = resolveReportSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  report.status = parsed.data.status
  report.resolutionNote = parsed.data.resolutionNote
  report.resolvedById = auth.user.id
  report.resolvedAtMs = Date.now()

  return apiSuccess({ report }, "Report updated.")
}
