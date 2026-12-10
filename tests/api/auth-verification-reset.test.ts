import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as registerPost } from "@/app/api/v1/auth/register/route"
import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route"
import { POST as resendPost } from "@/app/api/v1/auth/resend-verification/route"
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route"
import { POST as resetPost } from "@/app/api/v1/auth/reset-password/route"
import { POST as changePasswordPost } from "@/app/api/v1/auth/change-password/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { db } from "@/lib/server/db"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function postJson(url: string, body: unknown, token?: string) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
}

describe("REST API: Email Verification, Password Reset & Change Password", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("verifies email with 6-digit OTP and supports resending OTP", async () => {
    const reg = await registerPost(
      postJson("http://localhost:3000/api/v1/auth/register", {
        name: "OTP Tester",
        email: "otp@vittimul.com",
        password: "Password123",
      })
    )
    const regBody = await reg.json()
    expect(regBody.data.user.emailVerified).toBe(false)

    // Wrong OTP fails
    const badVerify = await verifyPost(
      postJson("http://localhost:3000/api/v1/auth/verify-email", {
        email: "otp@vittimul.com",
        otp: "000000",
      })
    )
    expect(badVerify.status).toBe(400)

    // Resend generates a fresh OTP
    const resend = await resendPost(
      postJson("http://localhost:3000/api/v1/auth/resend-verification", {
        email: "otp@vittimul.com",
      })
    )
    expect(resend.status).toBe(200)
    const freshOtp = (await resend.json()).data.devVerificationOtp as string
    expect(freshOtp).toMatch(/^\d{6}$/)

    // Valid OTP marks account verified
    const goodVerify = await verifyPost(
      postJson("http://localhost:3000/api/v1/auth/verify-email", {
        email: "otp@vittimul.com",
        otp: freshOtp,
      })
    )
    expect(goodVerify.status).toBe(200)
    expect((await goodVerify.json()).data.user.emailVerified).toBe(true)
  })

  it("completes forgot-password -> reset-password flow and prevents token reuse", async () => {
    const forgot = await forgotPost(
      postJson("http://localhost:3000/api/v1/auth/forgot-password", {
        email: "student@vittimul.com",
      })
    )
    expect(forgot.status).toBe(200)
    const forgotBody = await forgot.json()
    const resetToken = forgotBody.data.devResetToken as string
    expect(resetToken).toBeTruthy()

    const reset = await resetPost(
      postJson("http://localhost:3000/api/v1/auth/reset-password", {
        token: resetToken,
        password: "BrandNewPassword1",
      })
    )
    expect(reset.status).toBe(200)

    // Reusing the same reset token fails
    const reuse = await resetPost(
      postJson("http://localhost:3000/api/v1/auth/reset-password", {
        token: resetToken,
        password: "AnotherPassword1",
      })
    )
    expect(reuse.status).toBe(400)

    // Logging in with new password succeeds
    const login = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "BrandNewPassword1",
      })
    )
    expect(login.status).toBe(200)
  })

  it("allows authenticated users to change password and rejects wrong current password", async () => {
    const login = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "Student123!",
      })
    )
    const accessToken = (await login.json()).data.accessToken as string

    const badCurrent = await changePasswordPost(
      postJson(
        "http://localhost:3000/api/v1/auth/change-password",
        {
          currentPassword: "WrongPassword1",
          newPassword: "UpdatedPassword1",
        },
        accessToken
      )
    )
    expect(badCurrent.status).toBe(400)

    const goodChange = await changePasswordPost(
      postJson(
        "http://localhost:3000/api/v1/auth/change-password",
        {
          currentPassword: "Student123!",
          newPassword: "UpdatedPassword1",
        },
        accessToken
      )
    )
    expect(goodChange.status).toBe(200)

    const loginNew = await loginPost(
      postJson("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "UpdatedPassword1",
      })
    )
    expect(loginNew.status).toBe(200)
  })
})
