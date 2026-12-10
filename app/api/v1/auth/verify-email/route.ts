import type { NextRequest } from "next/server"
import { verifyEmailSchema } from "@/lib/validators"
import { db, toSafeUser } from "@/lib/server/db"
import { sha256 } from "@/lib/server/crypto"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const MAX_OTP_ATTEMPTS = 5

export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = verifyEmailSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const { email, otp } = parsed.data
  const user = await db.users.findByEmail(email)
  if (!user) {
    return apiError(
      "Invalid verification code or email.",
      400,
      "INVALID_VERIFICATION"
    )
  }

  if (user.emailVerified) {
    return apiSuccess(
      { user: toSafeUser(user), alreadyVerified: true },
      "Email is already verified."
    )
  }

  const record = await db.verificationOtps.findLatestActive(email)
  if (!record) {
    return apiError(
      "No active verification code found. Please request a new code.",
      400,
      "OTP_NOT_FOUND"
    )
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await db.verificationOtps.markUsed(record.id)
    return apiError(
      "Verification code has expired. Please request a new code.",
      400,
      "OTP_EXPIRED"
    )
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await db.verificationOtps.markUsed(record.id)
    return apiError(
      "Too many invalid attempts. Please request a new verification code.",
      429,
      "OTP_MAX_ATTEMPTS"
    )
  }

  if (sha256(otp) !== record.otpHash) {
    await db.verificationOtps.incrementAttempts(record.id)
    return apiError(
      "Invalid verification code. Please check and try again.",
      400,
      "INVALID_OTP"
    )
  }

  await db.verificationOtps.markUsed(record.id)
  const updated = await db.users.update(user.id, { emailVerified: true })

  return apiSuccess(
    { user: toSafeUser(updated ?? user), alreadyVerified: false },
    "Email verified successfully. You can now sign in."
  )
}
