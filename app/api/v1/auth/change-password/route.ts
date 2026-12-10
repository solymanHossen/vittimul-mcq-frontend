import type { NextRequest } from "next/server"
import { changePasswordApiSchema } from "@/lib/validators"
import { authenticateRequest, issueTokenPair } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { hashPassword, verifyPassword } from "@/lib/server/crypto"
import { setAuthCookies } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    await recordAuditEvent({
      request,
      action: "AUTH_UNAUTHORIZED_ACCESS",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/change-password" },
    })
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return body.reason === "PAYLOAD_TOO_LARGE"
      ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
      : apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = changePasswordApiSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { currentPassword, newPassword } = parsed.data
  const validCurrent = await verifyPassword(
    currentPassword,
    auth.user.passwordHash
  )
  if (!validCurrent) {
    await recordAuditEvent({
      request,
      action: "AUTH_PASSWORD_CHANGE_FAILED",
      severity: "WARN",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { reason: "INVALID_CURRENT_PASSWORD" },
    })
    return apiError(
      "Current password is incorrect.",
      400,
      "INVALID_CURRENT_PASSWORD"
    )
  }

  const newHash = await hashPassword(newPassword)
  await db.users.update(auth.user.id, { passwordHash: newHash })
  // Revoke all old tokens across all devices immediately
  await db.users.incrementTokenVersion(auth.user.id)
  await db.refreshTokens.revokeAllForUser(auth.user.id)

  // Issue fresh token pair for the current session
  const freshUser = (await db.users.findById(auth.user.id))!
  const tokens = await issueTokenPair(freshUser)

  await recordAuditEvent({
    request,
    action: "AUTH_PASSWORD_CHANGED",
    severity: "INFO",
    actorUserId: freshUser.id,
    actorEmail: freshUser.email,
  })

  const response = apiSuccess(
    { changed: true, accessToken: tokens.accessToken },
    "Password changed successfully. All other sessions have been signed out."
  )
  setAuthCookies(response, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  })
  return response
}
