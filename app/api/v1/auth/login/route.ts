import type { NextRequest } from "next/server"
import { loginSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { verifyPassword } from "@/lib/server/crypto"
import { issueTokenPair } from "@/lib/server/auth-service"
import { setAuthCookies } from "@/lib/server/cookies"
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = checkRateLimit(`login:${ip}`, {
    limit: 15,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    return apiError(
      "Too many login attempts. Please try again later.",
      429,
      "RATE_LIMITED",
      undefined,
      { "Retry-After": String(limit.retryAfterSeconds) }
    )
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = loginSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { email, password } = parsed.data
  const user = await db.users.findByEmail(email)

  if (!user) {
    return apiError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS"
    )
  }

  const isPasswordValid = await verifyPassword(password, user.passwordHash)
  if (!isPasswordValid) {
    return apiError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS"
    )
  }

  if (!user.isActive) {
    return apiError(
      "This account has been deactivated. Please contact support.",
      403,
      "ACCOUNT_INACTIVE"
    )
  }

  const tokens = await issueTokenPair(user)
  const response = apiSuccess(
    {
      user: toSafeUser(user),
      accessToken: tokens.accessToken,
    },
    "Signed in successfully."
  )

  setAuthCookies(response, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  })

  return response
}
