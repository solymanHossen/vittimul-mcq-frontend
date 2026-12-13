import type { NextRequest } from "next/server"
import { db, toSafeUser } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { issueTokenPair } from "@/lib/server/auth-service"
import {
  clearAuthCookies,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
} from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleRefresh(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value
  if (!refreshToken) {
    return apiError("Refresh token is missing.", 401, "MISSING_REFRESH_TOKEN")
  }

  const payload = await verifyRefreshToken(refreshToken)
  if (!payload) {
    const res = apiError(
      "Invalid or expired refresh token.",
      401,
      "INVALID_REFRESH_TOKEN"
    )
    clearAuthCookies(res)
    return res
  }

  const stored = await db.refreshTokens.findByJti(payload.jti)
  if (!stored) {
    const res = apiError("Refresh session not found.", 401, "SESSION_NOT_FOUND")
    clearAuthCookies(res)
    return res
  }

  // Reuse detection: if an already-revoked token is replayed, revoke the entire token family
  if (stored.revokedAt) {
    await db.refreshTokens.revokeFamily(stored.familyId)
    await recordAuditEvent({
      request,
      action: "AUTH_REFRESH_REUSE_DETECTED",
      severity: "CRITICAL",
      actorUserId: stored.userId,
      metadata: { familyId: stored.familyId },
    })
    const res = apiError(
      "Refresh token reuse detected. Session revoked.",
      401,
      "TOKEN_REUSE_DETECTED"
    )
    clearAuthCookies(res)
    return res
  }

  if (new Date(stored.expiresAt).getTime() <= Date.now()) {
    await db.refreshTokens.revokeByJti(stored.jti)
    const res = apiError("Refresh token has expired.", 401, "TOKEN_EXPIRED")
    clearAuthCookies(res)
    return res
  }

  const user = await db.users.findById(stored.userId)
  if (!user || !user.isActive || payload.tv !== user.tokenVersion) {
    await db.refreshTokens.revokeFamily(stored.familyId)
    const res = apiError("Session is no longer valid.", 401, "SESSION_REVOKED")
    clearAuthCookies(res)
    return res
  }

  // Atomically claim the refresh token so concurrent browser tabs do not race or trigger false-positive family revocation
  const claimed = await db.refreshTokens.claimForRotation(stored.jti)
  if (!claimed) {
    return apiError(
      "A concurrent session refresh is already in progress. Please retry.",
      409,
      "CONCURRENT_REFRESH"
    )
  }
  const tokens = await issueTokenPair(user, stored.familyId)

  await recordAuditEvent({
    request,
    action: "AUTH_REFRESH_SUCCESS",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
  })

  const response = apiSuccess(
    {
      user: toSafeUser(user),
      accessToken: tokens.accessToken,
    },
    "Session refreshed successfully."
  )

  setAuthCookies(response, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  })

  return response
}

export const POST = withApiGuard(handleRefresh, {
  rateLimit: { scope: "auth-refresh", ...RATE_LIMIT_POLICIES.authSession },
})
