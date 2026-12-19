import { randomBytes } from "node:crypto"
import type { NextRequest } from "next/server"
import { mobileOtpVerifySchema } from "@/lib/validators"
import { maskPhoneNumber } from "@/lib/phone"
import { db, toSafeUser } from "@/lib/server/db"
import { hashPassword, sha256, verifyOtpHash } from "@/lib/server/crypto"
import { detectClientType, issueTokenPair } from "@/lib/server/auth-service"
import { setAuthCookies } from "@/lib/server/cookies"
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

const MAX_OTP_ATTEMPTS = 5
const MAX_ACCOUNT_FAILED_ATTEMPTS = 5
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000

async function handleOtpVerify(request: NextRequest) {
  const ip = getClientIp(request)
  const ipLimit = await checkRateLimit(`mobile-otp-verify:ip:${ip}`, {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  })
  if (!ipLimit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/otp/verify", scope: "ip" },
    })
    return apiError(
      "Too many verification attempts. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(ipLimit)
    )
  }

  const parsed = await parseValidatedBody(request, mobileOtpVerifySchema)
  if (!parsed.ok) return parsed.response

  const { phone, otp, name, targetTrack, deviceName } = parsed.data
  const clientType = detectClientType(request, parsed.data.clientType)
  const maskedPhone = maskPhoneNumber(phone)

  // Layered per-phone verify limit
  const phoneLimit = await checkRateLimit(
    `mobile-otp-verify:phone:${sha256(phone)}`,
    RATE_LIMIT_POLICIES.otpVerifyPerPhone
  )
  if (!phoneLimit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: {
        endpoint: "/api/v1/auth/otp/verify",
        scope: "phone",
        maskedPhone,
      },
    })
    return apiError(
      "Too many verification attempts for this mobile number. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(phoneLimit)
    )
  }

  const existingUser = await db.users.findByPhone(phone)
  if (existingUser) {
    if (!existingUser.isActive) {
      await recordAuditEvent({
        request,
        action: "AUTH_MOBILE_OTP_FAILED",
        severity: "WARN",
        actorUserId: existingUser.id,
        actorEmail: existingUser.email,
        metadata: { maskedPhone, reason: "ACCOUNT_DISABLED" },
      })
      return apiError(
        "Invalid or expired verification code.",
        401,
        "INVALID_OTP"
      )
    }

    if (
      existingUser.lockedUntil &&
      new Date(existingUser.lockedUntil).getTime() > Date.now()
    ) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (new Date(existingUser.lockedUntil).getTime() - Date.now()) / 1000
        )
      )
      await recordAuditEvent({
        request,
        action: "AUTH_LOGIN_LOCKED",
        severity: "CRITICAL",
        actorUserId: existingUser.id,
        actorEmail: existingUser.email,
        metadata: { maskedPhone, retryAfterSeconds, method: "MOBILE_OTP" },
      })
      return apiError(
        "Account is temporarily locked due to repeated failed attempts. Please try again later.",
        423,
        "ACCOUNT_LOCKED",
        undefined,
        { "Retry-After": String(retryAfterSeconds) }
      )
    }
  }

  // Look up active phone-scoped OTP challenge (AUTH or REGISTER purpose)
  const challenge =
    (await db.phoneOtpChallenges.findLatestActive(phone, "AUTH")) ??
    (await db.phoneOtpChallenges.findLatestActive(phone, "REGISTER"))

  if (!challenge) {
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_FAILED",
      severity: "WARN",
      actorUserId: existingUser?.id ?? null,
      metadata: { maskedPhone, reason: "OTP_NOT_FOUND" },
    })
    return apiError(
      "Invalid or expired verification code. Please request a new code.",
      401,
      "INVALID_OTP"
    )
  }

  if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
    await db.phoneOtpChallenges.markUsed(challenge.id)
    return apiError(
      "Verification code has expired. Please request a new one.",
      400,
      "OTP_EXPIRED"
    )
  }

  const maxAttempts = challenge.maxAttempts || MAX_OTP_ATTEMPTS
  if (challenge.failedAttempts >= maxAttempts) {
    await db.phoneOtpChallenges.markUsed(challenge.id)
    return apiError(
      "Too many invalid code attempts. Please request a new verification code.",
      429,
      "OTP_ATTEMPTS_EXCEEDED"
    )
  }

  const isMatch = verifyOtpHash(otp, challenge.otpHash, challenge.otpSalt)
  if (!isMatch) {
    const attempts = await db.phoneOtpChallenges.incrementAttempts(challenge.id)
    if (attempts >= maxAttempts) {
      await db.phoneOtpChallenges.markUsed(challenge.id)
    }
    if (existingUser) {
      await db.users.recordFailedLogin(
        existingUser.id,
        MAX_ACCOUNT_FAILED_ATTEMPTS,
        ACCOUNT_LOCKOUT_MS
      )
    }
    await recordAuditEvent({
      request,
      action: "AUTH_MOBILE_OTP_FAILED",
      severity: "WARN",
      actorUserId: existingUser?.id ?? null,
      actorEmail: existingUser?.email ?? null,
      metadata: { maskedPhone, attempts },
    })
    return apiError("Invalid verification code. Please try again.", 401, "INVALID_OTP")
  }

  // Atomic single-use consumption — prevents concurrent OTP replay race
  const consumed = await db.phoneOtpChallenges.consumeAtomic(
    challenge.id,
    maxAttempts
  )
  if (!consumed) {
    return apiError(
      "Verification code has already been used or expired. Please request a new one.",
      401,
      "INVALID_OTP"
    )
  }

  // Provision verified user atomically on first successful OTP verification (race-safe)
  let user = existingUser
  let isNewUser = false
  if (!user) {
    const randomPass = await hashPassword(randomBytes(24).toString("hex"))
    const createdResult = await db.users.createOrFindByPhone({
      phone,
      passwordHash: randomPass,
      name: name?.trim() || null,
      targetTrack,
    })
    user = createdResult.user
    isNewUser = createdResult.created
  } else {
    const patch: Parameters<typeof db.users.update>[1] = {}
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      patch.failedLoginAttempts = 0
      patch.lockedUntil = null
    }
    if (!user.phoneVerifiedAt) {
      patch.phoneVerifiedAt = new Date().toISOString()
    }
    if (Object.keys(patch).length > 0) {
      user = (await db.users.update(user.id, patch)) ?? user
    }
  }

  if (!user.isActive) {
    return apiError(
      "Invalid or expired verification code.",
      401,
      "INVALID_OTP"
    )
  }

  const tokens = await issueTokenPair(user, {
    request,
    clientType,
    deviceName,
  })

  await recordAuditEvent({
    request,
    action: isNewUser ? "AUTH_MOBILE_SIGNUP" : "AUTH_MOBILE_OTP_SUCCESS",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: {
      maskedPhone,
      clientType,
      isNewUser,
    },
  })

  const requiresOnboarding = !user.onboardingCompleted
  const response = apiSuccess(
    {
      user: toSafeUser(user),
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      sessionId: tokens.sessionId,
      isNewUser,
      requiresOnboarding,
      ...(clientType === "MOBILE"
        ? { refreshToken: tokens.refreshToken }
        : {}),
    },
    isNewUser ? "Account created and signed in." : "Signed in successfully.",
    isNewUser ? 201 : 200
  )

  if (clientType === "WEB") {
    setAuthCookies(response, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    })
  }

  return response
}

export const POST = withApiGuard(handleOtpVerify)
