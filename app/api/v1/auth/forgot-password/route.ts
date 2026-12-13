import type { NextRequest } from "next/server"
import { forgotPasswordSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { generateSecureToken, sha256 } from "@/lib/server/crypto"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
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

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return body.reason === "PAYLOAD_TOO_LARGE"
      ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
      : apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = forgotPasswordSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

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

    await recordAuditEvent({
      request,
      action: "AUTH_PASSWORD_RESET_REQUESTED",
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
