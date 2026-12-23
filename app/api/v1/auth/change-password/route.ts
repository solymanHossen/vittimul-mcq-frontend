import type { NextRequest } from "next/server"
import { changePasswordApiSchema } from "@/lib/validators"
import {
  authenticateRequest,
  detectClientType,
  issueTokenPair,
} from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { hashPassword, verifyPassword } from "@/lib/server/crypto"
import { setAuthCookies } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleChangePassword(request: NextRequest) {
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

  const body = await parseValidatedBody(request, changePasswordApiSchema)
  if (!body.ok) {
    return body.response
  }

  const { currentPassword, newPassword } = body.data

  // If the account already has a user-set password, verify currentPassword strictly.
  // Mobile-OTP accounts with `hasPassword === false` may set their first password directly.
  if (auth.user.hasPassword) {
    if (!currentPassword) {
      return apiError(
        "Current password is required.",
        400,
        "CURRENT_PASSWORD_REQUIRED"
      )
    }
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
  }

  const newHash = await hashPassword(newPassword)
  await db.users.update(auth.user.id, {
    passwordHash: newHash,
    hasPassword: true,
  })
  // Revoke all old tokens across all devices immediately
  await db.users.incrementTokenVersion(auth.user.id)
  await db.refreshTokens.revokeAllForUser(auth.user.id)

  // Issue fresh token pair for the current session.
  // Never downgrade cookie-authenticated web sessions to MOBILE JSON refresh-token delivery.
  const freshUser = (await db.users.findById(auth.user.id))!
  const authHeader = request.headers.get("authorization")
  const hasBearerHeader = Boolean(
    authHeader && authHeader.toLowerCase().startsWith("bearer ")
  )
  const clientType =
    hasBearerHeader && detectClientType(request) === "MOBILE" ? "MOBILE" : "WEB"
  const tokens = await issueTokenPair(freshUser, { request, clientType })

  await recordAuditEvent({
    request,
    action: "AUTH_PASSWORD_CHANGED",
    severity: "INFO",
    actorUserId: freshUser.id,
    actorEmail: freshUser.email,
    metadata: { initialSetup: !auth.user.hasPassword },
  })

  const response = apiSuccess(
    {
      changed: true,
      ...(hasBearerHeader ? { accessToken: tokens.accessToken } : {}),
      ...(clientType === "MOBILE"
        ? { refreshToken: tokens.refreshToken }
        : {}),
    },
    auth.user.hasPassword
      ? "Password changed successfully. All other sessions have been signed out."
      : "Password set successfully. You can now sign in with password too."
  )
  if (clientType === "WEB") {
    setAuthCookies(response, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    })
  }
  return response
}

export const POST = withApiGuard(handleChangePassword, {
  rateLimit: { scope: "change-password", ...RATE_LIMIT_POLICIES.authStrict },
})
