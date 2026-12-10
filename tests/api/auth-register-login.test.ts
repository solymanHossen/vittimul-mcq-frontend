import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as registerPost } from "@/app/api/v1/auth/register/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { db } from "@/lib/server/db"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/lib/server/cookies"

function jsonRequest(url: string, body: unknown, ip = "10.0.0.1") {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  })
}

describe("REST API: Register & Login", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("registers a new user, strips passwordHash, and returns dev OTP", async () => {
    const res = await registerPost(
      jsonRequest("http://localhost:3000/api/v1/auth/register", {
        name: "Solyman Hossen",
        email: "NewUser@Vittimul.com",
        password: "Password123",
      })
    )

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.success).toBe(true)
    expect(body.data.user.email).toBe("newuser@vittimul.com")
    expect(body.data.user.name).toBe("Solyman Hossen")
    expect(body.data.user.passwordHash).toBeUndefined()
    expect(body.data.devVerificationOtp).toMatch(/^\d{6}$/)
  })

  it("rejects duplicate email registration with 409", async () => {
    const res = await registerPost(
      jsonRequest("http://localhost:3000/api/v1/auth/register", {
        name: "Duplicate",
        email: "student@vittimul.com",
        password: "Password123",
      })
    )

    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.success).toBe(false)
    expect(body.code).toBe("EMAIL_ALREADY_EXISTS")
  })

  it("rejects weak password registration with 400 validation errors", async () => {
    const res = await registerPost(
      jsonRequest("http://localhost:3000/api/v1/auth/register", {
        name: "Weak Pass",
        email: "weak@vittimul.com",
        password: "short",
      })
    )

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.code).toBe("VALIDATION_ERROR")
    expect(body.errors?.password).toBeDefined()
  })

  it("logs in a seeded user, returns accessToken, and sets HttpOnly auth cookies", async () => {
    const res = await loginPost(
      jsonRequest("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "Student123!",
      })
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.success).toBe(true)
    expect(body.data.user.email).toBe("student@vittimul.com")
    expect(typeof body.data.accessToken).toBe("string")

    const accessCookie = res.cookies.get(ACCESS_TOKEN_COOKIE)
    const refreshCookie = res.cookies.get(REFRESH_TOKEN_COOKIE)
    expect(accessCookie?.value).toBeTruthy()
    expect(refreshCookie?.value).toBeTruthy()
  })

  it("rejects invalid credentials with 401 and inactive accounts with 403", async () => {
    const wrongPass = await loginPost(
      jsonRequest("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "WrongPassword1",
      })
    )
    expect(wrongPass.status).toBe(401)

    const user = await db.users.findByEmail("student@vittimul.com")
    await db.users.update(user!.id, { isActive: false })

    const inactive = await loginPost(
      jsonRequest("http://localhost:3000/api/v1/auth/login", {
        email: "student@vittimul.com",
        password: "Student123!",
      })
    )
    expect(inactive.status).toBe(403)
  })

  it("enforces login rate limiting with 429 and Retry-After header", async () => {
    let lastStatus = 0
    let retryAfter: string | null = null
    for (let i = 0; i < 16; i++) {
      const res = await loginPost(
        jsonRequest(
          "http://localhost:3000/api/v1/auth/login",
          { email: "student@vittimul.com", password: "WrongPassword1" },
          "10.0.0.99"
        )
      )
      lastStatus = res.status
      retryAfter = res.headers.get("Retry-After")
    }
    expect(lastStatus).toBe(429)
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
  })
})
