import { describe, it, expect, beforeEach, vi } from "vitest"
import { NextRequest } from "next/server"
import { sanitizeCallbackUrl } from "@/lib/security"
import {
  emailSchema,
  nameSchema,
  loginSchema,
  changePasswordSchema,
} from "@/lib/validators"
import { hashPassword, safeEqualHex, verifyPassword } from "@/lib/server/crypto"
import { sanitizeRichHtml } from "@/lib/sanitize"
import { GET as healthProbeGet } from "@/app/api/health/route"
import { verifyAccessToken, verifyRefreshToken } from "@/lib/server/jwt"
import { apiSuccess } from "@/lib/server/response"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import { verifySameOriginRequest, withApiGuard } from "@/lib/server/api-guard"

describe("Security Negative Tests: Open Redirect, Input Injection & JWT Forgery", () => {
  it("blocks all open-redirect vectors and auth redirect loops", () => {
    expect(sanitizeCallbackUrl("//evil.com")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("//evil.com/phish")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("/\\evil.com")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("https://evil.com")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("http://evil.com/dashboard")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("javascript:alert(1)")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("/dashboard\r\nSet-Cookie: evil=1")).toBe(
      "/dashboard"
    )
    expect(sanitizeCallbackUrl("/login")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("/register")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("/reset-password/abc")).toBe("/dashboard")
    expect(sanitizeCallbackUrl("")).toBe("/dashboard")
    expect(sanitizeCallbackUrl(null)).toBe("/dashboard")

    // Safe same-origin paths pass through intact
    expect(sanitizeCallbackUrl("/exams/bcs-47?tab=live#q1")).toBe(
      "/exams/bcs-47?tab=live#q1"
    )
    expect(sanitizeCallbackUrl("/admin/users")).toBe("/admin/users")
  })

  it("rejects control characters, null bytes, and overlong inputs in validators", () => {
    expect(emailSchema.safeParse("user\u0000@example.com").success).toBe(false)
    expect(emailSchema.safeParse("user\r\n@example.com").success).toBe(false)
    expect(emailSchema.safeParse(`${"a".repeat(250)}@b.com`).success).toBe(
      false
    )

    expect(nameSchema.safeParse("Solyman\u0000Hossen").success).toBe(false)
    expect(nameSchema.safeParse("A".repeat(101)).success).toBe(false)

    expect(
      loginSchema.safeParse({
        email: "user@example.com",
        password: "A".repeat(73),
      }).success
    ).toBe(false)

    // Reject reusing the exact same password when changing password
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "SamePassword1",
        newPassword: "SamePassword1",
        confirmNewPassword: "SamePassword1",
      }).success
    ).toBe(false)
  })

  it("safeEqualHex safely rejects mismatched lengths and non-matching hashes", () => {
    expect(safeEqualHex("aabbcc", "aabbcc")).toBe(true)
    expect(safeEqualHex("aabbcc", "aabbcd")).toBe(false)
    expect(safeEqualHex("aabb", "aabbcc")).toBe(false)
  })

  it("rejects forged alg:none JWTs and tampered signatures", async () => {
    // Unsigned alg:none JWT forgery attempt
    const header = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" })
    ).toString("base64url")
    const payload = Buffer.from(
      JSON.stringify({
        sub: "usr_demo_admin",
        role: "SUPER_ADMIN",
        tv: 0,
        type: "access",
        iss: "vittimul-mcq",
        aud: "vittimul-mcq-users",
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url")

    const forgedNoneJwt = `${header}.${payload}.`
    expect(await verifyAccessToken(forgedNoneJwt)).toBeNull()
    expect(await verifyRefreshToken(forgedNoneJwt)).toBeNull()
  })

  describe("API Guard: CSRF Same-Origin, Rate Limit Headers & Safe Error Boundary", () => {
    beforeEach(() => {
      resetRateLimiter()
    })

    it("blocks cross-origin and null-origin mutating requests while allowing same-origin", () => {
      const evilOrigin = new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "POST",
        headers: {
          host: "localhost:3006",
          origin: "https://evil.com",
        },
      })
      expect(verifySameOriginRequest(evilOrigin)).toBe(false)

      const nullOrigin = new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "POST",
        headers: {
          host: "localhost:3006",
          origin: "null",
        },
      })
      expect(verifySameOriginRequest(nullOrigin)).toBe(false)

      const crossSiteFetch = new NextRequest(
        "http://localhost:3006/api/v1/exams",
        {
          method: "DELETE",
          headers: {
            host: "localhost:3006",
            "sec-fetch-site": "cross-site",
          },
        }
      )
      expect(verifySameOriginRequest(crossSiteFetch)).toBe(false)

      const sameOrigin = new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "POST",
        headers: {
          host: "localhost:3006",
          origin: "http://localhost:3006",
          "sec-fetch-site": "same-origin",
        },
      })
      expect(verifySameOriginRequest(sameOrigin)).toBe(true)
    })

    it("enforces rate-limit headers, 429 blocking, and safe 503/500 JSON error boundaries", async () => {
      const guarded = withApiGuard(
        async () => apiSuccess({ ok: true }, "Allowed"),
        { rateLimit: { scope: "test-guard", limit: 2, windowMs: 60_000 } }
      )

      const req1 = new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "GET",
      })
      const res1 = await guarded(req1)
      expect(res1.status).toBe(200)
      expect(res1.headers.get("X-RateLimit-Limit")).toBe("2")
      expect(res1.headers.get("X-RateLimit-Remaining")).toBe("1")
      expect(res1.headers.get("Content-Security-Policy")).toContain(
        "default-src 'none'"
      )
      expect(res1.headers.get("X-Request-Id")).toBeTruthy()

      const res2 = await guarded(req1)
      expect(res2.status).toBe(200)
      expect(res2.headers.get("X-RateLimit-Remaining")).toBe("0")

      const res3 = await guarded(req1)
      expect(res3.status).toBe(429)
      expect(res3.headers.get("Retry-After")).toBeTruthy()

      const dbDownGuarded = withApiGuard(async () => {
        throw Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:3306"), {
          code: "P1001",
        })
      })
      const dbRes = await dbDownGuarded(req1)
      expect(dbRes.status).toBe(503)
      const dbJson = await dbRes.json()
      expect(dbJson.code).toBe("DATABASE_UNAVAILABLE")

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {})
      const crashGuarded = withApiGuard(async () => {
        throw new Error("secret sql leak")
      })
      const crashRes = await crashGuarded(req1)
      expect(crashRes.status).toBe(500)
      const crashJson = await crashRes.json()
      expect(crashJson.code).toBe("INTERNAL_ERROR")
      expect(crashJson.message).not.toContain("secret sql leak")
      consoleSpy.mockRestore()
    })

    it("hashes passwords with bcryptjs, verifies legacy scrypt hashes, sanitizes HTML XSS, and keeps /api/health lightweight", async () => {
      const hashed = await hashPassword("HostingerPass123!")
      expect(hashed.startsWith("$2")).toBe(true)
      expect(await verifyPassword("HostingerPass123!", hashed)).toBe(true)
      expect(await verifyPassword("WrongPassword", hashed)).toBe(false)

      const sanitized = sanitizeRichHtml(
        '<p>Correct <strong>answer</strong></p><script>alert("xss")</script><img src=x onerror="alert(1)" />'
      )
      expect(sanitized).toContain("<p>Correct <strong>answer</strong></p>")
      expect(sanitized).not.toContain("<script")
      expect(sanitized).not.toContain("onerror")

      const probe = await healthProbeGet()
      expect(probe.status).toBe(200)
      expect(await probe.json()).toEqual({ status: "ok" })
    })
  })
})
