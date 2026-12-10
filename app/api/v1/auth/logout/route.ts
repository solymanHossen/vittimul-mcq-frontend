import type { NextRequest } from "next/server"
import { db } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { clearAuthCookies, REFRESH_TOKEN_COOKIE } from "@/lib/server/cookies"
import { apiSuccess } from "@/lib/server/response"

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value
  if (refreshToken) {
    const payload = await verifyRefreshToken(refreshToken)
    if (payload?.jti) {
      await db.refreshTokens.revokeByJti(payload.jti)
    }
  }

  const response = apiSuccess({ loggedOut: true }, "Signed out successfully.")
  clearAuthCookies(response)
  return response
}
