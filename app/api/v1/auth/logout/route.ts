import type { NextRequest } from "next/server"
import { db } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { clearAuthCookies, REFRESH_TOKEN_COOKIE } from "@/lib/server/cookies"
import { recordAuditEvent } from "@/lib/server/audit"
import { apiSuccess } from "@/lib/server/response"

export async function POST(request: NextRequest) {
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
