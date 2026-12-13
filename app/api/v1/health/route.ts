import type { NextRequest } from "next/server"
import { db } from "@/lib/server/db"
import { apiError, apiSuccess } from "@/lib/server/response"
import { checkRateLimit, getClientIp, getRateLimitBackend, rateLimitHeaders, RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"

export async function GET(request?: NextRequest) {
  let rlHeaders: Record<string, string> | undefined
  if (request) {
    const rl = await checkRateLimit(`health:${getClientIp(request)}`, RATE_LIMIT_POLICIES.read)
    rlHeaders = rateLimitHeaders(rl)
    if (!rl.allowed) {
      return apiError("Too many requests.", 429, "RATE_LIMITED", undefined, rlHeaders)
    }
  }

  try {
    const dbHealthy = await db.ping()
    if (!dbHealthy) {
      return apiError(
        "Database connection unavailable.",
        503,
        "DATABASE_UNAVAILABLE",
        undefined,
        rlHeaders
      )
    }

    return apiSuccess(
      {
        status: "ok",
        service: "vittimul-mcq-api",
        database: "mysql-prisma",
        rateLimitBackend: getRateLimitBackend(),
        version: "1.0.0",
        timestamp: new Date().toISOString(),
      },
      "Service is healthy",
      200,
      rlHeaders
    )
  } catch {
    return apiError(
      "Database connection unavailable.",
      503,
      "DATABASE_UNAVAILABLE",
      undefined,
      rlHeaders
    )
  }
}
