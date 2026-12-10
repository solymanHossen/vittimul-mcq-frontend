import type { NextRequest } from "next/server"
import { changePasswordApiSchema } from "@/lib/validators"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { hashPassword, verifyPassword } from "@/lib/server/crypto"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = changePasswordApiSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { currentPassword, newPassword } = parsed.data
  const validCurrent = await verifyPassword(
    currentPassword,
    auth.user.passwordHash
  )
  if (!validCurrent) {
    return apiError(
      "Current password is incorrect.",
      400,
      "INVALID_CURRENT_PASSWORD"
    )
  }

  const newHash = await hashPassword(newPassword)
  await db.users.update(auth.user.id, { passwordHash: newHash })
  await db.refreshTokens.revokeAllForUser(auth.user.id)

  return apiSuccess(
    { changed: true },
    "Password changed successfully."
  )
}
