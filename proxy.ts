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
import { getAppCsp, getBaseSecurityHeaders } from "@/lib/security-headers.mjs"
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

function applySecurityHeaders(
  response: NextResponse,
  isApi = false
): NextResponse {
  const isProd = process.env.NODE_ENV === "production"
  for (const { key, value } of getBaseSecurityHeaders(isProd)) {
    response.headers.set(key, value)
  }
  if (isApi) {
    if (!response.headers.has("Content-Security-Policy")) {
      response.headers.set(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'"
      )
    }
  } else if (!response.headers.has("Content-Security-Policy")) {
    response.headers.set("Content-Security-Policy", getAppCsp(isProd))
  }
  return response
}

async function handleApiProxyRateLimit(
  request: NextRequest,
  pathname: string
): Promise<NextResponse> {
  // Fast-path lightweight uptime probes without consuming rate limit
  if (pathname === "/api/health" || pathname === "/api/v1/health") {
    return applySecurityHeaders(NextResponse.next(), true)
  }

  const ip = getClientIp(request)
  let scope = "proxy-api"
  let policy: { limit: number; windowMs: number } = PROXY_RATE_TIERS.apiGeneral

  if (pathname === "/api/v1/auth/clear-session") {
    scope = "proxy-clear-session"
    policy = { limit: 30, windowMs: 60 * 1000 }
  } else if (
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/v1/auth/forgot-password" ||
    pathname === "/api/v1/auth/reset-password" ||
    pathname === "/api/v1/auth/resend-verification"
  ) {
    scope = "proxy-auth-strict"
    policy = PROXY_RATE_TIERS.strictAuth
  } else if (
    pathname === "/api/v1/auth/otp/request" ||
    pathname === "/api/v1/auth/me/phone/request"
  ) {
    scope = "proxy-otp-request"
    policy = { limit: 10, windowMs: 15 * 60 * 1000 }
  } else if (
    pathname === "/api/v1/auth/login" ||
    pathname === "/api/v1/auth/register" ||
    pathname === "/api/v1/auth/verify-email" ||
    pathname === "/api/v1/auth/otp/verify" ||
    pathname === "/api/v1/auth/me/phone/verify"
  ) {
    scope = "proxy-auth-cred"
    policy = PROXY_RATE_TIERS.loginRegister
  } else if (
    pathname.startsWith("/api/exams") ||
    pathname.startsWith("/api/v1/exams") ||
    pathname.startsWith("/api/v1/attempts") ||
    pathname.startsWith("/api/v1/archive")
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
        {
          status: 429,
          headers: {
            ...headers,
            "Cache-Control": "private, no-store",
          },
        }
      ),
      true
    )
  }

  const response = NextResponse.next()
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value)
  }
  return applySecurityHeaders(response, true)
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/api/")) {
    return handleApiProxyRateLimit(request, pathname)
  }

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value
  const payload = accessToken ? await verifyAccessToken(accessToken) : null

  // 1. Authenticated users visiting guest auth routes (/login, /register, etc.) go to their role workspace,
  // unless arriving from a revoked-session reset (?session_expired=1) to avoid redirect loops.
  if (
    isAuthRoute(pathname) &&
    payload &&
    request.nextUrl.searchParams.get("session_expired") !== "1"
  ) {
    const res = NextResponse.redirect(
      new URL(getDefaultWorkspaceRoute(payload.role), request.url)
    )
    res.headers.set("Cache-Control", "private, no-store")
    return applySecurityHeaders(res)
  }

  // 2. Admin routes require an authenticated user with ADMIN or SUPER_ADMIN role
  if (isAdminRoute(pathname)) {
    if (!payload) {
      const signInUrl = new URL(authConfig.pages.signIn, request.url)
      signInUrl.searchParams.set(
        "callbackUrl",
        `${pathname}${request.nextUrl.search}`
      )
      const res = NextResponse.redirect(signInUrl)
      res.headers.set("Cache-Control", "private, no-store")
      return applySecurityHeaders(res)
    }

    if (!isStaffRole(payload.role)) {
      const res = NextResponse.redirect(new URL("/dashboard", request.url))
      res.headers.set("Cache-Control", "private, no-store")
      return applySecurityHeaders(res)
    }
  }

  // 3. Protected user routes (/dashboard, /exams, /profile, etc.) require active session
  if (isProtectedRoute(pathname) && !payload) {
    const signInUrl = new URL(authConfig.pages.signIn, request.url)
    signInUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${request.nextUrl.search}`
    )
    const res = NextResponse.redirect(signInUrl)
    res.headers.set("Cache-Control", "private, no-store")
    return applySecurityHeaders(res)
  }

  return applySecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js)).*)",
  ],
}
