import type { NextRequest } from "next/server"
import { auditLogQuerySchema } from "@/lib/validators"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
} from "@/lib/server/response"

export async function GET(request: NextRequest) {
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

  if (auth.user.role !== "ADMIN" && auth.user.role !== "SUPER_ADMIN") {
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
