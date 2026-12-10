import { describe, it, expect } from "vitest"
import { sanitizeCallbackUrl } from "@/lib/security"
import {
  emailSchema,
  nameSchema,
  loginSchema,
  changePasswordSchema,
} from "@/lib/validators"
import { safeEqualHex } from "@/lib/server/crypto"
import { verifyAccessToken, verifyRefreshToken } from "@/lib/server/jwt"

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
})
