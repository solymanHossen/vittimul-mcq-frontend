import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ sessionId: string }>
}

async function handleRevokeSession(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { sessionId } = await context.params
  if (!sessionId || sessionId.length > 128) {
    return apiError("Invalid session identifier.", 400, "INVALID_SESSION_ID")
  }

  const revoked = await db.refreshTokens.revokeSessionForUser(
    auth.user.id,
    sessionId
  )
  if (!revoked) {
    return apiError("Active session not found.", 404, "SESSION_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "AUTH_SESSION_REVOKED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { sessionId },
  })

  return apiSuccess({ revoked: true, sessionId }, "Device session revoked.")
}

export const DELETE = withApiGuard(handleRevokeSession, {
  rateLimit: { scope: "auth-sessions-delete", ...RATE_LIMIT_POLICIES.authSession },
})
