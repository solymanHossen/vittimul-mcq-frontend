import type { NextRequest } from "next/server"
import { mobileOtpVerifySchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { safeEqualHex, sha256 } from "@/lib/server/crypto"
import { issueTokenPair } from "@/lib/server/auth-service"
import { setAuthCookies } from "@/lib/server/cookies"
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

async function handleOtpVerify(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`mobile-otp-verify:${ip}`, {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/otp/verify" },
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

  const parsed = mobileOtpVerifySchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { phone, otp } = parsed.data
  const user = await db.users.findByPhone(phone)
  if (!user) {
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_FAILED",
      severity: "WARN",
      metadata: { phone, reason: "USER_NOT_FOUND" },
    })
    return apiError("Invalid mobile number or OTP.", 401, "INVALID_OTP")
  }

  if (!user.isActive) {
    return apiError("Account is disabled. Please contact support.", 403, "ACCOUNT_DISABLED")
  }

  const record = await db.mobileLoginOtps.findLatestActive(user.id)
  if (!record) {
    return apiError(
      "No active OTP found. Please request a new OTP.",
      400,
      "OTP_NOT_FOUND"
    )
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await db.mobileLoginOtps.markUsed(record.id)
    return apiError(
      "OTP has expired. Please request a new one.",
      400,
      "OTP_EXPIRED"
    )
  }

  if (record.failedAttempts >= MAX_OTP_ATTEMPTS) {
    await db.mobileLoginOtps.markUsed(record.id)
    return apiError(
      "Too many invalid OTP attempts. Please request a new OTP.",
      429,
      "OTP_ATTEMPTS_EXCEEDED"
    )
  }

  const isMatch = safeEqualHex(sha256(otp), record.otpHash)
  if (!isMatch) {
    const attempts = await db.mobileLoginOtps.incrementAttempts(record.id)
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db.mobileLoginOtps.markUsed(record.id)
    }
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_FAILED",
      severity: "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { phone, attempts },
    })
    return apiError("Invalid OTP code. Please try again.", 401, "INVALID_OTP")
  }

  await db.mobileLoginOtps.markUsed(record.id)

  const tokens = await issueTokenPair(user)
  await recordAuditEvent({
    request,
    action: "AUTH_MOBILE_OTP_SUCCESS",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: { phone },
  })

  const response = apiSuccess(
    {
      user: toSafeUser(user),
      accessToken: tokens.accessToken,
    },
    "Signed in successfully."
  )
  setAuthCookies(response, tokens)
  return response
}

export const POST = withApiGuard(handleOtpVerify)
