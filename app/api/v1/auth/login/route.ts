import type { NextRequest } from "next/server"
import { loginSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/server/crypto"
import { detectClientType, issueTokenPair } from "@/lib/server/auth-service"
import { setAuthCookies } from "@/lib/server/cookies"
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
} from "@/lib/server/rate-limit"
import { withApiGuard } from "@/lib/server/api-guard"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const MAX_FAILED_LOGIN_ATTEMPTS = 5
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000 // 15 minutes

async function handleLogin(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = await checkRateLimit(`login:${ip}`, {
    limit: 15,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/login" },
    })
    return apiError(
      "Too many login attempts. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(limit)
    )
  }

  const parsed = await parseValidatedBody(request, loginSchema)
  if (!parsed.ok) return parsed.response

  const { email, password, deviceName } = parsed.data
  const clientType = detectClientType(request, parsed.data.clientType)

  const emailLimit = await checkRateLimit(`login:email:${email.toLowerCase()}`, {
    limit: 15,
    windowMs: 15 * 60 * 1000,
  })
  if (!emailLimit.allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_RATE_LIMITED",
      severity: "WARN",
      actorEmail: email,
      metadata: { endpoint: "/api/v1/auth/login", scope: "email" },
    })
    return apiError(
      "Too many login attempts for this account. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      rateLimitHeaders(emailLimit)
    )
  }
  const user = await db.users.findByEmail(email)

  if (!user) {
    // Constant-time mitigation against timing-based email enumeration
    await verifyPassword(password, DUMMY_PASSWORD_HASH)
    await recordAuditEvent({
      request,
      action: "AUTH_LOGIN_FAILED",
      severity: "WARN",
      actorEmail: email,
      metadata: { reason: "INVALID_CREDENTIALS" },
    })
    return apiError("Invalid email or password.", 401, "INVALID_CREDENTIALS")
  }

  // Check active brute-force account lockout
  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000)
    )
    await recordAuditEvent({
      request,
      action: "AUTH_LOGIN_LOCKED",
      severity: "CRITICAL",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { retryAfterSeconds },
    })
    return apiError(
      "Account is temporarily locked due to too many failed login attempts. Please try again later or reset your password.",
      423,
      "ACCOUNT_LOCKED",
      undefined,
      { "Retry-After": String(retryAfterSeconds) }
    )
  }

  const isPasswordValid = await verifyPassword(password, user.passwordHash)
  if (!isPasswordValid) {
    const { failedAttempts: nextAttempts, locked: shouldLock } =
      await db.users.recordFailedLogin(
        user.id,
        MAX_FAILED_LOGIN_ATTEMPTS,
        ACCOUNT_LOCKOUT_MS
      )

    await recordAuditEvent({
      request,
      action: shouldLock ? "AUTH_LOGIN_LOCKED" : "AUTH_LOGIN_FAILED",
      severity: shouldLock ? "CRITICAL" : "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { failedAttempts: nextAttempts, locked: shouldLock },
    })

    if (shouldLock) {
      return apiError(
        "Account is temporarily locked due to too many failed login attempts. Please try again later or reset your password.",
        423,
        "ACCOUNT_LOCKED",
        undefined,
        { "Retry-After": String(Math.ceil(ACCOUNT_LOCKOUT_MS / 1000)) }
      )
    }

    return apiError("Invalid email or password.", 401, "INVALID_CREDENTIALS")
  }

  if (!user.isActive) {
    await recordAuditEvent({
      request,
      action: "AUTH_LOGIN_FAILED",
      severity: "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { reason: "ACCOUNT_INACTIVE" },
    })
    return apiError(
      "This account has been deactivated. Please contact support.",
      403,
      "ACCOUNT_INACTIVE"
    )
  }

  if (!user.emailVerified) {
    await recordAuditEvent({
      request,
      action: "AUTH_LOGIN_FAILED",
      severity: "WARN",
      actorUserId: user.id,
      actorEmail: user.email,
      metadata: { reason: "EMAIL_NOT_VERIFIED" },
    })
    return apiError(
      "Please verify your email address with the 6-digit OTP before signing in.",
      403,
      "EMAIL_NOT_VERIFIED"
    )
  }

  // Reset failed attempt counter upon successful authentication
  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await db.users.update(user.id, {
      failedLoginAttempts: 0,
      lockedUntil: null,
    })
  }

  const tokens = await issueTokenPair(user, {
    request,
    clientType,
    deviceName,
  })
  await recordAuditEvent({
    request,
    action: "AUTH_LOGIN_SUCCESS",
    severity: "INFO",
    actorUserId: user.id,
    actorEmail: user.email,
    metadata: { role: user.role, clientType },
  })

  const includeJsonAccessToken =
    clientType === "MOBILE" || process.env.NODE_ENV !== "production"

  const response = apiSuccess(
    {
      user: toSafeUser(user),
      ...(includeJsonAccessToken ? { accessToken: tokens.accessToken } : {}),
      expiresIn: tokens.expiresIn,
      sessionId: tokens.sessionId,
      ...(clientType === "MOBILE"
        ? { refreshToken: tokens.refreshToken }
        : {}),
    },
    "Signed in successfully."
  )

  if (clientType === "WEB") {
    setAuthCookies(response, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    })
  }

  return response
}

export const POST = withApiGuard(handleLogin)
