import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { resolveReportSchema } from "@/lib/validators/platform"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handleResolveReport(request: NextRequest, context: RouteContext) {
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

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = resolveReportSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { id } = await context.params
  const res = await adminDb.reports.resolve(id, auth.user.id, parsed.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  return apiSuccess({ report: res.report }, "Report updated.")
}

export const PATCH = withApiGuard(handleResolveReport, {
  rateLimit: { scope: "admin-reports-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
