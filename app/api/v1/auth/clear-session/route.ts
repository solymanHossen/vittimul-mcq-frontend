import { NextResponse, type NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { clearAuthCookies } from "@/lib/server/cookies"
import { sanitizeCallbackUrl } from "@/lib/security"

/**
 * Clears revoked/stale auth cookies ONLY when server session validation fails,
 * preventing cross-site GET forced logout while breaking stale-cookie redirect loops.
 */
export async function GET(request: NextRequest) {
  const requestedNext = request.nextUrl.searchParams.get("next")
  const targetPath = requestedNext
    ? sanitizeCallbackUrl(requestedNext, "/login")
    : "/login"

  const activeSession = await authenticateRequest(request)
  if (activeSession) {
    const safeDestination =
      targetPath === "/login" ? "/dashboard" : targetPath
    const res = NextResponse.redirect(new URL(safeDestination, request.url))
    res.headers.set("Cache-Control", "no-store")
    return res
  }

  const redirectUrl = new URL(targetPath, request.url)
  redirectUrl.searchParams.set("session_expired", "1")

  const response = NextResponse.redirect(redirectUrl)
  response.headers.set("Cache-Control", "no-store")
  clearAuthCookies(response)
  return response
}
