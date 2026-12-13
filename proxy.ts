import { NextResponse, type NextRequest } from "next/server"
import {
  authConfig,
  getDefaultWorkspaceRoute,
  isAdminRoute,
  isAuthRoute,
  isProtectedRoute,
  isStaffRole,
} from "./auth.config"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { verifyAccessToken } from "@/lib/server/jwt"

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  )
  response.headers.set("X-DNS-Prefetch-Control", "off")
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin")
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none")
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    )
  }
  return response
}

export async function proxy(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value
  const payload = accessToken ? await verifyAccessToken(accessToken) : null

  const { pathname } = request.nextUrl

  // 1. Authenticated users visiting guest auth routes (/login, /register, etc.) go to their role workspace
  if (isAuthRoute(pathname) && payload) {
    return applySecurityHeaders(
      NextResponse.redirect(
        new URL(getDefaultWorkspaceRoute(payload.role), request.url)
      )
    )
  }

  // 2. Admin routes require an authenticated user with ADMIN or SUPER_ADMIN role
  if (isAdminRoute(pathname)) {
    if (!payload) {
      const signInUrl = new URL(authConfig.pages.signIn, request.url)
      signInUrl.searchParams.set(
        "callbackUrl",
        `${pathname}${request.nextUrl.search}`
      )
      return applySecurityHeaders(NextResponse.redirect(signInUrl))
    }

    if (!isStaffRole(payload.role)) {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      )
    }
  }

  // 3. Protected user routes (/dashboard, /exams, /profile, etc.) require active session
  if (isProtectedRoute(pathname) && !payload) {
    const signInUrl = new URL(authConfig.pages.signIn, request.url)
    signInUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${request.nextUrl.search}`
    )
    return applySecurityHeaders(NextResponse.redirect(signInUrl))
  }

  return applySecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: [
    "/((?!_next|api|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js)).*)",
  ],
}
