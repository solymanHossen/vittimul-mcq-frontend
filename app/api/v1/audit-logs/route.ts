import type { NextRequest } from "next/server"
import { auditLogQuerySchema } from "@/lib/validators"
import { authenticateRequest } from "@/lib/server/auth-service"
import { isAdminRole } from "@/auth.config"
import { db } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
} from "@/lib/server/response"

async function handleGetAuditLogs(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    await recordAuditEvent({
      request,
      action: "AUTH_UNAUTHORIZED_ACCESS",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/audit-logs" },
    })
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (!isAdminRole(auth.user.role)) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/audit-logs", role: auth.user.role },
    })
    return apiError(
      "Administrator privileges are required to view security audit logs.",
      403,
      "FORBIDDEN"
    )
  }

  const sp = request.nextUrl.searchParams
  const parsed = auditLogQuerySchema.safeParse({
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
    action: sp.get("action") ?? undefined,
    severity: sp.get("severity") ?? undefined,
    userId: sp.get("userId") ?? undefined,
    email: sp.get("email") ?? undefined,
  })

  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const result = await db.auditLogs.query(parsed.data)

  return apiSuccess(result, "Audit logs retrieved successfully.")
}

export const GET = withApiGuard(handleGetAuditLogs, {
  rateLimit: { scope: "audit-logs-read", ...RATE_LIMIT_POLICIES.read },
})
