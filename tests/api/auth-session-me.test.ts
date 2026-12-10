import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as meGet, PATCH as mePatch } from "@/app/api/v1/auth/me/route"
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route"
import { POST as logoutPost } from "@/app/api/v1/auth/logout/route"
import { db } from "@/lib/server/db"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/lib/server/cookies"

async function loginDemoStudent() {
  const loginRes = await loginPost(
    new NextRequest("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "student@vittimul.com",
        password: "Student123!",
      }),
    })
  )
  const body = await loginRes.json()
  return {
    accessToken: body.data.accessToken as string,
    refreshToken: loginRes.cookies.get(REFRESH_TOKEN_COOKIE)?.value as string,
  }
}

describe("REST API: Me, Profile Update, Refresh Rotation & Logout", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("GET /api/v1/auth/me supports both Cookie and Bearer token auth", async () => {
    const unauth = await meGet(
      new NextRequest("http://localhost:3000/api/v1/auth/me")
    )
    expect(unauth.status).toBe(401)

    const { accessToken } = await loginDemoStudent()

    const viaBearer = await meGet(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(viaBearer.status).toBe(200)
    expect((await viaBearer.json()).data.user.email).toBe(
      "student@vittimul.com"
    )

    const viaCookie = await meGet(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        headers: { Cookie: `${ACCESS_TOKEN_COOKIE}=${accessToken}` },
      })
    )
    expect(viaCookie.status).toBe(200)
    expect((await viaCookie.json()).data.user.email).toBe(
      "student@vittimul.com"
    )
  })

  it("PATCH /api/v1/auth/me updates the authenticated user profile", async () => {
    const { accessToken } = await loginDemoStudent()

    const res = await mePatch(
      new NextRequest("http://localhost:3000/api/v1/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ name: "Updated Aspirant" }),
      })
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.user.name).toBe("Updated Aspirant")
  })

  it("POST /api/v1/auth/refresh rotates tokens and detects replay reuse", async () => {
    const { refreshToken: firstRefresh } = await loginDemoStudent()

    // First refresh succeeds and issues a rotated refresh token
    const refresh1 = await refreshPost(
      new NextRequest("http://localhost:3000/api/v1/auth/refresh", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${firstRefresh}` },
      })
    )
    expect(refresh1.status).toBe(200)
    const secondRefresh = refresh1.cookies.get(REFRESH_TOKEN_COOKIE)?.value
    expect(secondRefresh).toBeTruthy()
    expect(secondRefresh).not.toBe(firstRefresh)

    // Replaying the old rotated refresh token triggers reuse detection and revokes the family
    const replay = await refreshPost(
      new NextRequest("http://localhost:3000/api/v1/auth/refresh", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${firstRefresh}` },
      })
    )
    expect(replay.status).toBe(401)
    expect((await replay.json()).code).toBe("TOKEN_REUSE_DETECTED")

    // The newer token in the same compromised family is now also revoked
    const afterCompromise = await refreshPost(
      new NextRequest("http://localhost:3000/api/v1/auth/refresh", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${secondRefresh}` },
      })
    )
    expect(afterCompromise.status).toBe(401)
  })

  it("POST /api/v1/auth/logout revokes refresh token and clears cookies", async () => {
    const { refreshToken } = await loginDemoStudent()

    const logoutRes = await logoutPost(
      new NextRequest("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${refreshToken}` },
      })
    )
    expect(logoutRes.status).toBe(200)
    expect(logoutRes.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe("")
    expect(logoutRes.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe("")

    // Refreshing with the logged-out token fails
    const refreshAfterLogout = await refreshPost(
      new NextRequest("http://localhost:3000/api/v1/auth/refresh", {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${refreshToken}` },
      })
    )
    expect(refreshAfterLogout.status).toBe(401)
  })
})
