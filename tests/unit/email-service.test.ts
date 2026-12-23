import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import {
  getEmailProvider,
  sendPasswordResetEmail,
  sendVerificationOtpEmail,
  setEmailProviderOverride,
  type SendEmailInput,
} from "@/lib/server/email-service"

describe("Email delivery service", () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    setEmailProviderOverride(null)
    vi.restoreAllMocks()
  })

  afterEach(() => {
    setEmailProviderOverride(null)
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key]
      }
    }
    Object.assign(process.env, originalEnv)
    vi.unstubAllGlobals()
  })

  it("refuses to fake delivery in production when EMAIL_PROVIDER is unconfigured", async () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = "production"
    delete process.env.EMAIL_PROVIDER
    delete process.env.ALLOW_MOCK_EMAIL

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const provider = getEmailProvider()
    expect(provider.name).toBe("unconfigured")

    const res = await sendVerificationOtpEmail({
      to: "user@example.com",
      name: "Student",
      otp: "123456",
      expiresInSeconds: 600,
    })
    expect(res.delivered).toBe(false)
    expect(res.provider).toBe("unconfigured")
    expect(errSpy).toHaveBeenCalled()
  })

  it("escapes HTML in user names and strips header line breaks", async () => {
    const captured: SendEmailInput[] = []
    setEmailProviderOverride({
      name: "capture",
      async send(input) {
        captured.push(input)
        return { delivered: true, provider: "capture", messageId: "cap_1" }
      },
    })

    const res = await sendVerificationOtpEmail({
      to: "student@example.com\r\nBcc:evil@example.com",
      name: `<script>alert("xss")</script>\r\nInjected`,
      otp: "654321",
      expiresInSeconds: 600,
    })

    expect(res.delivered).toBe(true)
    expect(captured).toHaveLength(1)
    expect(captured[0].to).not.toMatch(/[\r\n]/)
    expect(captured[0].html).not.toContain("<script>")
    expect(captured[0].html).toContain("&lt;script&gt;")
    expect(captured[0].subject).not.toMatch(/[\r\n]/)
    expect(captured[0].html).toContain("654321")
    expect(captured[0].html).toContain("vittimul-logo-email.png")
    expect(captured[0].html).toContain("user-select:all")
    expect(captured[0].html).toContain("#otp=654321")
    expect(captured[0].text).toContain("654321")
  })

  it("rejects recipients containing whitespace or injected headers in Brevo", async () => {
    process.env.EMAIL_PROVIDER = "brevo"
    process.env.BREVO_API_KEY = "test_brevo_key"
    process.env.EMAIL_FROM = "Vittimul MCQ <noreply@example.com>"

    const res = await sendVerificationOtpEmail({
      to: "student@example.com\r\nBcc:evil@example.com",
      otp: "111222",
      expiresInSeconds: 600,
    })
    expect(res.delivered).toBe(false)
    expect(res.error).toContain("Invalid recipient email address")
  })

  it("dispatches emails cleanly through Brevo HTTPS API", async () => {
    process.env.EMAIL_PROVIDER = "brevo"
    process.env.BREVO_API_KEY = "test_brevo_key"
    process.env.EMAIL_FROM = "Vittimul MCQ <noreply@example.com>"

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "brevo_123" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const res = await sendVerificationOtpEmail({
      to: "student@example.com",
      name: "Rahim",
      otp: "998877",
      expiresInSeconds: 600,
    })

    expect(res).toEqual({
      delivered: true,
      provider: "brevo",
      messageId: "brevo_123",
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://api.brevo.com/v3/smtp/email")
    const body = JSON.parse(String(init.body))
    expect(body.sender).toEqual({
      name: "Vittimul MCQ",
      email: "noreply@example.com",
    })
    expect(body.to).toEqual([{ email: "student@example.com" }])
    expect(body.htmlContent).toContain("998877")
  })

  it("dispatches emails cleanly through Resend HTTPS API", async () => {
    process.env.EMAIL_PROVIDER = "resend"
    process.env.RESEND_API_KEY = "re_test_key"
    process.env.EMAIL_FROM = "Vittimul MCQ <noreply@vittimul.com>"

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "resend_456" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const res = await sendPasswordResetEmail({
      to: "student@example.com",
      name: "Karim",
      resetUrl: "https://vittimul.com/reset-password/abc123",
      expiresInSeconds: 1800,
    })

    expect(res).toEqual({
      delivered: true,
      provider: "resend",
      messageId: "resend_456",
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://api.resend.com/emails")
    const body = JSON.parse(String(init.body))
    expect(body.from).toBe('"Vittimul MCQ" <noreply@vittimul.com>')
    expect(body.html).toContain("https://vittimul.com/reset-password/abc123")
    expect(body.html).toContain("vittimul-logo-email.png")
    expect(body.html).toContain("user-select:all")
    expect(body.html).toContain("Password Reset")
  })

  it("rejects non-http(s) password reset URLs", async () => {
    const res = await sendPasswordResetEmail({
      to: "student@example.com",
      name: "Karim",
      resetUrl: "javascript:alert(1)",
      expiresInSeconds: 1800,
    })
    expect(res.delivered).toBe(false)
    expect(res.error).toContain("Invalid password reset URL")
  })

  it("fails closed when SMTP credentials are missing", async () => {
    process.env.EMAIL_PROVIDER = "smtp"
    delete process.env.SMTP_HOST
    delete process.env.SMTP_USER
    delete process.env.SMTP_PASS

    const res = await sendVerificationOtpEmail({
      to: "student@example.com",
      otp: "112233",
      expiresInSeconds: 600,
    })
    expect(res.delivered).toBe(false)
    expect(res.provider).toBe("smtp")
  })
})
