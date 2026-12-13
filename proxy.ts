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
import { verifyAccessToken } from "@/lib/server/jwt-verify"
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
} from "@/lib/server/rate-limit"

const PROXY_RATE_TIERS = {
  strictAuth: { limit: 5, windowMs: 10 * 60 * 1000 }, // 5 requests / 10 min (OTP/reset/generic /api/auth)
  loginRegister: { limit: 15, windowMs: 10 * 60 * 1000 }, // 15 requests / 10 min (login/register)
  exams: { limit: 60, windowMs: 60 * 1000 }, // 60 requests / 1 min (shared school/hostel Wi-Fi friendly)
  apiGeneral: { limit: 180, windowMs: 60 * 1000 }, // 180 requests / 1 min
} as const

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

async function handleApiProxyRateLimit(
  request: NextRequest,
  pathname: string
): Promise<NextResponse> {
  // Fast-path lightweight uptime probes without consuming rate limit or auth cycles
  if (pathname === "/api/health" || pathname === "/api/v1/health") {
    return applySecurityHeaders(NextResponse.next())
  }

  const ip = getClientIp(request)
  let scope = "proxy-api"
  let policy: { limit: number; windowMs: number } = PROXY_RATE_TIERS.apiGeneral

  if (
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/v1/auth/otp") ||
    pathname === "/api/v1/auth/forgot-password" ||
    pathname === "/api/v1/auth/reset-password" ||
    pathname === "/api/v1/auth/resend-verification"
  ) {
    scope = "proxy-auth-strict"
    policy = PROXY_RATE_TIERS.strictAuth
  } else if (
    pathname === "/api/v1/auth/login" ||
    pathname === "/api/v1/auth/register" ||
    pathname === "/api/v1/auth/verify-email"
  ) {
    scope = "proxy-auth-cred"
    policy = PROXY_RATE_TIERS.loginRegister
  } else if (
    pathname.startsWith("/api/exams") ||
    pathname.startsWith("/api/v1/exams") ||
    pathname.startsWith("/api/v1/attempts")
  ) {
    scope = "proxy-exams"
    policy = PROXY_RATE_TIERS.exams
  }

  const result = await checkRateLimit(`${scope}:${ip}`, policy)
  const headers = rateLimitHeaders(result)

  if (!result.allowed) {
    return applySecurityHeaders(
      NextResponse.json(
        {
          success: false,
          message: "Too many requests. Please slow down and try again shortly.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers }
      )
    )
  }

  const response = NextResponse.next()
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value)
  }
  return applySecurityHeaders(response)
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/api/")) {
    return handleApiProxyRateLimit(request, pathname)
  }

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value
  const payload = accessToken ? await verifyAccessToken(accessToken) : null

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
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js)).*)",
  ],
}
