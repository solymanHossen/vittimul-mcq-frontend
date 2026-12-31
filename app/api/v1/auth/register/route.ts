import type { NextRequest } from "next/server"
import { registerApiSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { generateOtp, hashPassword, hmacOtpHash } from "@/lib/server/crypto"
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

  const parsed = await parseValidatedBody(request, registerApiSchema)
  if (!parsed.ok) return parsed.response

  const { email, password, phone, referralCode } = parsed.data
  const name = parsed.data.name?.trim() ? parsed.data.name.trim() : null

  const existing = await db.users.findByEmail(email)
  if (existing) {
    return apiError(
      "An account with this email address already exists.",
      409,
      "EMAIL_ALREADY_EXISTS"
    )
  }

  if (phone) {
    const existingPhone = await db.users.findByPhone(phone)
    if (existingPhone) {
      return apiError(
        "An account with this mobile number already exists.",
        409,
        "PHONE_ALREADY_EXISTS"
      )
    }
  }

  const referredById = referralCode
    ? await db.users.findIdByReferralCode(referralCode).catch(() => null)
    : null

  const passwordHash = await hashPassword(password)
  let user
  try {
    user = await db.users.create({
      email,
      phone: phone ?? null,
      name,
      passwordHash,
      hasPassword: true,
      onboardingCompleted: true,
      role: "STUDENT",
      isActive: true,
      emailVerified: false,
      referredById,
    })
  } catch (err) {
    const prismaErr = err as { code?: string }
    if (prismaErr?.code === "P2002") {
      return apiError(
        "An account with this email or mobile number already exists.",
        409,
        "EMAIL_ALREADY_EXISTS"
      )
    }
    throw err
  }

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
        endpoint: "/api/v1/auth/register",
        provider: emailResult.provider,
        error: emailResult.error ?? "unknown",
      },
    })
  }

  await recordAuditEvent({
    request,
    action: "AUTH_REGISTER",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: {
      role: user.role,
      emailDelivered: emailResult.delivered,
      emailProvider: emailResult.provider,
    },
  })

  const includeDevPreview = shouldExposeDevAuthHints()

  return apiSuccess(
    {
      user: toSafeUser(user),
      requiresEmailVerification: true,
      emailSent: emailResult.delivered,
      ...(includeDevPreview ? { devVerificationOtp: otp } : {}),
    },
    emailResult.delivered
      ? "Account created successfully. Please verify your email with the 6-digit OTP."
      : "Account created, but we could not send the verification email right now. Please try resending in a moment.",
    201
  )
}

export const POST = withApiGuard(handleRegister)
