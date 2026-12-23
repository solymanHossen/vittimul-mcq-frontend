import type { NextRequest } from "next/server"
import { resendVerificationSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { generateOtp, hmacOtpHash, sha256 } from "@/lib/server/crypto"
import { shouldExposeDevAuthHints } from "@/lib/server/auth-service"
import { sendVerificationOtpEmail } from "@/lib/server/email-service"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const OTP_TTL_MS = 10 * 60 * 1000 // 10 minutes

async function handleResendVerification(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`resend-otp:${ip}`, {
    limit: 5,
    windowMs: 5 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/resend-verification" },
    })
    return apiError(
      "Please wait before requesting another verification code.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(limit.retryAfterSeconds) }
    )
  }

  const parsed = await parseValidatedBody(request, resendVerificationSchema)
  if (!parsed.ok) return parsed.response

  const { email } = parsed.data
  const normalizedEmail = email.trim().toLowerCase()
  const emailLimit = await checkRateLimit(
    `resend-otp:email:${sha256(normalizedEmail)}`,
    {
      limit: 3,
      windowMs: 10 * 60 * 1000,
    }
  )
  if (!emailLimit.allowed) {
    return apiError(
      "Too many verification emails requested for this address. Please wait before retrying.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(emailLimit.retryAfterSeconds) }
    )
  }
  const user = await db.users.findByEmail(normalizedEmail)

  let devVerificationOtp: string | undefined
  if (user && !user.emailVerified) {
    const otp = generateOtp()
    await db.verificationOtps.create({
      email: user.email,
      otpHash: hmacOtpHash(otp, user.email.toLowerCase()),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    })
    const emailResult = await sendVerificationOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      expiresInSeconds: OTP_TTL_MS / 1000,
    })
    if (!emailResult.delivered) {
      await recordAuditEvent({
        request,
        action: "AUTH_EMAIL_DELIVERY_FAILED",
        severity: "WARN",
        actorUserId: user.id,
        actorEmail: user.email,
        metadata: {
          endpoint: "/api/v1/auth/resend-verification",
          provider: emailResult.provider,
          error: emailResult.error ?? "unknown",
        },
      })
    }
    await recordAuditEvent({
      request,
      action: "AUTH_OTP_RESENT",
      severity: "INFO",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: {
        emailDelivered: emailResult.delivered,
        emailProvider: emailResult.provider,
      },
    })
    if (shouldExposeDevAuthHints()) {
      devVerificationOtp = otp
    }
  }

  return apiSuccess(
    {
      sent: true,
      ...(devVerificationOtp ? { devVerificationOtp } : {}),
    },
    "If an unverified account exists for that email, a new 6-digit OTP has been sent."
  )
}

export const POST = withApiGuard(handleResendVerification)
