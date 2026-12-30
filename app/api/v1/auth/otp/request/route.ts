import type { NextRequest } from "next/server"
import { mobileOtpRequestSchema } from "@/lib/validators"
import { maskPhoneNumber } from "@/lib/phone"
import { db } from "@/lib/server/db"
import {
  generateOtp,
  generateSalt,
  hmacOtpHash,
  sha256,
} from "@/lib/server/crypto"
import { sendOtpSms } from "@/lib/server/sms-service"
import { shouldExposeDevAuthHints } from "@/lib/server/auth-service"
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMIT_POLICIES,
  rateLimitHeaders,
} from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000 // 60 seconds
const MAX_OTP_ATTEMPTS = 5

async function handleOtpRequest(request: NextRequest) {
  const ip = getClientIp(request)
  const ipLimit = await checkRateLimit(`mobile-otp-request:ip:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  })
  if (!ipLimit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/otp/request", scope: "ip" },
    })
    return apiError(
      "Too many OTP requests. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(ipLimit)
    )
  }

  const parsed = await parseValidatedBody(request, mobileOtpRequestSchema)
  if (!parsed.ok) return parsed.response

  const { phone } = parsed.data
  const purpose = parsed.data.purpose ?? "AUTH"
  if (purpose !== "AUTH" && purpose !== "REGISTER") {
    return apiError(
      "This OTP purpose requires an authenticated session.",
      403,
      "PURPOSE_REQUIRES_AUTH"
    )
  }
  const maskedPhone = maskPhoneNumber(phone)

  // Layered per-phone sliding-window rate limit (protects against distributed IP rotation)
  const phoneLimit = await checkRateLimit(
    `mobile-otp-request:phone:${sha256(phone)}`,
    RATE_LIMIT_POLICIES.otpPerPhone
  )
  if (!phoneLimit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: {
        endpoint: "/api/v1/auth/otp/request",
        scope: "phone",
        maskedPhone,
      },
    })
    return apiError(
      "Too many verification codes requested for this number. Please try again shortly.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(phoneLimit)
    )
  }

  // Enforce resend cooldown across both AUTH and REGISTER purposes so purpose rotation cannot bypass cooldown
  const [authChallenge, registerChallenge] = await Promise.all([
    db.phoneOtpChallenges.findLatestActive(phone, "AUTH"),
    db.phoneOtpChallenges.findLatestActive(phone, "REGISTER"),
  ])
  const now = Date.now()
  const activeChallenge = [authChallenge, registerChallenge]
    .filter(
      (c): c is NonNullable<typeof c> =>
        Boolean(c) &&
        new Date(c!.expiresAt).getTime() > now &&
        new Date(c!.resendAvailableAt).getTime() > now
    )
    .sort(
      (a, b) =>
        new Date(b.resendAvailableAt).getTime() -
        new Date(a.resendAvailableAt).getTime()
    )[0]

  if (activeChallenge) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(
        (new Date(activeChallenge.resendAvailableAt).getTime() - now) / 1000
      )
    )
    return apiError(
      `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
      429,
      "OTP_COOLDOWN",
      undefined,
      { "Retry-After": String(retryAfterSeconds) }
    )
  }

  // Look up existing user WITHOUT creating one yet (prevents unauthenticated user-table flooding / bcrypt DoS)
  const existingUser = await db.users.findByPhone(phone)

  // User-enumeration protection: do not reveal disabled/locked account status externally
  const isBlockedAccount =
    Boolean(existingUser && !existingUser.isActive) ||
    Boolean(
      existingUser?.lockedUntil &&
        new Date(existingUser.lockedUntil).getTime() > now
    )

  if (isBlockedAccount && existingUser) {
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_REQUESTED",
      severity: "WARN",
      actorUserId: existingUser.id,
      actorEmail: existingUser.email,
      metadata: {
        maskedPhone,
        purpose,
        suppressed: true,
        reason: !existingUser.isActive ? "ACCOUNT_DISABLED" : "ACCOUNT_LOCKED",
      },
    })

    return apiSuccess(
      {
        phone,
        maskedPhone,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        resendAfterSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      },
      "If this mobile number is eligible, a 6-digit verification code has been sent."
    )
  }

  const otp = generateOtp()
  const otpSalt = generateSalt(16)
  const otpHash = hmacOtpHash(otp, otpSalt)

  await db.phoneOtpChallenges.create({
    phone,
    purpose,
    otpHash,
    otpSalt,
    maxAttempts: MAX_OTP_ATTEMPTS,
    ipHash: sha256(ip),
    resendAvailableAt: new Date(now + RESEND_COOLDOWN_MS),
    expiresAt: new Date(now + OTP_TTL_MS),
    userId: existingUser?.id ?? null,
  })

  const dispatch = await sendOtpSms({
    phone,
    code: otp,
    purpose,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
  })

  if (!dispatch.delivered) {
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_REQUESTED",
      severity: "CRITICAL",
      actorUserId: existingUser?.id ?? null,
      actorEmail: existingUser?.email ?? null,
      metadata: {
        maskedPhone,
        purpose,
        provider: dispatch.provider,
        error: dispatch.error,
      },
    })
    return apiError(
      "Unable to deliver SMS verification code right now. Please try again shortly.",
      503,
      "SMS_DELIVERY_FAILED"
    )
  }

  await recordAuditEvent({
    request,
    action: "AUTH_MOBILE_OTP_REQUESTED",
    severity: "INFO",
    actorUserId: existingUser?.id ?? null,
    actorEmail: existingUser?.email ?? null,
    metadata: {
      maskedPhone,
      purpose,
      provider: dispatch.provider,
    },
  })

  return apiSuccess(
    {
      phone,
      maskedPhone,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendAfterSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      ...(shouldExposeDevAuthHints() ? { devOtp: otp } : {}),
    },
    "If this mobile number is eligible, a 6-digit verification code has been sent."
  )
}

export const POST = withApiGuard(handleOtpRequest)
