import type { NextRequest } from "next/server"
import { logoutRequestSchema } from "@/lib/validators"
import { db } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { extractRefreshToken } from "@/lib/server/auth-service"
import { clearAuthCookies } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleLogout(request: NextRequest) {
  let actorUserId: string | null = null
  let bodyToken: string | undefined

  const rawBody = await request.text()
  if (rawBody.trim().length > 0) {
    try {
      const parsed = logoutRequestSchema.safeParse(JSON.parse(rawBody))
      if (parsed.success) bodyToken = parsed.data.refreshToken
    } catch {
      // Ignore malformed optional body on logout
    }
  }

  const refreshToken = extractRefreshToken(request, bodyToken)
  if (refreshToken) {
    const payload = await verifyRefreshToken(refreshToken)
    if (payload?.familyId) {
      actorUserId = payload.sub
      await db.refreshTokens.revokeFamily(payload.familyId)
    } else if (payload?.jti) {
      actorUserId = payload.sub
      await db.refreshTokens.revokeByJti(payload.jti)
    }
  }

  await recordAuditEvent({
    request,
    action: "AUTH_LOGOUT",
    severity: "INFO",
    actorUserId,
  })

  const response = apiSuccess({ loggedOut: true }, "Signed out successfully.")
  clearAuthCookies(response)
  return response
}

export const POST = withApiGuard(handleLogout, {
  rateLimit: { scope: "auth-logout", ...RATE_LIMIT_POLICIES.authSession },
})
