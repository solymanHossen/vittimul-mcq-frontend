import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { Ratelimit } from "@upstash/ratelimit"
import {
  checkRateLimit,
  getRateLimitBackend,
  resetRateLimiter,
} from "@/lib/server/rate-limit"
import {
  getDefaultWorkspaceRoute,
  isAdminRoute,
  isAuthRoute,
  isProtectedRoute,
  isStaffRole,
} from "@/auth.config"

describe("Rate Limiter & Auth Route Matchers", () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN

  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
    resetRateLimiter()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalUrl === undefined) {
      delete process.env.UPSTASH_REDIS_REST_URL
    } else {
      process.env.UPSTASH_REDIS_REST_URL = originalUrl
    }
    if (originalToken === undefined) {
      delete process.env.UPSTASH_REDIS_REST_TOKEN
    } else {
      process.env.UPSTASH_REDIS_REST_TOKEN = originalToken
    }
    resetRateLimiter()
  })

  it("allows requests up to the limit and blocks subsequent ones in memory fallback", async () => {
    expect(getRateLimitBackend()).toBe("memory")
    const opts = { limit: 2, windowMs: 60_000 }
    expect((await checkRateLimit("login:1.1.1.1", opts)).allowed).toBe(true)
    expect((await checkRateLimit("login:1.1.1.1", opts)).allowed).toBe(true)

    const blocked = await checkRateLimit("login:1.1.1.1", opts)
    expect(blocked.allowed).toBe(false)
    expect(blocked.remaining).toBe(0)
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1)
  })

  it("delegates to @upstash/ratelimit when configured and falls back cleanly on error", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock.upstash.io"
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token"
    expect(getRateLimitBackend()).toBe("upstash")

    const futureReset = Date.now() + 25_000
    const algoLimitMock = vi
      .fn()
      .mockResolvedValueOnce({
        success: true,
        limit: 10,
        remaining: 9,
        reset: futureReset,
        pending: Promise.resolve(),
      })
      .mockResolvedValueOnce({
        success: false,
        limit: 10,
        remaining: 0,
        reset: futureReset,
        pending: Promise.resolve(),
      })
      .mockRejectedValueOnce(new Error("Upstash network timeout"))

    const slidingSpy = vi.spyOn(Ratelimit, "slidingWindow").mockReturnValue(() => ({
      limit: algoLimitMock,
      getRemaining: vi.fn(),
      resetTokens: vi.fn(),
    }))

    const opts = { limit: 10, windowMs: 60_000 }
    const first = await checkRateLimit("exams:2.2.2.2", opts)
    expect(first.allowed).toBe(true)
    expect(first.remaining).toBe(9)
    expect(slidingSpy).toHaveBeenCalledWith(10, "60 s")

    const second = await checkRateLimit("exams:2.2.2.2", opts)
    expect(second.allowed).toBe(false)
    expect(second.retryAfterSeconds).toBeGreaterThanOrEqual(1)

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const fallback = await checkRateLimit("exams:3.3.3.3", opts)
    expect(fallback.allowed).toBe(true)
    expect(algoLimitMock).toHaveBeenCalledTimes(3)
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("accurately classifies auth, protected, and admin routes", () => {
    expect(isAuthRoute("/login")).toBe(true)
    expect(isAuthRoute("/reset-password/token123")).toBe(true)
    expect(isAuthRoute("/dashboard")).toBe(false)

    expect(isProtectedRoute("/dashboard")).toBe(true)
    expect(isProtectedRoute("/exams/bcs-47")).toBe(true)
    expect(isProtectedRoute("/admin/users")).toBe(true)
    expect(isProtectedRoute("/")).toBe(false)

    expect(isAdminRoute("/admin")).toBe(true)
    expect(isAdminRoute("/admin/questions")).toBe(true)
    expect(isAdminRoute("/dashboard")).toBe(false)

    expect(isStaffRole("ADMIN")).toBe(true)
    expect(isStaffRole("SUPER_ADMIN")).toBe(true)
    expect(isStaffRole("STUDENT")).toBe(false)
    expect(getDefaultWorkspaceRoute("ADMIN")).toBe("/admin")
    expect(getDefaultWorkspaceRoute("SUPER_ADMIN")).toBe("/admin")
    expect(getDefaultWorkspaceRoute("STUDENT")).toBe("/dashboard")
  })
})
