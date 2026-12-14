import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as registerPost } from "@/app/api/v1/auth/register/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { POST as logoutAllPost } from "@/app/api/v1/auth/logout-all/route"
import { GET as meGet, PATCH as mePatch } from "@/app/api/v1/auth/me/route"
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route"
import { POST as verifyEmailPost } from "@/app/api/v1/auth/verify-email/route"
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route"
import { POST as resetPost } from "@/app/api/v1/auth/reset-password/route"
import { POST as changePasswordPost } from "@/app/api/v1/auth/change-password/route"
import { db } from "@/lib/server/db"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import { REFRESH_TOKEN_COOKIE } from "@/lib/server/cookies"

function postRaw(url: string, rawBody: string, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: rawBody,
  })
}

function postJson(url: string, body: unknown, headers?: Record<string, string>) {
  return postRaw(url, JSON.stringify(body), headers)
}

describe("REST API Negative & Adversarial Security Suite", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("rejects malformed JSON, non-object JSON, and oversized payloads (>64KB)", async () => {
    const malformed = await loginPost(
      postRaw("http://localhost:3000/api/v1/auth/login", "{not-valid-json")
    )
    expect(malformed.status).toBe(400)
    expect((await malformed.json()).code).toBe("INVALID_JSON")

    const arrayBody = await loginPost(
      postRaw("http://localhost:3000/api/v1/auth/login", "[1,2,3]")
    )
    expect(arrayBody.status).toBe(400)
    expect((await arrayBody.json()).code).toBe("INVALID_JSON")

    const nullBody = await registerPost(
      postRaw("http://localhost:3000/api/v1/auth/register", "null")
    )
    expect(nullBody.status).toBe(400)

    const oversized = await registerPost(
      postRaw(
        "http://localhost:3000/api/v1/auth/register",
        JSON.stringify({ name: "x".repeat(70_000) })
      )
    )
    expect(oversized.status).toBe(413)
    expect((await oversized.json()).code).toBe("PAYLOAD_TOO_LARGE")
  })

  it("blocks mass-assignment / privilege escalation on register and profile update", async () => {
    const reg = await registerPost(
      postJson("http://localhost:3000/api/v1/auth/register", {
        name: "Sneaky User",
        email: "sneaky@vittimul.com",
        password: "Password123",
        role: "SUPER_ADMIN",
        emailVerified: true,
        isActive: false,
      })
    )
    expect(reg.status).toBe(201)
    const regBody = await reg.json()
    expect(regBody.data.user.role).toBe("STUDENT")
    expect(regBody.data.user.emailVerified).toBe(false)
    expect(regBody.data.user.isActive).toBe(true)

    // Unverified accounts are blocked from logging in until OTP verification
    const unverifiedLogin = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "sneaky@vittimul.com",
        password: "Password123",
      })
    )
    expect(unverifiedLogin.status).toBe(403)
    expect((await unverifiedLogin.json()).code).toBe("EMAIL_NOT_VERIFIED")

    // Verify with OTP then test mass-assignment protection on PATCH /me
    const verify = await verifyEmailPost(
      postJson("http://localhost:3000/api/v1/auth/verify-email", {
        email: "sneaky@vittimul.com",
        otp: regBody.data.devVerificationOtp,
      })
    )
    expect(verify.status).toBe(200)

    const login = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "sneaky@vittimul.com",
        password: "Password123",
      })
    )
    expect(login.status).toBe(200)
    const accessToken = (await login.json()).data.accessToken as string

    const patch = await mePatch(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name: "Still Student",
          role: "SUPER_ADMIN",
          emailVerified: false,
        }),
      })
    )
    expect(patch.status).toBe(200)
    const patchBody = await patch.json()
    expect(patchBody.data.user.name).toBe("Still Student")
    expect(patchBody.data.user.role).toBe("STUDENT")
    expect(patchBody.data.user.emailVerified).toBe(true)

    // Non-JSON Content-Type is rejected with 415 to prevent text/plain CSRF
    const badCt = await loginPost(
      new NextRequest("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          email: "sneaky@vittimul.com",
          password: "Password123",
        }),
      })
    )
    expect(badCt.status).toBe(415)
    expect((await badCt.json()).code).toBe("UNSUPPORTED_MEDIA_TYPE")
  })

  it("locks account after 5 consecutive failed logins (423 Locked) and unlocks after password reset", async () => {
    for (let i = 0; i < 4; i++) {
      const fail = await loginPost(
        postJson(
          "http://localhost:3000/api/v1/auth/login",
          { email: "student@vittimul.com", password: "WrongPassword1" },
          { "x-forwarded-for": `10.1.0.${i}` }
        )
      )
      expect(fail.status).toBe(401)
    }

    // 5th failed attempt triggers account lock (423 Locked)
    const locked = await loginPost(
      postJson(
        "http://localhost:3000/api/v1/auth/login",
        { email: "student@vittimul.com", password: "WrongPassword1" },
        { "x-forwarded-for": "10.1.0.5" }
      )
    )
    expect(locked.status).toBe(423)
    expect((await locked.json()).code).toBe("ACCOUNT_LOCKED")
    expect(Number(locked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1)

    // Even correct password is blocked while locked
    const blockedValid = await loginPost(
      postJson(
        "http://localhost:3000/api/v1/auth/login",
        { email: "student@vittimul.com", password: "Student123!" },
        { "x-forwarded-for": "10.1.0.6" }
      )
    )
    expect(blockedValid.status).toBe(423)

    // Password reset clears lockout and allows login with new password
    const forgot = await forgotPost(
      postJson("http://localhost:3000/api/v1/auth/forgot-password", {
        email: "student@vittimul.com",
      })
    )
    const token = (await forgot.json()).data.devResetToken as string
    const reset = await resetPost(
      postJson("http://localhost:3000/api/v1/auth/reset-password", {
        token,
        password: "UnlockedPassword1",
      })
    )
    expect(reset.status).toBe(200)

    const loginOk = await loginPost(
      postJson(
        "http://localhost:3000/api/v1/auth/login",
        { email: "student@vittimul.com", password: "UnlockedPassword1" },
        { "x-forwarded-for": "10.1.0.7" }
      )
    )
    expect(loginOk.status).toBe(200)
  })

  it("instantly revokes active Access JWTs on password change, reset, and logout-all", async () => {
    const login = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "Student123!",
      })
    )
    const oldAccess = (await login.json()).data.accessToken as string
    const oldRefresh = login.cookies.get(REFRESH_TOKEN_COOKIE)?.value as string

    // 1. Change password rejects reusing the same password
    const samePass = await changePasswordPost(
      postJson(
        "http://localhost:3000/api/v1/auth/change-password",
        {
          currentPassword: "Student123!",
          newPassword: "Student123!",
        },
        { Authorization: `Bearer ${oldAccess}` }
      )
    )
    expect(samePass.status).toBe(400)

    // 2. Valid password change immediately invalidates oldAccess and returns a fresh accessToken
    const changed = await changePasswordPost(
      postJson(
        "http://localhost:3000/api/v1/auth/change-password",
        {
          currentPassword: "Student123!",
          newPassword: "RotatedPassword1",
        },
        { Authorization: `Bearer ${oldAccess}` }
      )
    )
    expect(changed.status).toBe(200)
    const freshAccess = (await changed.json()).data.accessToken as string

    const oldMe = await meGet(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${oldAccess}` },
      })
    )
    expect(oldMe.status).toBe(401)

    const oldRefreshRes = await refreshPost(
      new NextRequest("http://localhost:3000/api/v1/auth/refresh", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${oldRefresh}` },
      })
    )
    expect(oldRefreshRes.status).toBe(401)

    // 3. Logout-all immediately invalidates the freshAccess token too
    const logoutAll = await logoutAllPost(
      new NextRequest("http://localhost:3000/api/v1/auth/logout-all", {
        method: "POST",
        headers: { Authorization: `Bearer ${freshAccess}` },
      })
    )
    expect(logoutAll.status).toBe(200)

    const afterLogoutAll = await meGet(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${freshAccess}` },
      })
    )
    expect(afterLogoutAll.status).toBe(401)
  })

  it("locks OTP after 5 failed verification attempts and rejects even the real OTP afterward", async () => {
    const reg = await registerPost(
      postJson("http://localhost:3000/api/v1/auth/register", {
        name: "OTP Lockout",
        email: "otplock@vittimul.com",
        password: "Password123",
      })
    )
    const realOtp = (await reg.json()).data.devVerificationOtp as string
    const wrongOtp = realOtp === "000000" ? "111111" : "000000"

    for (let i = 0; i < 5; i++) {
      const attempt = await verifyEmailPost(
        postJson("http://localhost:3000/api/v1/auth/verify-email", {
          email: "otplock@vittimul.com",
          otp: wrongOtp,
        })
      )
      expect(attempt.status).toBe(400)
    }

    // 6th attempt hits max attempts (429) even with the real OTP
    const lockedOtp = await verifyEmailPost(
      postJson("http://localhost:3000/api/v1/auth/verify-email", {
        email: "otplock@vittimul.com",
        otp: realOtp,
      })
    )
    expect(lockedOtp.status).toBe(429)
    expect((await lockedOtp.json()).code).toBe("OTP_MAX_ATTEMPTS")
  })

  it("does not enumerate non-existent accounts on forgot-password and sets strict security headers", async () => {
    const unknownForgot = await forgotPost(
      postJson("http://localhost:3000/api/v1/auth/forgot-password", {
        email: "does-not-exist@vittimul.com",
      })
    )
    expect(unknownForgot.status).toBe(200)
    const body = await unknownForgot.json()
    expect(body.success).toBe(true)
    expect(body.data.devResetToken).toBeUndefined()

    // Strict OWASP security headers present on auth responses
    expect(unknownForgot.headers.get("Cache-Control")).toContain("no-store")
    expect(unknownForgot.headers.get("X-Content-Type-Options")).toBe("nosniff")
    expect(unknownForgot.headers.get("X-Frame-Options")).toBe("DENY")
    expect(unknownForgot.headers.get("X-Request-Id")).toBeTruthy()
  })
})
