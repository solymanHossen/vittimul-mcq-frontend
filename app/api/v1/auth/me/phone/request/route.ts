import type { NextRequest } from "next/server"
import { linkPhoneRequestSchema } from "@/lib/validators"
import { maskPhoneNumber } from "@/lib/phone"
import {
  authenticateRequest,
  shouldExposeDevAuthHints,
} from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import {
  generateOtp,
  generateSalt,
  hmacOtpHash,
  sha256,
} from "@/lib/server/crypto"
import { sendOtpSms } from "@/lib/server/sms-service"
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

const OTP_TTL_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000

async function handleLinkPhoneRequest(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, linkPhoneRequestSchema)
  if (!parsed.ok) return parsed.response

  const { phone } = parsed.data
  const maskedPhone = maskPhoneNumber(phone)

  const phoneLimit = await checkRateLimit(
    `link-phone:phone:${sha256(phone)}`,
    RATE_LIMIT_POLICIES.otpPerPhone
  )
  if (!phoneLimit.allowed) {
    return apiError(
      "Too many verification requests for this phone number. Please wait before trying again.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(phoneLimit)
    )
  }

  const existingOwner = await db.users.findByPhone(phone)
  if (existingOwner && existingOwner.id !== auth.user.id) {
    return apiError(
      "This mobile number is already linked to another account.",
      409,
      "PHONE_ALREADY_EXISTS"
    )
  }

  const active = await db.phoneOtpChallenges.findLatestActive(
    phone,
    "LINK_PHONE"
  )
  const now = Date.now()
  if (
    active &&
    new Date(active.expiresAt).getTime() > now &&
    new Date(active.resendAvailableAt).getTime() > now
  ) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(active.resendAvailableAt).getTime() - now) / 1000)
    )
    return apiError(
      `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
      429,
      "OTP_COOLDOWN",
      undefined,
      { "Retry-After": String(retryAfterSeconds) }
    )
  }

  const otp = generateOtp()
  const otpSalt = generateSalt(16)
  const otpHash = hmacOtpHash(otp, otpSalt)

  await db.phoneOtpChallenges.create({
    phone,
    purpose: "LINK_PHONE",
    otpHash,
    otpSalt,
    ipHash: sha256(getClientIp(request)),
    resendAvailableAt: new Date(now + RESEND_COOLDOWN_MS),
    expiresAt: new Date(now + OTP_TTL_MS),
    userId: auth.user.id,
  })

  const dispatch = await sendOtpSms({
    phone,
    code: otp,
    purpose: "LINK_PHONE",
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
  })
  if (!dispatch.delivered) {
    return apiError(
      "Unable to send verification SMS right now. Please try again later.",
      503,
      "SMS_DELIVERY_FAILED"
    )
  }

  await recordAuditEvent({
    request,
    action: "AUTH_PHONE_LINK_REQUESTED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { maskedPhone },
  })

  return apiSuccess(
    {
      phone,
      maskedPhone,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendAfterSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      ...(shouldExposeDevAuthHints() ? { devOtp: otp } : {}),
    },
    "Verification code sent to your mobile number."
  )
}

export const POST = withApiGuard(handleLinkPhoneRequest, {
  rateLimit: { scope: "auth-link-phone-req", ...RATE_LIMIT_POLICIES.authStrict },
})
