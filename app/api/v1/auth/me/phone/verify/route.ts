import type { NextRequest } from "next/server"
import { linkPhoneVerifySchema } from "@/lib/validators"
import { maskPhoneNumber } from "@/lib/phone"
import { authenticateRequest } from "@/lib/server/auth-service"
import { db, toSafeUser } from "@/lib/server/db"
import { verifyOtpHash } from "@/lib/server/crypto"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleLinkPhoneVerify(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, linkPhoneVerifySchema)
  if (!parsed.ok) return parsed.response

  const { phone, otp } = parsed.data
  const maskedPhone = maskPhoneNumber(phone)

  const challenge = await db.phoneOtpChallenges.findLatestActive(
    phone,
    "LINK_PHONE"
  )
  if (!challenge || challenge.userId !== auth.user.id) {
    return apiError(
      "No active verification code found for this mobile number.",
      400,
      "OTP_NOT_FOUND"
    )
  }

  if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
    await db.phoneOtpChallenges.markUsed(challenge.id)
    return apiError("Verification code has expired.", 400, "OTP_EXPIRED")
  }

  if (challenge.failedAttempts >= challenge.maxAttempts) {
    await db.phoneOtpChallenges.markUsed(challenge.id)
    return apiError(
      "Too many invalid attempts. Please request a new verification code.",
      429,
      "OTP_ATTEMPTS_EXCEEDED"
    )
  }

  if (!verifyOtpHash(otp, challenge.otpHash, challenge.otpSalt)) {
    const attempts = await db.phoneOtpChallenges.incrementAttempts(challenge.id)
    if (attempts >= challenge.maxAttempts) {
      await db.phoneOtpChallenges.markUsed(challenge.id)
    }
    return apiError("Invalid verification code.", 401, "INVALID_OTP")
  }

  const existingOwner = await db.users.findByPhone(phone)
  if (existingOwner && existingOwner.id !== auth.user.id) {
    return apiError(
      "This mobile number is already linked to another account.",
      409,
      "PHONE_ALREADY_EXISTS"
    )
  }

  const consumed = await db.phoneOtpChallenges.consumeAtomic(
    challenge.id,
    challenge.maxAttempts
  )
  if (!consumed) {
    return apiError(
      "Verification code has already been used or expired.",
      401,
      "INVALID_OTP"
    )
  }

  const updated = await db.users.update(auth.user.id, {
    phone,
    phoneVerifiedAt: new Date().toISOString(),
  })
  if (!updated) {
    return apiError(
      "Unable to link this mobile number right now.",
      409,
      "PHONE_LINK_CONFLICT"
    )
  }

  await recordAuditEvent({
    request,
    action: "AUTH_PHONE_LINKED",
    severity: "INFO",
    actorUserId: updated.id,
    actorEmail: updated.email,
    metadata: { maskedPhone },
  })

  return apiSuccess(
    { user: toSafeUser(updated) },
    "Mobile number verified and linked to your account."
  )
}

export const POST = withApiGuard(handleLinkPhoneVerify, {
  rateLimit: { scope: "auth-link-phone-ver", ...RATE_LIMIT_POLICIES.authStrict },
})
