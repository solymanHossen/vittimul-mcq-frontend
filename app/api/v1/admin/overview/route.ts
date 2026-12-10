import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { apiError, apiSuccess } from "@/lib/server/response"

function isStaff(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "TEACHER"
}

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isStaff(auth.user.role)) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/admin/overview", method: "GET" },
    })
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const stats = await adminDb.getOverview()
  return apiSuccess({ stats }, "Admin overview retrieved.")
}
