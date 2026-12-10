import type { NextRequest } from "next/server"
import { updateProfileSchema } from "@/lib/validators"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db, toSafeUser } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  return apiSuccess(
    { user: toSafeUser(auth.user) },
    "Authenticated user retrieved."
  )
}

export async function PATCH(request: NextRequest) {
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

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return body.reason === "PAYLOAD_TOO_LARGE"
      ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
      : apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = updateProfileSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const updated = await db.users.update(auth.user.id, {
    name: parsed.data.name,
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
