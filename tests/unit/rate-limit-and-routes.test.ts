import { describe, it, expect, beforeEach } from "vitest"
import { checkRateLimit, resetRateLimiter } from "@/lib/server/rate-limit"
import {
  getDefaultWorkspaceRoute,
  isAdminRoute,
  isAuthRoute,
  isProtectedRoute,
  isStaffRole,
} from "@/auth.config"

describe("Rate Limiter & Auth Route Matchers", () => {
  beforeEach(() => {
    resetRateLimiter()
  })

  it("allows requests up to the limit and blocks subsequent ones", () => {
    const opts = { limit: 2, windowMs: 60_000 }
    expect(checkRateLimit("login:1.1.1.1", opts).allowed).toBe(true)
    expect(checkRateLimit("login:1.1.1.1", opts).allowed).toBe(true)

    const blocked = checkRateLimit("login:1.1.1.1", opts)
    expect(blocked.allowed).toBe(false)
    expect(blocked.remaining).toBe(0)
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1)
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
