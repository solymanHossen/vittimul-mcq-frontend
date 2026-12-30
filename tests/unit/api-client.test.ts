// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import api, { ApiError, refreshAuthSession } from "@/lib/api"

describe("API client silent 401 refresh & single-flight mutex", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("transparently refreshes an expired session on 401 and replays the original request once", async () => {
    let callCount = 0
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input)
        callCount += 1
        if (url.endsWith("/api/v1/auth/refresh")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { user: { id: "u1", email: "a@b.com", role: "STUDENT" } },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        }
        if (callCount === 1) {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Unauthorized",
              code: "UNAUTHORIZED",
            }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          )
        }
        return new Response(
          JSON.stringify({ success: true, data: { items: [1, 2, 3] } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      })

    const res = await api.get<{ items: number[] }>("/exams")
    expect(res.data.items).toEqual([1, 2, 3])
    expect(fetchSpy).toHaveBeenCalledTimes(3)
    expect(String(fetchSpy.mock.calls[1]?.[0])).toBe("/api/v1/auth/refresh")
  })

  it("coalesces concurrent 401s into a single POST /api/v1/auth/refresh call", async () => {
    let refreshCalls = 0
    const retried = new Set<string>()

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith("/api/v1/auth/refresh")) {
        refreshCalls += 1
        await new Promise((r) => setTimeout(r, 20))
        return new Response(
          JSON.stringify({
            success: true,
            data: { user: { id: "u1", email: "a@b.com", role: "STUDENT" } },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      }
      if (!retried.has(url)) {
        retried.add(url)
        return new Response(
          JSON.stringify({ success: false, message: "Expired" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      }
      return new Response(
        JSON.stringify({ success: true, data: { ok: true, url } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    })

    const [a, b, c] = await Promise.all([
      api.get<{ ok: boolean }>("/exams"),
      api.get<{ ok: boolean }>("/reviews"),
      api.get<{ ok: boolean }>("/curriculum"),
    ])

    expect(a.data.ok).toBe(true)
    expect(b.data.ok).toBe(true)
    expect(c.data.ok).toBe(true)
    expect(refreshCalls).toBe(1)
  })

  it("never triggers silent refresh loops on /auth/login or when refresh fails", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            message: "Invalid credentials",
            code: "INVALID_CREDENTIALS",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      )

    await expect(
      api.post("/auth/login", { email: "a@b.com", password: "wrong" })
    ).rejects.toBeInstanceOf(ApiError)
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    const user = await refreshAuthSession()
    expect(user).toBeNull()
  })
})
