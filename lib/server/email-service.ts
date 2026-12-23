import "server-only"
import nodemailer from "nodemailer"

export interface SendEmailInput {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

export interface EmailDispatchResult {
  delivered: boolean
  provider: string
  messageId?: string
  error?: string
}

export interface EmailProviderAdapter {
  readonly name: string
  send(input: SendEmailInput): Promise<EmailDispatchResult>
}

interface ParsedSender {
  name: string
  email: string
  formatted: string
}

const DEFAULT_FROM_NAME = "Vittimul MCQ"
const EMAIL_ADDRESS_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim()
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function maskEmail(email: string): string {
  const clean = stripHeaderBreaks(email)
  const at = clean.indexOf("@")
  if (at <= 0) return "***"
  const local = clean.slice(0, at)
  const domain = clean.slice(at + 1)
  return `${local[0]}***@${domain}`
}

function parseSender(): ParsedSender | null {
  const rawFrom = stripHeaderBreaks(process.env.EMAIL_FROM ?? "")
  const fallbackName = stripHeaderBreaks(
    process.env.EMAIL_FROM_NAME ?? DEFAULT_FROM_NAME
  )
    .replace(/["<>]/g, "")
    .trim()

  if (rawFrom) {
    const angleMatch = rawFrom.match(/^(.*)<([^<>]+)>$/)
    if (angleMatch) {
      const parsedName = angleMatch[1]
        .trim()
        .replace(/^["']|["']$/g, "")
        .replace(/["<>]/g, "")
      const parsedEmail = angleMatch[2].trim().toLowerCase()
      if (!EMAIL_ADDRESS_RE.test(parsedEmail)) return null
      const name = parsedName || fallbackName || DEFAULT_FROM_NAME
      return { name, email: parsedEmail, formatted: `"${name}" <${parsedEmail}>` }
    }

    const bare = rawFrom.toLowerCase()
    if (EMAIL_ADDRESS_RE.test(bare)) {
      const name = fallbackName || DEFAULT_FROM_NAME
      return { name, email: bare, formatted: `"${name}" <${bare}>` }
    }
    return null
  }

  // Convenience fallback: when using SMTP without an explicit EMAIL_FROM, reuse SMTP_USER if it is an email address.
  const smtpUser = stripHeaderBreaks(process.env.SMTP_USER ?? "").toLowerCase()
  if (EMAIL_ADDRESS_RE.test(smtpUser)) {
    const name = fallbackName || DEFAULT_FROM_NAME
    return { name, email: smtpUser, formatted: `"${name}" <${smtpUser}>` }
  }

  return null
}

function resolveReplyTo(inputReplyTo?: string): string | undefined {
  const candidate = stripHeaderBreaks(
    inputReplyTo ?? process.env.EMAIL_REPLY_TO ?? ""
  ).toLowerCase()
  return EMAIL_ADDRESS_RE.test(candidate) ? candidate : undefined
}

function safeHttpUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

function wrapEmailLayout(params: {
  preheader: string
  headingEn: string
  headingBn: string
  bodyHtml: string
  footerNote: string
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.headingEn)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:'Open Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(params.preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#001e4f 0%,#0284c7 100%);padding:24px 32px;text-align:left;">
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;line-height:1.2;">
                Vittimul <span style="color:#bae6fd;">MCQ</span>
              </div>
              <div style="font-size:12px;color:#dbeafe;margin-top:4px;font-weight:600;">
                ভিত্তিমূল — Live MCQ &amp; Exam Preparation
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 6px;font-size:22px;font-weight:800;color:#0f172a;line-height:1.3;">
                ${escapeHtml(params.headingEn)}
              </h1>
              <p style="margin:0 0 20px;font-size:14px;font-weight:600;color:#475569;">
                ${escapeHtml(params.headingBn)}
              </p>
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">
              ${escapeHtml(params.footerNote)}
              <br />
              © ${new Date().getFullYear()} Vittimul MCQ. This is an automated security email — please do not reply directly.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

class MockEmailProvider implements EmailProviderAdapter {
  readonly name = "mock"

  async send(input: SendEmailInput): Promise<EmailDispatchResult> {
    if (process.env.NODE_ENV === "development") {
      console.info(
        `[EMAIL:${this.name}] Dispatched "${stripHeaderBreaks(input.subject)}" to ${maskEmail(input.to)}`
      )
    }
    return {
      delivered: true,
      provider: this.name,
      messageId: `mock_email_${Date.now()}`,
    }
  }
}

class SmtpEmailProvider implements EmailProviderAdapter {
  readonly name = "smtp"

  async send(input: SendEmailInput): Promise<EmailDispatchResult> {
    const host = stripHeaderBreaks(process.env.SMTP_HOST ?? "")
    const user = stripHeaderBreaks(process.env.SMTP_USER ?? "")
    const pass = process.env.SMTP_PASS ?? ""
    const rawPort = Number(process.env.SMTP_PORT ?? "465")
    const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 465
    const secureEnv = (process.env.SMTP_SECURE ?? "").trim().toLowerCase()
    const secure = secureEnv ? secureEnv === "true" : port === 465
    const sender = parseSender()

    if (!host || !user || !pass || !sender) {
      return {
        delivered: false,
        provider: this.name,
        error:
          "SMTP_HOST, SMTP_USER, SMTP_PASS, and a valid EMAIL_FROM are required for SMTP delivery.",
      }
    }

    const to = stripHeaderBreaks(input.to).toLowerCase()
    if (!EMAIL_ADDRESS_RE.test(to)) {
      return {
        delivered: false,
        provider: this.name,
        error: "Invalid recipient email address.",
      }
    }

    const replyTo = resolveReplyTo(input.replyTo)
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      pool: false,
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 10_000,
    })

    try {
      const info = await transporter.sendMail({
        from: sender.formatted,
        to,
        subject: stripHeaderBreaks(input.subject),
        text: input.text,
        html: input.html,
        ...(replyTo ? { replyTo } : {}),
      })
      return {
        delivered: true,
        provider: this.name,
        messageId: info.messageId,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "SMTP delivery failed",
      }
    } finally {
      transporter.close()
    }
  }
}

class BrevoEmailProvider implements EmailProviderAdapter {
  readonly name = "brevo"

  async send(input: SendEmailInput): Promise<EmailDispatchResult> {
    const apiKey = process.env.BREVO_API_KEY?.trim()
    const sender = parseSender()
    if (!apiKey || !sender) {
      return {
        delivered: false,
        provider: this.name,
        error:
          "BREVO_API_KEY and a valid EMAIL_FROM are required for Brevo delivery.",
      }
    }

    const to = stripHeaderBreaks(input.to).toLowerCase()
    if (!EMAIL_ADDRESS_RE.test(to)) {
      return {
        delivered: false,
        provider: this.name,
        error: "Invalid recipient email address.",
      }
    }

    const replyTo = resolveReplyTo(input.replyTo)
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: sender.name, email: sender.email },
          to: [{ email: to }],
          subject: stripHeaderBreaks(input.subject),
          htmlContent: input.html,
          textContent: input.text,
          ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      })

      if (!res.ok) {
        return {
          delivered: false,
          provider: this.name,
          error: `Brevo returned HTTP ${res.status}`,
        }
      }

      const data = (await res.json().catch(() => ({}))) as {
        messageId?: string
      }
      return {
        delivered: true,
        provider: this.name,
        messageId: data.messageId ?? `brevo_${Date.now()}`,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "Brevo delivery failed",
      }
    }
  }
}

class ResendEmailProvider implements EmailProviderAdapter {
  readonly name = "resend"

  async send(input: SendEmailInput): Promise<EmailDispatchResult> {
    const apiKey = process.env.RESEND_API_KEY?.trim()
    const sender = parseSender()
    if (!apiKey || !sender) {
      return {
        delivered: false,
        provider: this.name,
        error:
          "RESEND_API_KEY and a valid EMAIL_FROM are required for Resend delivery.",
      }
    }

    const to = stripHeaderBreaks(input.to).toLowerCase()
    if (!EMAIL_ADDRESS_RE.test(to)) {
      return {
        delivered: false,
        provider: this.name,
        error: "Invalid recipient email address.",
      }
    }

    const replyTo = resolveReplyTo(input.replyTo)
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: sender.formatted,
          to: [to],
          subject: stripHeaderBreaks(input.subject),
          html: input.html,
          text: input.text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      })

      if (!res.ok) {
        return {
          delivered: false,
          provider: this.name,
          error: `Resend returned HTTP ${res.status}`,
        }
      }

      const data = (await res.json().catch(() => ({}))) as { id?: string }
      return {
        delivered: true,
        provider: this.name,
        messageId: data.id ?? `resend_${Date.now()}`,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "Resend delivery failed",
      }
    }
  }
}

let customEmailProviderOverride: EmailProviderAdapter | null = null

export function setEmailProviderOverride(
  adapter: EmailProviderAdapter | null
): void {
  customEmailProviderOverride = adapter
}

export function getEmailProvider(): EmailProviderAdapter {
  if (customEmailProviderOverride) return customEmailProviderOverride

  const configured = (process.env.EMAIL_PROVIDER ?? "").trim().toLowerCase()
  if (configured === "smtp") return new SmtpEmailProvider()
  if (configured === "brevo") return new BrevoEmailProvider()
  if (configured === "resend") return new ResendEmailProvider()

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_MOCK_EMAIL !== "true"
  ) {
    return {
      name: "unconfigured",
      async send(): Promise<EmailDispatchResult> {
        console.error(
          "[EMAIL_PROVIDER] EMAIL_PROVIDER is not configured for production; refusing to fake email delivery."
        )
        return {
          delivered: false,
          provider: "unconfigured",
          error: "Email gateway is not configured in production.",
        }
      },
    }
  }

  return new MockEmailProvider()
}

export async function sendEmail(
  input: SendEmailInput
): Promise<EmailDispatchResult> {
  return getEmailProvider().send({
    ...input,
    to: stripHeaderBreaks(input.to).toLowerCase(),
    subject: stripHeaderBreaks(input.subject),
    ...(input.replyTo ? { replyTo: stripHeaderBreaks(input.replyTo).toLowerCase() } : {}),
  })
}

export async function sendVerificationOtpEmail(params: {
  to: string
  name?: string | null
  otp: string
  expiresInSeconds: number
}): Promise<EmailDispatchResult> {
  const minutes = Math.max(1, Math.round(params.expiresInSeconds / 60))
  const safeName = stripHeaderBreaks(params.name?.trim() || "")
  const greetingEn = safeName ? `Hi ${safeName},` : "Hello,"
  const greetingBn = safeName ? `প্রিয় ${safeName},` : "প্রিয় শিক্ষার্থী,"
  const otp = stripHeaderBreaks(params.otp)

  const html = wrapEmailLayout({
    preheader: `Your Vittimul MCQ verification code is ${otp}. Valid for ${minutes} minutes.`,
    headingEn: "Verify your email address",
    headingBn: "আপনার ইমেইল যাচাই করুন",
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#334155;">
        ${escapeHtml(greetingEn)} use the 6-digit verification code below to activate your Vittimul MCQ account.
      </p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
        ${escapeHtml(greetingBn)} আপনার ভিত্তিমূল অ্যাকাউন্টটি চালু করতে নিচের ৬-সংখ্যার কোডটি ব্যবহার করুন।
      </p>
      <div style="margin:0 0 24px;padding:20px;background-color:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0369a1;margin-bottom:8px;">
          Verification Code / ভেরিফিকেশন কোড
        </div>
        <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:0.24em;color:#001e4f;padding-left:0.24em;">
          ${escapeHtml(otp)}
        </div>
      </div>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569;">
        This code expires in <strong>${minutes} minutes</strong>. Never share this code with anyone.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">
        এই কোডটি <strong>${minutes} মিনিট</strong> কার্যকর থাকবে। কারও সাথে এই কোডটি শেয়ার করবেন না।
      </p>`,
    footerNote:
      "If you did not create a Vittimul MCQ account, you can safely ignore this email.",
  })

  const text = [
    "Vittimul MCQ — Email Verification",
    "",
    `${greetingEn} your 6-digit verification code is: ${otp}`,
    `It expires in ${minutes} minutes. Never share this code with anyone.`,
    "",
    `${greetingBn} আপনার ভেরিফিকেশন কোড: ${otp} (${minutes} মিনিট কার্যকর থাকবে)।`,
    "",
    "If you did not create a Vittimul MCQ account, please ignore this email.",
  ].join("\n")

  return sendEmail({
    to: params.to,
    subject: `${otp} is your Vittimul MCQ verification code`,
    html,
    text,
  })
}

export async function sendPasswordResetEmail(params: {
  to: string
  name?: string | null
  resetUrl: string
  expiresInSeconds: number
}): Promise<EmailDispatchResult> {
  const safeUrl = safeHttpUrl(params.resetUrl)
  if (!safeUrl) {
    return {
      delivered: false,
      provider: getEmailProvider().name,
      error: "Invalid password reset URL.",
    }
  }

  const minutes = Math.max(1, Math.round(params.expiresInSeconds / 60))
  const safeName = stripHeaderBreaks(params.name?.trim() || "")
  const greetingEn = safeName ? `Hi ${safeName},` : "Hello,"
  const greetingBn = safeName ? `প্রিয় ${safeName},` : "প্রিয় শিক্ষার্থী,"

  const html = wrapEmailLayout({
    preheader: `Reset your Vittimul MCQ password. This link expires in ${minutes} minutes.`,
    headingEn: "Reset your password",
    headingBn: "আপনার পাসওয়ার্ড রিসেট করুন",
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#334155;">
        ${escapeHtml(greetingEn)} we received a request to reset your Vittimul MCQ password. Click the button below to choose a new password.
      </p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
        ${escapeHtml(greetingBn)} নতুন পাসওয়ার্ড সেট করতে নিচের বাটনে ক্লিক করুন।
      </p>
      <div style="margin:0 0 24px;text-align:center;">
        <a href="${escapeHtml(safeUrl)}" style="display:inline-block;padding:14px 28px;background-color:#0284c7;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;border-radius:10px;">
          Reset Password / পাসওয়ার্ড রিসেট
        </a>
      </div>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569;">
        This link expires in <strong>${minutes} minutes</strong> and can only be used once.
      </p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;word-break:break-all;">
        If the button does not work, copy and paste this link into your browser:<br />
        <a href="${escapeHtml(safeUrl)}" style="color:#0284c7;">${escapeHtml(safeUrl)}</a>
      </p>`,
    footerNote:
      "If you did not request a password reset, no action is needed — your password remains unchanged.",
  })

  const text = [
    "Vittimul MCQ — Password Reset",
    "",
    `${greetingEn} use this link to reset your password (expires in ${minutes} minutes):`,
    safeUrl,
    "",
    `${greetingBn} পাসওয়ার্ড রিসেট করতে উপরের লিংকে যান (${minutes} মিনিট কার্যকর থাকবে)।`,
    "",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n")

  return sendEmail({
    to: params.to,
    subject: "Reset your Vittimul MCQ password",
    html,
    text,
  })
}
