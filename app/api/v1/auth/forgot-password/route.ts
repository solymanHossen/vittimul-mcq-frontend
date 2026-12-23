import type { NextRequest } from "next/server"
import { forgotPasswordSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { generateSecureToken, sha256 } from "@/lib/server/crypto"
import { shouldExposeDevAuthHints } from "@/lib/server/auth-service"
import { sendPasswordResetEmail } from "@/lib/server/email-service"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000 // 30 minutes

async function handleForgotPassword(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`forgot-password:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/forgot-password" },
    })
    return apiError(
      "Too many password reset requests. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(limit.retryAfterSeconds) }
    )
  }

  const parsed = await parseValidatedBody(request, forgotPasswordSchema)
  if (!parsed.ok) return parsed.response

  const { email } = parsed.data
  const emailLimit = await checkRateLimit(
    `forgot-password:email:${email.toLowerCase()}`,
    { limit: 5, windowMs: 15 * 60 * 1000 }
  )
  if (!emailLimit.allowed) {
    return apiError(
      "Too many password reset requests for this email. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(emailLimit.retryAfterSeconds) }
    )
  }
  const user = await db.users.findByEmail(email)

  let devResetToken: string | undefined
  if (user && user.isActive) {
    const rawToken = generateSecureToken(32)
    await db.passwordResetTokens.create({
      userId: user.id,
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    })

    const appBaseUrl = (
      process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3006"
    ).replace(/\/$/, "")
    const resetUrl = `${appBaseUrl}/reset-password/${rawToken}`
    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInSeconds: RESET_TOKEN_TTL_MS / 1000,
    })
    if (!emailResult.delivered) {
      await recordAuditEvent({
        request,
        action: "AUTH_EMAIL_DELIVERY_FAILED",
        severity: "WARN",
        actorUserId: user.id,
        actorEmail: user.email,
        metadata: {
          endpoint: "/api/v1/auth/forgot-password",
          provider: emailResult.provider,
          error: emailResult.error ?? "unknown",
        },
      })
    }

    await recordAuditEvent({
      request,
      action: "AUTH_PASSWORD_RESET_REQUESTED",
      severity: "INFO",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: {
        emailDelivered: emailResult.delivered,
        emailProvider: emailResult.provider,
      },
    })

    if (shouldExposeDevAuthHints()) {
      devResetToken = rawToken
    }
  }

  return apiSuccess(
    {
      sent: true,
      ...(devResetToken
        ? {
            devResetToken,
            devResetUrl: `/reset-password/${devResetToken}`,
          }
        : {}),
    },
    "If an account with that email exists, a password reset link has been sent."
  )
}

export const POST = withApiGuard(handleForgotPassword)
