import type { NextRequest } from "next/server"
import { updateProfileSchema } from "@/lib/validators"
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

  const updated = await db.users.update(auth.user.id, {
    name: body.data.name,
  })

  if (!updated) {
    return apiError("User not found.", 404, "USER_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "AUTH_PROFILE_UPDATED",
    severity: "INFO",
    actorUserId: updated.id,
    actorEmail: updated.email,
    metadata: { fields: ["name"] },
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
