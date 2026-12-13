import type { NextRequest } from "next/server"
import { resetPasswordApiSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { hashPassword, sha256 } from "@/lib/server/crypto"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

async function handleResetPassword(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`reset-password:${ip}`, {
    limit: 15,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/reset-password" },
    })
    return apiError(
      "Too many password reset attempts. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(limit.retryAfterSeconds) }
    )
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return body.reason === "PAYLOAD_TOO_LARGE"
      ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
      : apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = resetPasswordApiSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { token, password } = parsed.data
  const record = await db.passwordResetTokens.findByHash(sha256(token))

  if (!record || record.usedAt) {
    await recordAuditEvent({
      request,
      action: "AUTH_PASSWORD_RESET_FAILED",
      severity: "WARN",
      metadata: { reason: "INVALID_RESET_TOKEN" },
    })
    return apiError(
      "Password reset token is invalid or has already been used.",
      400,
      "INVALID_RESET_TOKEN"
    )
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await db.passwordResetTokens.markUsed(record.id)
    await recordAuditEvent({
      request,
      action: "AUTH_PASSWORD_RESET_FAILED",
      severity: "WARN",
      actorUserId: record.userId,
      metadata: { reason: "RESET_TOKEN_EXPIRED" },
    })
    return apiError(
      "Password reset link has expired. Please request a new one.",
      400,
      "RESET_TOKEN_EXPIRED"
    )
  }

  const user = await db.users.findById(record.userId)
  if (!user) {
    return apiError("Account not found.", 404, "USER_NOT_FOUND")
  }

  const claimed = await db.passwordResetTokens.consumeAtomic(record.id)
  if (!claimed) {
    return apiError(
      "Password reset token is invalid or has already been used.",
      400,
      "INVALID_RESET_TOKEN"
    )
  }

  const passwordHash = await hashPassword(password)
  await db.users.update(user.id, {
    passwordHash,
    failedLoginAttempts: 0,
    lockedUntil: null,
  })
  // Instantly invalidate all active access JWTs and refresh tokens across all devices
  await db.users.incrementTokenVersion(user.id)
  await db.refreshTokens.revokeAllForUser(user.id)

  await recordAuditEvent({
    request,
    action: "AUTH_PASSWORD_RESET_SUCCESS",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
  })

  return apiSuccess(
    { reset: true },
    "Password has been reset successfully. Please sign in with your new password."
  )
}

export const POST = withApiGuard(handleResetPassword)
