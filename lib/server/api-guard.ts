import "server-only"
import type { NextRequest, NextResponse } from "next/server"
import { apiError } from "@/lib/server/response"
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
  type RateLimitOptions,
} from "@/lib/server/rate-limit"

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

function extractHostname(value: string | null): string | null {
  if (!value) return null
  const first = value.split(",")[0]?.trim()
  if (!first) return null
  try {
    return new URL(first).hostname.toLowerCase()
  } catch {
    return first.split(":")[0]?.trim().toLowerCase() || null
  }
}

/**
 * Verifies same-origin for cookie-authenticated mutating requests without
 * breaking server-to-server or unit-test requests that omit browser origin headers.
 */
export function verifySameOriginRequest(request: Request): boolean {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return true
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase()
  if (secFetchSite === "cross-site") {
    return false
  }

  const originHeader = request.headers.get("origin")
  if (!originHeader) {
    return true
  }
  if (originHeader === "null") {
    return false
  }

  const originHost = extractHostname(originHeader)
  if (!originHost) return false

  const expectedHosts = new Set<string>()
  const trustProxy =
    process.env.NODE_ENV !== "production" ||
    process.env.TRUST_PROXY === "true"
  const forwardedHost = trustProxy
    ? extractHostname(request.headers.get("x-forwarded-host"))
    : null
  const directHost = extractHostname(request.headers.get("host"))
  if (forwardedHost) expectedHosts.add(forwardedHost)
  if (directHost) expectedHosts.add(directHost)

  if (process.env.NEXT_PUBLIC_APP_URL) {
    const appHost = extractHostname(process.env.NEXT_PUBLIC_APP_URL)
    if (appHost) expectedHosts.add(appHost)
  }

  try {
    const reqUrlHost = new URL(request.url).hostname.toLowerCase()
    if (reqUrlHost) expectedHosts.add(reqUrlHost)
  } catch {
    // ignore malformed URL in synthetic test requests
  }

  return expectedHosts.size === 0 || expectedHosts.has(originHost)
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const record = error as { code?: unknown; message?: unknown }
  const code = typeof record.code === "string" ? record.code : ""
  const message = typeof record.message === "string" ? record.message : ""
  return (
    code === "P1001" ||
    code === "P2039" ||
    code === "ECONNREFUSED" ||
    code === "ER_CANNOT_RETRIEVE_RSA_KEY" ||
    message.includes("pool failed to retrieve a connection") ||
    message.includes("ECONNREFUSED")
  )
}

export interface ApiGuardOptions {
  rateLimit?: RateLimitOptions & { scope: string }
  checkOrigin?: boolean
}

type RouteHandler<TContext = undefined, TResponse extends Response = Response> = (
  request: NextRequest,
  context: TContext
) => Promise<TResponse>

/**
 * Wraps an API route handler with:
 * - Same-origin CSRF verification on mutating requests
 * - Sliding-window rate limiting with standard X-RateLimit-* headers
 * - Safe JSON error boundary that never leaks stack traces or DB internals
 */
export function withApiGuard<TResponse extends Response = NextResponse>(
  handler: () => Promise<TResponse>,
  options?: ApiGuardOptions
): (request?: NextRequest) => Promise<NextResponse>
export function withApiGuard<TResponse extends Response = NextResponse>(
  handler: (request: NextRequest) => Promise<TResponse>,
  options?: ApiGuardOptions
): (request: NextRequest) => Promise<NextResponse>
export function withApiGuard<TContext, TResponse extends Response = NextResponse>(
  handler: (request: NextRequest, context: TContext) => Promise<TResponse>,
  options?: ApiGuardOptions
): (request: NextRequest, context: TContext) => Promise<NextResponse>
export function withApiGuard<TContext = undefined>(
  handler: RouteHandler<TContext>,
  options: ApiGuardOptions = {}
): (request?: NextRequest, context?: TContext) => Promise<NextResponse> {
  return async (request?: NextRequest, context?: TContext) => {
    if (
      request &&
      options.checkOrigin !== false &&
      !verifySameOriginRequest(request)
    ) {
      return apiError(
        "Cross-origin request blocked.",
        403,
        "CROSS_ORIGIN_FORBIDDEN"
      )
    }

    let rlHeaders: Record<string, string> | undefined
    if (options.rateLimit && request) {
      const ip = getClientIp(request)
      const result = await checkRateLimit(`${options.rateLimit.scope}:${ip}`, {
        limit: options.rateLimit.limit,
        windowMs: options.rateLimit.windowMs,
      })
      rlHeaders = rateLimitHeaders(result)
      if (!result.allowed) {
        return apiError(
          "Too many requests. Please slow down and try again shortly.",
          429,
          "RATE_LIMITED",
          undefined,
          rlHeaders
        )
      }
    }

    try {
      const response = await handler(
        request as NextRequest,
        context as TContext
      )
      if (rlHeaders) {
        for (const [key, value] of Object.entries(rlHeaders)) {
          if (!response.headers.has(key)) {
            response.headers.set(key, value)
          }
        }
      }
      return response as NextResponse
    } catch (error) {
      if (isDatabaseConnectivityError(error)) {
        return apiError(
          "Database service is temporarily unavailable.",
          503,
          "DATABASE_UNAVAILABLE",
          undefined,
          rlHeaders
        )
      }
      console.error(
        "[API_UNHANDLED_ERROR]",
        request?.method ?? "UNKNOWN",
        request?.url ?? "",
        error
      )
      return apiError(
        "An unexpected error occurred. Please try again.",
        500,
        "INTERNAL_ERROR",
        undefined,
        rlHeaders
      )
    }
  }
}
