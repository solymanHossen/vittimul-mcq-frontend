import { cache } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { isStaffRole } from "@/auth.config"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { verifyAccessToken } from "@/lib/server/jwt"
import { db, toSafeUser } from "@/lib/server/db"
import type { AuthSession } from "@/types/auth"

/**
 * Server Component / Server-side session helper.
 * Deduplicated per request via React `cache()` so nested layouts and pages
 * share a single token verification and database user lookup.
 */
export const auth = cache(async (): Promise<AuthSession | null> => {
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
})

/**
 * Reusable server layout/page session guard that redirects revoked sessions
 * through `/api/v1/auth/clear-session` to avoid redirect loops.
 */
export async function requireServerSession(options?: {
  requireStaff?: boolean
}): Promise<AuthSession> {
  const session = await auth()
  if (!session?.user) {
    const cookieStore = await cookies()
    if (cookieStore.get(ACCESS_TOKEN_COOKIE)?.value) {
      redirect("/api/v1/auth/clear-session?next=/login")
    }
    redirect("/login")
  }

  if (options?.requireStaff && !isStaffRole(session.user.role)) {
    redirect("/dashboard")
  }

  return session
}
