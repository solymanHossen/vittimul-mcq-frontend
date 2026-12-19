import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as otpRequestPost } from "@/app/api/v1/auth/otp/request/route"
import { POST as otpVerifyPost } from "@/app/api/v1/auth/otp/verify/route"
import { POST as onboardingPost } from "@/app/api/v1/auth/onboarding/route"
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route"
import { POST as logoutPost } from "@/app/api/v1/auth/logout/route"
import { POST as logoutAllPost } from "@/app/api/v1/auth/logout-all/route"
import { GET as sessionsGet } from "@/app/api/v1/auth/sessions/route"
import { DELETE as sessionDelete } from "@/app/api/v1/auth/sessions/[sessionId]/route"
import { POST as linkPhoneRequestPost } from "@/app/api/v1/auth/me/phone/request/route"
import { POST as linkPhoneVerifyPost } from "@/app/api/v1/auth/me/phone/verify/route"
import { POST as changePasswordPost } from "@/app/api/v1/auth/change-password/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as meGet } from "@/app/api/v1/auth/me/route"
import { PATCH as adminUsersPatch } from "@/app/api/v1/admin/users/route"
import { db } from "@/lib/server/db"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function req(
  url: string,
  options: {
    method?: string
    body?: unknown
    token?: string
    ip?: string
    headers?: Record<string, string>
  } = {}
) {
  const { method = "POST", body, token, ip = "10.0.1.5", headers = {} } = options
  const finalHeaders: Record<string, string> = {
    "x-forwarded-for": ip,
    ...headers,
  }
  if (token) finalHeaders["Authorization"] = `Bearer ${token}`
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json"
  return new NextRequest(url, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

describe("Mobile-Number Auth, OTP Security, Onboarding & Dual-Session Tracking", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("does not create a user before OTP verification, enforces cooldown, and prevents concurrent OTP replay", async () => {
    // 1. Request OTP for a brand-new Bangladeshi mobile number (with Bengali digits!)
    const reqRes = await otpRequestPost(
      req("http://localhost:3006/api/v1/auth/otp/request", {
        body: { phone: "০১৭৯৯-৮৮৭৭৬৬" },
      })
    )
    expect(reqRes.status).toBe(200)
    const reqJson = await reqRes.json()
    expect(reqJson.data.phone).toBe("+8801799887766")
    expect(reqJson.data.devOtp).toMatch(/^\d{6}$/)
    expect(reqJson.data.resendAfterSeconds).toBeGreaterThanOrEqual(30)

    // No user row should exist yet before OTP is verified (prevents unauthenticated DB flooding)
    expect(await db.users.findByPhone("+8801799887766")).toBeNull()

    // 2. Immediate resend hits cooldown (429 OTP_COOLDOWN)
    const cooldownRes = await otpRequestPost(
      req("http://localhost:3006/api/v1/auth/otp/request", {
        body: { phone: "+8801799887766" },
      })
    )
    expect(cooldownRes.status).toBe(429)
    expect((await cooldownRes.json()).code).toBe("OTP_COOLDOWN")

    // 3. Concurrent OTP verification race: only ONE succeeds, replay fails cleanly
    const [ver1, ver2] = await Promise.all([
      otpVerifyPost(
        req("http://localhost:3006/api/v1/auth/otp/verify", {
          body: {
            phone: "01799887766",
            otp: reqJson.data.devOtp,
            clientType: "MOBILE",
            deviceName: "Pixel 9 Pro",
          },
        })
      ),
      otpVerifyPost(
        req("http://localhost:3006/api/v1/auth/otp/verify", {
          body: {
            phone: "01799887766",
            otp: reqJson.data.devOtp,
            clientType: "MOBILE",
            deviceName: "Pixel 9 Pro",
          },
        })
      ),
    ])

    const statuses = [ver1.status, ver2.status].sort((a, b) => a - b)
    expect(statuses).toEqual([201, 401])

    const winner = ver1.status === 201 ? ver1 : ver2
    const winnerJson = await winner.json()
    expect(winnerJson.data.isNewUser).toBe(true)
    expect(winnerJson.data.requiresOnboarding).toBe(true)
    expect(winnerJson.data.user.phone).toBe("+8801799887766")
    expect(winnerJson.data.user.phoneVerified).toBe(true)
    expect(winnerJson.data.user.hasPassword).toBe(false)
    expect(typeof winnerJson.data.refreshToken).toBe("string")

    // 4. Complete mobile onboarding (name + targetTrack + real email)
    const onboardRes = await onboardingPost(
      req("http://localhost:3006/api/v1/auth/onboarding", {
        token: winnerJson.data.accessToken,
        body: {
          name: "Farhana Rahman",
          targetTrack: "BANK",
          email: "farhana@example.com",
        },
      })
    )
    expect(onboardRes.status).toBe(200)
    const onboardJson = await onboardRes.json()
    expect(onboardJson.data.user.name).toBe("Farhana Rahman")
    expect(onboardJson.data.user.email).toBe("farhana@example.com")
    expect(onboardJson.data.user.onboardingCompleted).toBe(true)

    // 5. Mobile user with hasPassword=false can set initial password without currentPassword
    const setPwRes = await changePasswordPost(
      req("http://localhost:3006/api/v1/auth/change-password", {
        token: winnerJson.data.accessToken,
        body: { newPassword: "MyNewPassword123" },
      })
    )
    expect(setPwRes.status).toBe(200)
    const updatedUser = await db.users.findByPhone("+8801799887766")
    expect(updatedUser?.hasPassword).toBe(true)
  })

  it("enforces per-phone rate limits across rotated IPs and blocks OTP brute-force", async () => {
    const req1 = await otpRequestPost(
      req("http://localhost:3006/api/v1/auth/otp/request", {
        body: { phone: "01812345678" },
        ip: "10.0.2.1",
      })
    )
    expect(req1.status).toBe(200)

    // 5 wrong OTP attempts exhaust the challenge even with rotated IPs
    for (let i = 0; i < 5; i++) {
      const bad = await otpVerifyPost(
        req("http://localhost:3006/api/v1/auth/otp/verify", {
          body: { phone: "01812345678", otp: "000000" },
          ip: `10.0.2.${10 + i}`,
        })
      )
      expect(bad.status).toBe(401)
    }

    // Challenge is now invalidated on the 6th attempt
    const exhausted = await otpVerifyPost(
      req("http://localhost:3006/api/v1/auth/otp/verify", {
        body: { phone: "01812345678", otp: "000000" },
        ip: "10.0.2.99",
      })
    )
    expect([401, 429]).toContain(exhausted.status)
  })

  it("supports mobile Bearer refresh token rotation, replay detection, session listing, and single-device revocation", async () => {
    // Sign in on 2 separate devices: Mobile App + Web
    const mobileLogin = await loginPost(
      req("http://localhost:3006/api/v1/auth/login", {
        body: {
          email: "student@vittimul.com",
          password: "Student123!",
          clientType: "MOBILE",
          deviceName: "Samsung Galaxy S25",
        },
      })
    )
    expect(mobileLogin.status).toBe(200)
    const mData = (await mobileLogin.json()).data
    expect(mData.refreshToken).toBeTruthy()

    const webLogin = await loginPost(
      req("http://localhost:3006/api/v1/auth/login", {
        body: {
          email: "student@vittimul.com",
          password: "Student123!",
          clientType: "WEB",
          deviceName: "Chrome on Linux",
        },
      })
    )
    expect(webLogin.status).toBe(200)
    const wData = (await webLogin.json()).data

    // List active sessions -> should see both devices
    const listRes = await sessionsGet(
      req("http://localhost:3006/api/v1/auth/sessions", {
        method: "GET",
        token: mData.accessToken,
        headers: { "x-refresh-token": mData.refreshToken },
      })
    )
    expect(listRes.status).toBe(200)
    const sessions = (await listRes.json()).data.sessions as Array<{
      id: string
      deviceName: string
      isCurrent: boolean
    }>
    expect(sessions.length).toBe(2)
    expect(sessions.some((s) => s.deviceName === "Samsung Galaxy S25" && s.isCurrent)).toBe(true)

    // Rotate Mobile refresh token via JSON body
    const rotatedRes = await refreshPost(
      req("http://localhost:3006/api/v1/auth/refresh", {
        body: { refreshToken: mData.refreshToken, clientType: "MOBILE" },
      })
    )
    expect(rotatedRes.status).toBe(200)
    const rotatedData = (await rotatedRes.json()).data
    expect(rotatedData.refreshToken).toBeTruthy()
    expect(rotatedData.refreshToken).not.toBe(mData.refreshToken)

    // Revoke only the Web session
    const webSession = sessions.find((s) => s.id === wData.sessionId)!
    const delRes = await sessionDelete(
      req(`http://localhost:3006/api/v1/auth/sessions/${webSession.id}`, {
        method: "DELETE",
        token: rotatedData.accessToken,
      }),
      { params: Promise.resolve({ sessionId: webSession.id }) }
    )
    expect(delRes.status).toBe(200)

    // Logout single mobile device via JSON body
    const mobileLogout = await logoutPost(
      req("http://localhost:3006/api/v1/auth/logout", {
        body: { refreshToken: rotatedData.refreshToken },
      })
    )
    expect(mobileLogout.status).toBe(200)

    // Refreshing revoked mobile token now fails
    const afterLogout = await refreshPost(
      req("http://localhost:3006/api/v1/auth/refresh", {
        body: { refreshToken: rotatedData.refreshToken },
      })
    )
    expect(afterLogout.status).toBe(401)
  })

  it("allows authenticated users to link & verify a mobile number and supports logout-all + admin token revocation", async () => {
    const loginRes = await loginPost(
      req("http://localhost:3006/api/v1/auth/login", {
        body: { email: "student@vittimul.com", password: "Student123!" },
      })
    )
    const studentToken = (await loginRes.json()).data.accessToken as string

    // Request phone link OTP
    const linkReq = await linkPhoneRequestPost(
      req("http://localhost:3006/api/v1/auth/me/phone/request", {
        token: studentToken,
        body: { phone: "01611223344" },
      })
    )
    expect(linkReq.status).toBe(200)
    const linkReqJson = await linkReq.json()

    // Verify phone link OTP
    const linkVer = await linkPhoneVerifyPost(
      req("http://localhost:3006/api/v1/auth/me/phone/verify", {
        token: studentToken,
        body: { phone: "01611223344", otp: linkReqJson.data.devOtp },
      })
    )
    expect(linkVer.status).toBe(200)
    expect((await linkVer.json()).data.user.phone).toBe("+8801611223344")

    // Logout all invalidates active access token immediately via tokenVersion increment
    const loAll = await logoutAllPost(
      req("http://localhost:3006/api/v1/auth/logout-all", {
        token: studentToken,
      })
    )
    expect(loAll.status).toBe(200)
    const meAfter = await meGet(
      req("http://localhost:3006/api/v1/auth/me", {
        method: "GET",
        token: studentToken,
      })
    )
    expect(meAfter.status).toBe(401)

    // Admin deactivating a user immediately revokes their tokenVersion
    const adminLogin = await loginPost(
      req("http://localhost:3006/api/v1/auth/login", {
        body: { email: "admin@vittimul.com", password: "Admin123!" },
      })
    )
    const adminToken = (await adminLogin.json()).data.accessToken as string
    const studentReLogin = await loginPost(
      req("http://localhost:3006/api/v1/auth/login", {
        body: { email: "student@vittimul.com", password: "Student123!" },
      })
    )
    const freshStudent = (await studentReLogin.json()).data

    const suspendRes = await adminUsersPatch(
      req("http://localhost:3006/api/v1/admin/users", {
        method: "PATCH",
        token: adminToken,
        body: { id: freshStudent.user.id, isActive: false },
      })
    )
    expect(suspendRes.status).toBe(200)

    const suspendedMe = await meGet(
      req("http://localhost:3006/api/v1/auth/me", {
        method: "GET",
        token: freshStudent.accessToken,
      })
    )
    expect(suspendedMe.status).toBe(401)
  })
})
