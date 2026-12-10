import type { NextRequest } from "next/server"
import { resetPasswordApiSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { hashPassword, sha256 } from "@/lib/server/crypto"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = resetPasswordApiSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { token, password } = parsed.data
  const record = await db.passwordResetTokens.findByHash(sha256(token))

  if (!record || record.usedAt) {
    return apiError(
      "Password reset token is invalid or has already been used.",
      400,
      "INVALID_RESET_TOKEN"
    )
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await db.passwordResetTokens.markUsed(record.id)
    return apiError(
      "Password reset link has expired. Please request a new one.",
      400,
      "RESET_TOKEN_EXPIRED"
    )
  }

  const user = await db.users.findById(record.userId)
  if (!user) {
    return apiError("Account not found.", 404, "USER_NOT_FOUND")
  }

  const passwordHash = await hashPassword(password)
  await db.users.update(user.id, { passwordHash })
  await db.passwordResetTokens.markUsed(record.id)
  // Revoke all existing refresh tokens for security after password reset
  await db.refreshTokens.revokeAllForUser(user.id)

  return apiSuccess(
    { reset: true },
    "Password has been reset successfully. Please sign in with your new password."
  )
}
