import { describe, it, expect, vi, afterEach } from "vitest"
import { NextRequest } from "next/server"
import { getClientIp } from "@/lib/server/rate-limit"
import {
  getMfsMerchantOptions,
  signWebhookPayload,
  verifyWebhookSignature,
} from "@/lib/server/plan-service"
import { hubDb } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"

describe("Security hardening regression tests", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("never falls back to placeholder MFS numbers in production when env vars are unset", () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("MFS_BKASH_NUMBER", "")
    vi.stubEnv("MFS_NAGAD_NUMBER", "")
    vi.stubEnv("MFS_ROCKET_NUMBER", "")

    const options = getMfsMerchantOptions()
    expect(options).toEqual([])
  })

  it("binds webhook HMAC signatures to timestamp and rejects tampered or missing timestamps in prod", () => {
    const rawBody = JSON.stringify({ eventId: "evt_1", orderId: "ord_1" })
    const secret = "test-webhook-secret-minimum-32-characters-long"
    const ts = String(Math.floor(Date.now() / 1000))
    const sig = signWebhookPayload(rawBody, secret, ts)

    expect(verifyWebhookSignature(rawBody, sig, secret, ts)).toBe(true)
    expect(
      verifyWebhookSignature(rawBody, sig, secret, String(Number(ts) + 1))
    ).toBe(false)
    expect(verifyWebhookSignature(rawBody + " ", sig, secret, ts)).toBe(false)

    // In production, unsigned-timestamp legacy headers must be rejected
    vi.stubEnv("NODE_ENV", "production")
    const legacySig = signWebhookPayload(rawBody, secret)
    expect(verifyWebhookSignature(rawBody, legacySig, secret, null)).toBe(false)
    expect(verifyWebhookSignature(rawBody, sig, secret, ts)).toBe(true)
  })

  it("extracts validated client IP without trusting spoofed leftmost X-Forwarded-For or invalid headers", () => {
    const req1 = new NextRequest("http://localhost:3006/api/v1/health", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 203.0.113.55",
      },
    })
    expect(getClientIp(req1)).toBe("203.0.113.55")

    const req2 = new NextRequest("http://localhost:3006/api/v1/health", {
      headers: {
        "cf-connecting-ip": "198.51.100.9",
        "x-forwarded-for": "1.2.3.4",
      },
    })
    expect(getClientIp(req2)).toBe("198.51.100.9")

    const reqBad = new NextRequest("http://localhost:3006/api/v1/health", {
      headers: {
        "x-real-ip": "spoofed;DROP TABLE users",
      },
    })
    expect(getClientIp(reqBad)).toBe("127.0.0.1")
  })

  it("rejects starting an active/non-archived exam through requireArchivedOnly archive practice mode", async () => {
    const state = getPlatformState()
    const publishedExam = state.exams.find((e) => e.status === "PUBLISHED")
    expect(publishedExam).toBeDefined()

    const res = await hubDb.attempts.startForExam(
      "usr_student_demo",
      publishedExam!.id,
      null,
      { allowArchivePractice: true, requireArchivedOnly: true }
    )
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(400)
      expect(res.code).toBe("EXAM_NOT_ARCHIVED")
    }
  })
})
