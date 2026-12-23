import type { NextRequest } from "next/server"
import { mobileOnboardingSchema } from "@/lib/validators"
import { isSyntheticMobileEmail } from "@/lib/phone"
import {
  authenticateRequest,
  detectClientType,
  issueTokenPair,
} from "@/lib/server/auth-service"
import { setAuthCookies } from "@/lib/server/cookies"
import { db, toSafeUser } from "@/lib/server/db"
import { hashPassword } from "@/lib/server/crypto"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleOnboarding(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, mobileOnboardingSchema)
  if (!parsed.ok) return parsed.response

  const { name, targetTrack, categoryId, email, password } = parsed.data
  const cleanEmail = email?.trim().toLowerCase() || undefined
  const cleanPassword = password?.trim() || undefined

  if (cleanPassword && auth.user.hasPassword) {
    return apiError(
      "A password is already set on this account. Use Change Password in Settings & Security.",
      403,
      "PASSWORD_ALREADY_SET"
    )
  }

  if (cleanEmail && cleanEmail !== auth.user.email) {
    if (!isSyntheticMobileEmail(auth.user.email)) {
      return apiError(
        "Your account already has a primary email address.",
        400,
        "EMAIL_ALREADY_SET"
      )
    }
    const taken = await db.users.findByEmail(cleanEmail)
    if (taken && taken.id !== auth.user.id) {
      return apiError(
        "This email address is already linked to another account.",
        409,
        "EMAIL_ALREADY_EXISTS"
      )
    }
  }

  const patch: Parameters<typeof db.users.update>[1] = {
    name: name.trim(),
    onboardingCompleted: true,
    profileCompletedAt: new Date().toISOString(),
    ...(targetTrack ? { targetTrack } : {}),
    ...(categoryId !== undefined ? { categoryId } : {}),
    ...(cleanEmail && cleanEmail !== auth.user.email
      ? { email: cleanEmail, emailVerified: false }
      : {}),
  }

  const settingInitialPassword = Boolean(cleanPassword && !auth.user.hasPassword)
  if (settingInitialPassword && cleanPassword) {
    patch.passwordHash = await hashPassword(cleanPassword)
    patch.hasPassword = true
  }

  const updated = await db.users.update(auth.user.id, patch)
  if (!updated) {
    return apiError("User not found.", 404, "USER_NOT_FOUND")
  }

  let rotatedTokens: {
    accessToken: string
    refreshToken: string
    hasBearerHeader: boolean
    clientType: "WEB" | "MOBILE"
  } | null = null

  if (settingInitialPassword) {
    await db.users.incrementTokenVersion(updated.id)
    await db.refreshTokens.revokeAllForUser(updated.id)
    const freshUser = (await db.users.findById(updated.id)) ?? updated
    const authHeader = request.headers.get("authorization")
    const hasBearerHeader = Boolean(
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
    )
    const clientType =
      hasBearerHeader && detectClientType(request) === "MOBILE"
        ? "MOBILE"
        : "WEB"
    const pair = await issueTokenPair(freshUser, { request, clientType })
    rotatedTokens = {
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      hasBearerHeader,
      clientType,
    }
  }

  await recordAuditEvent({
    request,
    action: "AUTH_ONBOARDING_COMPLETED",
    severity: "INFO",
    actorUserId: updated.id,
    actorEmail: updated.email,
    metadata: {
      hasEmail: !isSyntheticMobileEmail(updated.email),
      hasPassword: updated.hasPassword,
      targetTrack: updated.targetTrack,
    },
  })

  const response = apiSuccess(
    {
      user: toSafeUser(updated),
      ...(rotatedTokens?.hasBearerHeader
        ? { accessToken: rotatedTokens.accessToken }
        : {}),
      ...(rotatedTokens?.clientType === "MOBILE"
        ? { refreshToken: rotatedTokens.refreshToken }
        : {}),
    },
    "Profile setup completed successfully."
  )
  if (rotatedTokens?.clientType === "WEB") {
    setAuthCookies(response, {
      accessToken: rotatedTokens.accessToken,
      refreshToken: rotatedTokens.refreshToken,
    })
  }
  return response
}

export const POST = withApiGuard(handleOnboarding, {
  rateLimit: { scope: "auth-onboarding", ...RATE_LIMIT_POLICIES.authStrict },
})
