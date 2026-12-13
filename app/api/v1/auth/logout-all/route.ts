import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { clearAuthCookies } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

/**
 * Revokes ALL active sessions across all devices immediately by:
 * 1. Incrementing user.tokenVersion (immediately invalidates all active Access JWTs)
 * 2. Revoking all Refresh Tokens for the user
 * 3. Clearing auth cookies on the current device
 */
async function handleLogoutAll(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    await recordAuditEvent({
      request,
      action: "AUTH_UNAUTHORIZED_ACCESS",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/logout-all" },
    })
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  await db.users.incrementTokenVersion(auth.user.id)
  await db.refreshTokens.revokeAllForUser(auth.user.id)

  await recordAuditEvent({
    request,
    action: "AUTH_LOGOUT_ALL",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
  })

  const response = apiSuccess(
    { loggedOutAllDevices: true },
    "Signed out from all devices successfully."
  )
  clearAuthCookies(response)
  return response
}

export const POST = withApiGuard(handleLogoutAll, {
  rateLimit: { scope: "logout-all", ...RATE_LIMIT_POLICIES.authSession },
})
