import type { NextRequest } from "next/server"
import { db } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { clearAuthCookies, REFRESH_TOKEN_COOKIE } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleLogout(request: NextRequest) {
  let actorUserId: string | null = null
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value
  if (refreshToken) {
    const payload = await verifyRefreshToken(refreshToken)
    if (payload?.jti) {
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
