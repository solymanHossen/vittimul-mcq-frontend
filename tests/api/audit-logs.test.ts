import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { GET as auditLogsGet } from "@/app/api/v1/audit-logs/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { db } from "@/lib/server/db"
import { recordAuditEvent } from "@/lib/server/audit"
import { resetRateLimiter } from "@/lib/server/rate-limit"

async function loginAs(email: string, password: string): Promise<string> {
  const res = await loginPost(
    new NextRequest("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  )
  return (await res.json()).data.accessToken as string
}

describe("Security Audit Log System & Admin RBAC", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
  })

  it("denies unauthenticated (401) and non-admin (403) access and records CRITICAL audit events", async () => {
    const unauth = await auditLogsGet(
      new NextRequest("http://localhost:3000/api/v1/audit-logs")
    )
    expect(unauth.status).toBe(401)

    const studentToken = await loginAs("student@vittimul.com", "Student123!")
    const forbidden = await auditLogsGet(
      new NextRequest("http://localhost:3000/api/v1/audit-logs", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(forbidden.status).toBe(403)
    expect((await forbidden.json()).code).toBe("FORBIDDEN")

    // Admin can inspect audit logs and see the CRITICAL forbidden attempt
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")
    const adminRes = await auditLogsGet(
      new NextRequest(
        "http://localhost:3000/api/v1/audit-logs?action=AUTH_FORBIDDEN_ACCESS&severity=CRITICAL",
        { headers: { Authorization: `Bearer ${adminToken}` } }
      )
    )
    expect(adminRes.status).toBe(200)
    const body = await adminRes.json()
    expect(body.data.items.length).toBeGreaterThanOrEqual(1)
    expect(body.data.items[0].actorEmail).toBe("student@vittimul.com")
    expect(body.data.items[0].severity).toBe("CRITICAL")
  })

  it("strictly redacts secrets, passwords, tokens, and OTPs in audit metadata", async () => {
    const entry = await recordAuditEvent({
      action: "AUTH_LOGIN_FAILED",
      severity: "WARN",
      actorEmail: "victim@vittimul.com",
      metadata: {
        password: "PlaintextPassword123!",
        accessToken: "jwt.secret.token",
        otp: "999888",
        nested: {
          clientSecret: "super-secret",
          safeField: "kept-intact",
        },
        reason: "INVALID_CREDENTIALS",
      },
    })

    expect(entry.metadata.password).toBe("[REDACTED]")
    expect(entry.metadata.accessToken).toBe("[REDACTED]")
    expect(entry.metadata.otp).toBe("[REDACTED]")
    expect((entry.metadata.nested as Record<string, unknown>).clientSecret).toBe(
      "[REDACTED]"
    )
    expect((entry.metadata.nested as Record<string, unknown>).safeField).toBe(
      "kept-intact"
    )
    expect(entry.metadata.reason).toBe("INVALID_CREDENTIALS")
  })

  it("validates query parameters on GET /api/v1/audit-logs", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")

    const invalidLimit = await auditLogsGet(
      new NextRequest("http://localhost:3000/api/v1/audit-logs?limit=500", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    )
    expect(invalidLimit.status).toBe(400)
    expect((await invalidLimit.json()).code).toBe("VALIDATION_ERROR")

    const invalidSeverity = await auditLogsGet(
      new NextRequest(
        "http://localhost:3000/api/v1/audit-logs?severity=UNKNOWN",
        { headers: { Authorization: `Bearer ${adminToken}` } }
      )
    )
    expect(invalidSeverity.status).toBe(400)
  })
})
