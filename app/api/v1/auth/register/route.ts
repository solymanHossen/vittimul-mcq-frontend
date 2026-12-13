import type { NextRequest } from "next/server"
import { registerApiSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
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

const OTP_TTL_MS = 10 * 60 * 1000 // 10 minutes

async function handleRegister(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`register:${ip}`, {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/register" },
    })
    return apiError(
      "Too many registration attempts. Please try again later.",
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

  const parsed = registerApiSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { email, password } = parsed.data
  const name = parsed.data.name?.trim() ? parsed.data.name.trim() : null

  const existing = await db.users.findByEmail(email)
  if (existing) {
    return apiError(
      "An account with this email address already exists.",
      409,
      "EMAIL_ALREADY_EXISTS"
    )
  }

  const passwordHash = await hashPassword(password)
  const user = await db.users.create({
    email,
    name,
    passwordHash,
    role: "STUDENT",
    isActive: true,
    emailVerified: false,
  })

  const otp = generateOtp()
  await db.verificationOtps.create({
    email: user.email,
    otpHash: sha256(otp),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  })

  await recordAuditEvent({
    request,
    action: "AUTH_REGISTER",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: { role: user.role },
  })

  const includeDevPreview =
    process.env.VITEST === "true" ||
    process.env.NODE_ENV === "test" ||
    (process.env.NODE_ENV === "development" &&
      process.env.ENABLE_DEV_AUTH_HINTS === "true")

  return apiSuccess(
    {
      user: toSafeUser(user),
      requiresEmailVerification: true,
      ...(includeDevPreview ? { devVerificationOtp: otp } : {}),
    },
    "Account created successfully. Please verify your email with the 6-digit OTP.",
    201
  )
}

export const POST = withApiGuard(handleRegister)
