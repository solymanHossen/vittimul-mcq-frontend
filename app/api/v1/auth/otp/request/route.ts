import { randomBytes } from "node:crypto"
import type { NextRequest } from "next/server"
import { mobileOtpRequestSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { generateOtp, hashPassword, sha256 } from "@/lib/server/crypto"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes

async function handleOtpRequest(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`mobile-otp-request:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/otp/request" },
    })
    return apiError(
      "Too many OTP requests. Please try again later.",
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

  const parsed = mobileOtpRequestSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { phone } = parsed.data
  let user = await db.users.findByPhone(phone)

  if (!user) {
    // Auto-provision a student account for first-time mobile OTP users
    const digits = phone.replace(/\D/g, "")
    const placeholderEmail = `mobile_${digits}@mobile.vittimul.local`
    const randomPass = await hashPassword(randomBytes(24).toString("hex"))
    user = await db.users.create({
      email: placeholderEmail,
      phone,
      name: `Aspirant ${digits.slice(-4)}`,
      passwordHash: randomPass,
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
    })
  }

  if (!user.isActive) {
    return apiError("Account is disabled. Please contact support.", 403, "ACCOUNT_DISABLED")
  }

  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000)
    )
    return apiError(
      "Account is temporarily locked. Please try again later.",
      423,
      "ACCOUNT_LOCKED",
      undefined,
      { "Retry-After": String(retryAfterSeconds) }
    )
  }

  const otp = generateOtp()
  await db.mobileLoginOtps.create({
    userId: user.id,
    otpHash: sha256(otp),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  })

  await recordAuditEvent({
    request,
    action: "AUTH_MOBILE_OTP_REQUESTED",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: { phone },
  })

  return apiSuccess(
    {
      phone,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      ...(process.env.VITEST === "true" ||
      process.env.NODE_ENV === "test" ||
      (process.env.NODE_ENV === "development" &&
        process.env.ENABLE_DEV_AUTH_HINTS === "true")
        ? { devOtp: otp }
        : {}),
    },
    "OTP sent to your mobile number."
  )
}

export const POST = withApiGuard(handleOtpRequest)
