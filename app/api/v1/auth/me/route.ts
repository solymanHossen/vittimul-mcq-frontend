import type { NextRequest } from "next/server"
import { updateProfileSchema } from "@/lib/validators"
import { isSyntheticMobileEmail } from "@/lib/phone"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db, toSafeUser } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleGetMe(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  return apiSuccess(
    { user: toSafeUser(auth.user) },
    "Authenticated user retrieved."
  )
}

async function handlePatchMe(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    await recordAuditEvent({
      request,
      action: "AUTH_UNAUTHORIZED_ACCESS",
      severity: "WARN",
      metadata: { endpoint: "/api/v1/auth/me", method: "PATCH" },
    })
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, updateProfileSchema)
  if (!body.ok) {
    return body.response
  }

  const patch: Parameters<typeof db.users.update>[1] = {}
  const updatedFields: string[] = []

  if (body.data.name !== undefined) {
    patch.name = body.data.name
    patch.onboardingCompleted = true
    patch.profileCompletedAt = new Date().toISOString()
    updatedFields.push("name")
  }

  if (body.data.targetTrack !== undefined) {
    patch.targetTrack = body.data.targetTrack
    updatedFields.push("targetTrack")
  }

  if (body.data.categoryId !== undefined) {
    patch.categoryId = body.data.categoryId
    updatedFields.push("categoryId")
  }

  if (body.data.email !== undefined && body.data.email !== auth.user.email) {
    if (!isSyntheticMobileEmail(auth.user.email)) {
      return apiError(
        "Primary email address cannot be changed directly here.",
        400,
        "EMAIL_CHANGE_NOT_ALLOWED"
      )
    }
    const existing = await db.users.findByEmail(body.data.email)
    if (existing && existing.id !== auth.user.id) {
      return apiError(
        "This email address is already registered to another account.",
        409,
        "EMAIL_ALREADY_EXISTS"
      )
    }
    patch.email = body.data.email
    patch.emailVerified = false
    updatedFields.push("email")
  }

  if (updatedFields.length === 0) {
    return apiError("No profile changes provided.", 400, "NO_CHANGES")
  }

  const updated = await db.users.update(auth.user.id, patch)
  if (!updated) {
    return apiError("User not found.", 404, "USER_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "AUTH_PROFILE_UPDATED",
    severity: "INFO",
    actorUserId: updated.id,
    actorEmail: updated.email,
    metadata: { fields: updatedFields },
  })

  return apiSuccess(
    { user: toSafeUser(updated) },
    "Profile updated successfully."
  )
}

export const GET = withApiGuard(handleGetMe, {
  rateLimit: { scope: "auth-me", ...RATE_LIMIT_POLICIES.read },
})

export const PATCH = withApiGuard(handlePatchMe, {
  rateLimit: { scope: "auth-me-update", ...RATE_LIMIT_POLICIES.authStrict },
})
