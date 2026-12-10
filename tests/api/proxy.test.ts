import { describe, it, expect } from "vitest"
import { NextRequest } from "next/server"
import { proxy } from "@/proxy"
import { signAccessToken } from "@/lib/server/jwt"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"

describe("Next.js 16 Route Guard (proxy.ts)", () => {
  it("redirects unauthenticated users from protected routes to /login with callbackUrl", async () => {
    const req = new NextRequest("http://localhost:3000/dashboard?tab=exams")
    const res = await proxy(req)

    expect(res.status).toBe(307)
    const location = res.headers.get("location")
    expect(location).toContain("/login?callbackUrl=%2Fdashboard%3Ftab%3Dexams")
  })

  it("redirects authenticated users away from /login to /dashboard", async () => {
    const token = await signAccessToken({
      userId: "usr_1",
      email: "student@vittimul.com",
      name: "Student",
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
    })

    const req = new NextRequest("http://localhost:3000/login", {
      headers: { Cookie: `${ACCESS_TOKEN_COOKIE}=${token}` },
    })
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get("location")).toBe("http://localhost:3000/dashboard")
  })

  it("blocks non-admin users from /admin and allows ADMIN users", async () => {
    const studentToken = await signAccessToken({
      userId: "usr_1",
      email: "student@vittimul.com",
      name: "Student",
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
    })

    const studentRes = await proxy(
      new NextRequest("http://localhost:3000/admin/users", {
        headers: { Cookie: `${ACCESS_TOKEN_COOKIE}=${studentToken}` },
      })
    )
    expect(studentRes.status).toBe(307)
    expect(studentRes.headers.get("location")).toBe(
      "http://localhost:3000/dashboard"
    )

    const adminToken = await signAccessToken({
      userId: "usr_2",
      email: "admin@vittimul.com",
      name: "Admin",
      role: "ADMIN",
      isActive: true,
      emailVerified: true,
    })

    const adminRes = await proxy(
      new NextRequest("http://localhost:3000/admin/users", {
        headers: { Cookie: `${ACCESS_TOKEN_COOKIE}=${adminToken}` },
      })
    )
    expect(adminRes.status).toBe(200)
  })
})
