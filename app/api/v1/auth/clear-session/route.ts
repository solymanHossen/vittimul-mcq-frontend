import { NextResponse, type NextRequest } from "next/server"
import { clearAuthCookies } from "@/lib/server/cookies"
import { sanitizeCallbackUrl } from "@/lib/security"

/**
 * Clears revoked/stale auth cookies when server session validation fails,
 * preventing infinite redirect loops between proxy.ts and Server Components.
 */
export async function GET(request: NextRequest) {
  const requestedNext = request.nextUrl.searchParams.get("next")
  const targetPath = requestedNext
    ? sanitizeCallbackUrl(requestedNext, "/login")
    : "/login"
  const redirectUrl = new URL(targetPath, request.url)
  redirectUrl.searchParams.set("session_expired", "1")

  const response = NextResponse.redirect(redirectUrl)
  clearAuthCookies(response)
  return response
}
