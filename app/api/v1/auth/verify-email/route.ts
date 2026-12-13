import type { NextRequest } from "next/server"
import { verifyEmailSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { safeEqualHex, sha256 } from "@/lib/server/crypto"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const MAX_OTP_ATTEMPTS = 5

async function handleVerifyEmail(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`verify-email:${ip}`, {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/verify-email" },
    })
    return apiError(
      "Too many verification attempts. Please try again later.",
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

  const parsed = verifyEmailSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { email, otp } = parsed.data
  const emailLimit = await checkRateLimit(
    `verify-email:email:${email.toLowerCase()}`,
    { limit: 15, windowMs: 15 * 60 * 1000 }
  )
  if (!emailLimit.allowed) {
    return apiError(
      "Too many verification attempts for this email. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(emailLimit.retryAfterSeconds) }
    )
  }
  const user = await db.users.findByEmail(email)
  if (!user) {
    await recordAuditEvent({
      request,
      action: "AUTH_EMAIL_VERIFY_FAILED",
      severity: "WARN",
      actorEmail: email,
      metadata: { reason: "INVALID_VERIFICATION" },
    })
    return apiError(
      "Invalid verification code or email.",
      400,
      "INVALID_VERIFICATION"
    )
  }

  if (user.emailVerified) {
    return apiSuccess(
      { user: toSafeUser(user), alreadyVerified: true },
      "Email is already verified."
    )
  }

  const record = await db.verificationOtps.findLatestActive(email)
  if (!record) {
    return apiError(
      "No active verification code found. Please request a new code.",
      400,
      "OTP_NOT_FOUND"
    )
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await db.verificationOtps.markUsed(record.id)
    await recordAuditEvent({
      request,
      action: "AUTH_EMAIL_VERIFY_FAILED",
      severity: "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { reason: "OTP_EXPIRED" },
    })
    return apiError(
      "Verification code has expired. Please request a new code.",
      400,
      "OTP_EXPIRED"
    )
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await db.verificationOtps.markUsed(record.id)
    await recordAuditEvent({
      request,
      action: "AUTH_EMAIL_VERIFY_FAILED",
      severity: "CRITICAL",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { reason: "OTP_MAX_ATTEMPTS" },
    })
    return apiError(
      "Too many invalid attempts. Please request a new verification code.",
      429,
      "OTP_MAX_ATTEMPTS"
    )
  }

  if (!safeEqualHex(sha256(otp), record.otpHash)) {
    const attempts = await db.verificationOtps.incrementAttempts(record.id)
    await recordAuditEvent({
      request,
      action: "AUTH_EMAIL_VERIFY_FAILED",
      severity: "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { reason: "INVALID_OTP", attempts },
    })
    return apiError(
      "Invalid verification code. Please check and try again.",
      400,
      "INVALID_OTP"
    )
  }

  const claimed = await db.verificationOtps.consumeAtomic(
    record.id,
    MAX_OTP_ATTEMPTS
  )
  if (!claimed) {
    return apiError(
      "Verification code is no longer valid or exceeded attempt limit.",
      400,
      "INVALID_OTP"
    )
  }
  const updated = await db.users.update(user.id, { emailVerified: true })

  await recordAuditEvent({
    request,
    action: "AUTH_EMAIL_VERIFIED",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
  })

  return apiSuccess(
    { user: toSafeUser(updated ?? user), alreadyVerified: false },
    "Email verified successfully. You can now sign in."
  )
}

export const POST = withApiGuard(handleVerifyEmail)
