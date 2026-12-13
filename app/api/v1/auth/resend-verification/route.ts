import type { NextRequest } from "next/server"
import { resendVerificationSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { generateOtp, sha256 } from "@/lib/server/crypto"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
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

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return body.reason === "PAYLOAD_TOO_LARGE"
      ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
      : apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = resendVerificationSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { email } = parsed.data
  const user = await db.users.findByEmail(email)

  let devVerificationOtp: string | undefined
  if (user && !user.emailVerified) {
    const otp = generateOtp()
    await db.verificationOtps.create({
      email: user.email,
      otpHash: sha256(otp),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    })
    await recordAuditEvent({
      request,
      action: "AUTH_OTP_RESENT",
      severity: "INFO",
      actorUserId: user.id,
      actorEmail: user.email,
    })
    const exposeDevHints =
      process.env.VITEST === "true" ||
      process.env.NODE_ENV === "test" ||
      (process.env.NODE_ENV === "development" &&
        process.env.ENABLE_DEV_AUTH_HINTS === "true")
    if (exposeDevHints) {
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
