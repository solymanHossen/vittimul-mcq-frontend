interface RateLimitEntry {
  timestamps: number[]
  expiresAt: number
}

export interface RateLimitOptions {
  limit: number
  windowMs: number
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetEpochSeconds: number
  retryAfterSeconds: number
}

export const RATE_LIMIT_POLICIES = {
  authStrict: { limit: 15, windowMs: 15 * 60 * 1000 },
  otp: { limit: 5, windowMs: 15 * 60 * 1000 },
  authSession: { limit: 60, windowMs: 15 * 60 * 1000 },
  aiTutor: { limit: 25, windowMs: 5 * 60 * 1000 },
  mutation: { limit: 60, windowMs: 60 * 1000 },
  read: { limit: 180, windowMs: 60 * 1000 },
  adminMutation: { limit: 90, windowMs: 60 * 1000 },
} as const satisfies Record<string, RateLimitOptions>

const MAX_BUCKET_COUNT = 2000
const buckets = new Map<string, RateLimitEntry>()

function pruneExpiredBuckets(now: number): void {
  if (buckets.size <= MAX_BUCKET_COUNT) return
  for (const [key, entry] of buckets.entries()) {
    if (entry.expiresAt <= now) {
      buckets.delete(key)
    }
  }
}

/**
 * Sliding-window rate limiter keyed by `<action>:<identifier>` with automatic
 * expired-bucket pruning so memory stays bounded under high traffic.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now()
  pruneExpiredBuckets(now)

  const windowStart = now - options.windowMs
  const existing = buckets.get(key)
  const timestamps = existing
    ? existing.timestamps.filter((ts) => ts > windowStart)
    : []

  if (timestamps.length >= options.limit) {
    const oldestInWindow = timestamps[0] ?? now
    const resetMs = oldestInWindow + options.windowMs
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - now) / 1000))
    buckets.set(key, { timestamps, expiresAt: resetMs })
    return {
      allowed: false,
      limit: options.limit,
      remaining: 0,
      resetEpochSeconds: Math.ceil(resetMs / 1000),
      retryAfterSeconds,
    }
  }

  timestamps.push(now)
  const resetMs = (timestamps[0] ?? now) + options.windowMs
  buckets.set(key, { timestamps, expiresAt: resetMs })

  return {
    allowed: true,
    limit: options.limit,
    remaining: Math.max(0, options.limit - timestamps.length),
    resetEpochSeconds: Math.ceil(resetMs / 1000),
    retryAfterSeconds: 0,
  }
}

export function rateLimitHeaders(
  result: RateLimitResult
): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetEpochSeconds),
    ...(result.allowed
      ? {}
      : { "Retry-After": String(result.retryAfterSeconds) }),
  }
}

export function resetRateLimiter(): void {
  buckets.clear()
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1"
}
