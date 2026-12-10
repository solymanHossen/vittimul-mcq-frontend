import { cookies } from "next/headers"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { verifyAccessToken } from "@/lib/server/jwt"
import { db, toSafeUser } from "@/lib/server/db"
import type { AuthSession } from "@/types/auth"

/**
 * Server Component / Server-side session helper.
 * Reads the HttpOnly JWT cookie via Next.js 16 async `cookies()` API,
 * verifies its signature + tokenVersion, and returns the live user record.
 */
export async function auth(): Promise<AuthSession | null> {
  const cookieStore = await cookies()
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value
  if (!accessToken) return null

  const payload = await verifyAccessToken(accessToken)
  if (!payload) return null

  const user = await db.users.findById(payload.sub)
  if (!user || !user.isActive) return null
  if (payload.tv !== user.tokenVersion) return null

  return {
    user: toSafeUser(user),
    accessToken,
  }
}
