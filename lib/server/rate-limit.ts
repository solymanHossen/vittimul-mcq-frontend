interface RateLimitEntry {
  timestamps: number[]
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

const buckets = new Map<string, RateLimitEntry>()

/**
 * Sliding-window rate limiter keyed by `<action>:<identifier>`.
 */
export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number }
): RateLimitResult {
  const now = Date.now()
  const windowStart = now - options.windowMs
  const existing = buckets.get(key)

  const timestamps = existing
    ? existing.timestamps.filter((ts) => ts > windowStart)
    : []

  if (timestamps.length >= options.limit) {
    const oldestInWindow = timestamps[0] ?? now
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + options.windowMs - now) / 1000)
    )
    buckets.set(key, { timestamps })
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    }
  }

  timestamps.push(now)
  buckets.set(key, { timestamps })

  return {
    allowed: true,
    remaining: Math.max(0, options.limit - timestamps.length),
    retryAfterSeconds: 0,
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
