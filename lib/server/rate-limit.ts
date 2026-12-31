import "server-only"
import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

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
  otpPerPhone: { limit: 5, windowMs: 15 * 60 * 1000 },
  otpVerifyPerPhone: { limit: 10, windowMs: 15 * 60 * 1000 },
  authSession: { limit: 60, windowMs: 15 * 60 * 1000 },
  aiTutor: { limit: 25, windowMs: 5 * 60 * 1000 },
  billingQuote: { limit: 20, windowMs: 10 * 60 * 1000 },
  billingCheckout: { limit: 10, windowMs: 10 * 60 * 1000 },
  billingWebhook: { limit: 120, windowMs: 60 * 1000 },
  mutation: { limit: 60, windowMs: 60 * 1000 },
  read: { limit: 180, windowMs: 60 * 1000 },
  adminMutation: { limit: 90, windowMs: 60 * 1000 },
} as const satisfies Record<string, RateLimitOptions>

const MAX_BUCKET_COUNT = 1500
const MAX_EPHEMERAL_ENTRIES = 1000
const buckets = new Map<string, RateLimitEntry>()
const upstashLimiters = new Map<string, Ratelimit>()
const ephemeralCache = new Map<string, number>()

let cachedRedisClient: Redis | null = null
let cachedRedisSignature: string | null = null
let warnedUpstashFallback = false

function getUpstashCredentials(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!url || !token) return null
  return { url, token }
}

function getUpstashRedisClient(): Redis | null {
  const creds = getUpstashCredentials()
  if (!creds) {
    cachedRedisClient = null
    cachedRedisSignature = null
    upstashLimiters.clear()
    return null
  }

  const signature = `${creds.url}:${creds.token}`
  if (cachedRedisClient && cachedRedisSignature === signature) {
    return cachedRedisClient
  }

  cachedRedisClient = new Redis({
    url: creds.url,
    token: creds.token,
  })
  cachedRedisSignature = signature
  upstashLimiters.clear()
  return cachedRedisClient
}

function getUpstashRatelimiter(options: RateLimitOptions): Ratelimit | null {
  const redis = getUpstashRedisClient()
  if (!redis) return null

  const cacheKey = `${options.limit}:${options.windowMs}`
  const existing = upstashLimiters.get(cacheKey)
  if (existing) return existing

  const windowSeconds = Math.max(1, Math.ceil(options.windowMs / 1000))
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(options.limit, `${windowSeconds} s`),
    prefix: "vittimul:rl",
    analytics: true,
    ephemeralCache,
  })
  upstashLimiters.set(cacheKey, limiter)
  return limiter
}

export function getRateLimitBackend(): "upstash" | "memory" {
  return getUpstashCredentials() ? "upstash" : "memory"
}

function pruneEphemeralCache(now: number): void {
  if (ephemeralCache.size <= MAX_EPHEMERAL_ENTRIES) return
  for (const [key, expiresAt] of ephemeralCache.entries()) {
    if (expiresAt <= now) {
      ephemeralCache.delete(key)
    }
  }
  while (ephemeralCache.size > MAX_EPHEMERAL_ENTRIES) {
    const oldestKey = ephemeralCache.keys().next().value
    if (oldestKey === undefined) break
    ephemeralCache.delete(oldestKey)
  }
}

function pruneExpiredBuckets(now: number): void {
  pruneEphemeralCache(now)

  if (buckets.size <= MAX_BUCKET_COUNT) return
  for (const [key, entry] of buckets.entries()) {
    if (entry.expiresAt <= now) {
      buckets.delete(key)
    }
  }
  // Hard cap: evict oldest buckets even if not expired so a bot flood cannot OOM a 2GB server
  while (buckets.size > MAX_BUCKET_COUNT) {
    const oldestKey = buckets.keys().next().value
    if (oldestKey === undefined) break
    buckets.delete(oldestKey)
  }
}

function checkInMemoryRateLimit(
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

/**
 * Sliding-window rate limiter powered by `@upstash/ratelimit` when
 * `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` are set, with
 * automatic fallback to an in-memory sliding-window store in local dev/tests.
 */
export async function checkRateLimit(
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const upstash = getUpstashRatelimiter(options)
  if (upstash) {
    try {
      pruneEphemeralCache(Date.now())
      const response = await upstash.limit(key)
      void response.pending.catch(() => {})
      pruneEphemeralCache(Date.now())
      const retryAfterSeconds = response.success
        ? 0
        : Math.max(1, Math.ceil((response.reset - Date.now()) / 1000))

      return {
        allowed: response.success,
        limit: response.limit,
        remaining: Math.max(0, response.remaining),
        resetEpochSeconds: Math.ceil(response.reset / 1000),
        retryAfterSeconds,
      }
    } catch (error) {
      if (!warnedUpstashFallback) {
        warnedUpstashFallback = true
        console.warn(
          "[RATE_LIMIT_UPSTASH_FALLBACK] Falling back to in-memory limiter:",
          error instanceof Error ? error.message : String(error)
        )
      }
    }
  }

  return checkInMemoryRateLimit(key, options)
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
  ephemeralCache.clear()
  upstashLimiters.clear()
  cachedRedisClient = null
  cachedRedisSignature = null
  warnedUpstashFallback = false
}

const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const IPV6_RE = /^[0-9a-fA-F:]{2,45}(?:%\w+)?$/

function sanitizeIpAddress(candidate: string | null | undefined): string | null {
  if (!candidate) return null
  const trimmed = candidate.trim().replace(/^\[|\]$/g, "")
  if (!trimmed || trimmed.length > 64) return null
  if (IPV4_RE.test(trimmed)) return trimmed
  // Accept standard IPv6 literals (must contain at least two colons)
  if (trimmed.includes(":") && IPV6_RE.test(trimmed)) {
    return trimmed.toLowerCase()
  }
  return null
}

function extractRightmostForwardedIp(forwarded: string | null): string | null {
  if (!forwarded) return null
  const parts = forwarded
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  // Rightmost IP is appended by our edge reverse proxy (Hostinger LiteSpeed / Nginx) and cannot be spoofed by clients
  return sanitizeIpAddress(parts[parts.length - 1])
}

export function getClientIp(request: Request): string {
  // Never collapse all production traffic into one "127.0.0.1" bucket unless TRUST_PROXY="false" explicitly.
  // On Hostinger Shared Hosting (LiteSpeed) or Cloudflare, configure TRUSTED_PROXY_HEADER explicitly.
  const trustProxy =
    process.env.NODE_ENV !== "production" ||
    process.env.TRUST_PROXY !== "false"

  if (trustProxy) {
    const mode = (process.env.TRUSTED_PROXY_HEADER ?? "auto")
      .trim()
      .toLowerCase()

    if (mode === "cf-connecting-ip") {
      const cfIp = sanitizeIpAddress(request.headers.get("cf-connecting-ip"))
      if (cfIp) return cfIp
    }

    if (mode === "x-real-ip") {
      const realIp = sanitizeIpAddress(request.headers.get("x-real-ip"))
      if (realIp) return realIp
    }

    if (mode === "x-forwarded-for") {
      const xffIp = extractRightmostForwardedIp(
        request.headers.get("x-forwarded-for")
      )
      if (xffIp) return xffIp
    }

    // In "auto" mode prefer proxy-overwritten headers (Cloudflare / rightmost X-Forwarded-For)
    // before X-Real-IP, which some edge proxies do not strip from client requests.
    if (mode === "auto") {
      const cfIp = sanitizeIpAddress(request.headers.get("cf-connecting-ip"))
      if (cfIp) return cfIp
      const xffIp = extractRightmostForwardedIp(
        request.headers.get("x-forwarded-for")
      )
      if (xffIp) return xffIp
      const realIp = sanitizeIpAddress(request.headers.get("x-real-ip"))
      if (realIp) return realIp
    }
  }

  return "127.0.0.1"
}
