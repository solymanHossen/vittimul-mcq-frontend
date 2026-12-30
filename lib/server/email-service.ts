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

export function resolveAppBaseUrl(): string {
  const candidate = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://vittimul.com"
  ).replace(/\/+$/, "")
  return safeHttpUrl(candidate)?.replace(/\/+$/, "") || "https://vittimul.com"
}

function wrapEmailLayout(params: {
  preheader: string
  eyebrow: string
  headingEn: string
  headingBn: string
  bodyHtml: string
  footerNoteEn: string
  footerNoteBn: string
}): string {
  const appBaseUrl = resolveAppBaseUrl()
  const logoUrl = `${appBaseUrl}/images/vittimul-logo-email.png`
  const displayHost = (() => {
    try {
      return new URL(appBaseUrl).host
    } catch {
      return "vittimul.com"
    }
  })()

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light only" />
  <title>${escapeHtml(params.headingEn)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:'Open Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(params.preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.05);">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#001e4f 0%,#0284c7 60%,#38bdf8 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td align="center" style="padding:26px 32px 20px;background-color:#ffffff;border-bottom:1px solid #f1f5f9;">
              <a href="${escapeHtml(appBaseUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;text-decoration:none;">
                <img src="${escapeHtml(logoUrl)}" width="176" height="67" alt="Vittimul MCQ" style="display:block;border:0;outline:none;text-decoration:none;width:176px;max-width:100%;height:auto;margin:0 auto;font-size:20px;font-weight:800;color:#001e4f;" />
              </a>
              <div style="margin-top:6px;font-size:12px;font-weight:600;color:#64748b;letter-spacing:0.01em;">
                ভিত্তিমূল — Live MCQ &amp; Exam Preparation
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 32px;">
              <div style="margin:0 0 14px;text-align:center;">
                <span style="display:inline-block;padding:5px 12px;background-color:#f0f9ff;border:1px solid #bae6fd;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0369a1;">
                  ${escapeHtml(params.eyebrow)}
                </span>
              </div>
              <h1 style="margin:0 0 6px;font-size:23px;font-weight:800;color:#0f172a;line-height:1.3;text-align:center;">
                ${escapeHtml(params.headingEn)}
              </h1>
              <p style="margin:0 0 22px;font-size:14px;font-weight:600;color:#475569;text-align:center;">
                ${escapeHtml(params.headingBn)}
              </p>
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;text-align:center;">
              <p style="margin:0 0 4px;">${escapeHtml(params.footerNoteEn)}</p>
              <p style="margin:0 0 12px;color:#94a3b8;">${escapeHtml(params.footerNoteBn)}</p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                © ${new Date().getFullYear()} <a href="${escapeHtml(appBaseUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0284c7;text-decoration:none;font-weight:600;">Vittimul MCQ</a> (${escapeHtml(displayHost)}) · Automated security email
              </p>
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
  const cleanTo = stripHeaderBreaks(params.to).toLowerCase()
  const appBaseUrl = resolveAppBaseUrl()
  // Put OTP inside URL hash fragment so browsers auto-fill & copy it without ever sending the code to HTTP server logs or Referer headers.
  const verifyWithCopyUrl = `${appBaseUrl}/verify-email?email=${encodeURIComponent(cleanTo)}#otp=${encodeURIComponent(otp)}`

  const html = wrapEmailLayout({
    preheader: `Your Vittimul MCQ verification code is ${otp}. Valid for ${minutes} minutes.`,
    eyebrow: "Email Verification • ইমেইল যাচাই",
    headingEn: "Verify your email address",
    headingBn: "আপনার ইমেইল যাচাই করুন",
    bodyHtml: `
      <p style="margin:0 0 10px;font-size:15px;line-height:1.6;color:#334155;text-align:center;">
        ${escapeHtml(greetingEn)} use the 6-digit code below to activate your Vittimul MCQ account.
      </p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;text-align:center;">
        ${escapeHtml(greetingBn)} আপনার ভিত্তিমূল অ্যাকাউন্টটি চালু করতে নিচের ৬-সংখ্যার কোডটি ব্যবহার করুন।
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background-color:#f0f9ff;border:1.5px solid #bae6fd;border-radius:14px;">
        <tr>
          <td align="center" style="padding:22px 20px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0369a1;margin-bottom:10px;">
              Verification Code / ভেরিফিকেশন কোড
            </div>
            <div style="display:inline-block;padding:10px 22px;background-color:#ffffff;border:1px solid #e0f2fe;border-radius:10px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:0.26em;color:#001e4f;padding-left:calc(22px + 0.26em);user-select:all;-webkit-user-select:all;-moz-user-select:all;cursor:pointer;">${escapeHtml(otp)}</div>
            <div style="margin-top:10px;font-size:12px;font-weight:600;color:#0369a1;">
              Click/tap the code once to select &amp; copy &nbsp;•&nbsp; কোডে ক্লিক করলেই সিলেক্ট হবে
            </div>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(verifyWithCopyUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 30px;background-color:#0284c7;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;border-radius:10px;box-shadow:0 2px 6px rgba(2,132,199,0.28);">
              Copy &amp; Verify Email &rarr;
            </a>
            <div style="margin-top:8px;font-size:11.5px;color:#64748b;">
              Opens verification page with your code pre-filled &amp; a one-click Copy button
            </div>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <tr>
          <td style="padding:12px 16px;font-size:12.5px;line-height:1.55;color:#475569;text-align:center;">
            <strong>Expires in ${minutes} minutes</strong> &nbsp;•&nbsp; Never share this code with anyone.<br />
            <span style="color:#64748b;">এই কোডটি <strong>${minutes} মিনিট</strong> কার্যকর থাকবে। কারও সাথে শেয়ার করবেন না।</span>
          </td>
        </tr>
      </table>`,
    footerNoteEn:
      "If you did not create a Vittimul MCQ account, you can safely ignore this email.",
    footerNoteBn:
      "আপনি যদি এই অ্যাকাউন্টটি খুলে না থাকেন, তবে এই ইমেইলটি উপেক্ষা করুন।",
  })

  const text = [
    "Vittimul MCQ — Email Verification / ইমেইল যাচাই",
    "",
    `${greetingEn} your 6-digit verification code is: ${otp}`,
    `Verify instantly (pre-filled + copy button): ${verifyWithCopyUrl}`,
    `It expires in ${minutes} minutes. Never share this code with anyone.`,
    "",
    `${greetingBn} আপনার ভেরিফিকেশন কোড: ${otp} (${minutes} মিনিট কার্যকর থাকবে)।`,
    "",
    "If you did not create a Vittimul MCQ account, please ignore this email.",
  ].join("\n")

  return sendEmail({
    to: cleanTo,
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
    eyebrow: "Password Reset • পাসওয়ার্ড রিসেট",
    headingEn: "Reset your password",
    headingBn: "আপনার পাসওয়ার্ড রিসেট করুন",
    bodyHtml: `
      <p style="margin:0 0 10px;font-size:15px;line-height:1.6;color:#334155;text-align:center;">
        ${escapeHtml(greetingEn)} we received a request to reset your Vittimul MCQ password. Tap the button below to choose a new password.
      </p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;text-align:center;">
        ${escapeHtml(greetingBn)} নতুন পাসওয়ার্ড সেট করতে নিচের বাটনে ক্লিক করুন।
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;background-color:#0284c7;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;border-radius:10px;box-shadow:0 2px 6px rgba(2,132,199,0.28);">
              Reset Password &rarr;
            </a>
            <div style="margin-top:8px;font-size:12px;font-weight:600;color:#475569;">
              পাসওয়ার্ড রিসেট করতে উপরের বাটনে ক্লিক করুন
            </div>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background-color:#f0f9ff;border:1.5px solid #bae6fd;border-radius:12px;">
        <tr>
          <td style="padding:14px 16px;text-align:center;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0369a1;margin-bottom:8px;">
              Copy Reset Link / লিংক কপি করুন
            </div>
            <div style="padding:10px 12px;background-color:#ffffff;border:1px solid #e0f2fe;border-radius:8px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:12px;line-height:1.5;color:#001e4f;word-break:break-all;user-select:all;-webkit-user-select:all;-moz-user-select:all;cursor:pointer;">${escapeHtml(safeUrl)}</div>
            <div style="margin-top:7px;font-size:11.5px;font-weight:600;color:#0369a1;">
              Click/tap the link box once to select &amp; copy &nbsp;•&nbsp; একবার ক্লিক করলেই পুরো লিংক সিলেক্ট হবে
            </div>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <tr>
          <td style="padding:12px 16px;font-size:12.5px;line-height:1.55;color:#475569;text-align:center;">
            <strong>Expires in ${minutes} minutes</strong> &nbsp;•&nbsp; Single-use security link.<br />
            <span style="color:#64748b;">এই লিংকটি <strong>${minutes} মিনিট</strong> কার্যকর থাকবে এবং মাত্র একবার ব্যবহারযোগ্য।</span>
          </td>
        </tr>
      </table>`,
    footerNoteEn:
      "If you did not request a password reset, no action is needed — your password remains unchanged.",
    footerNoteBn:
      "আপনি যদি পাসওয়ার্ড রিসেটের অনুরোধ না করে থাকেন, তবে কিছু করার প্রয়োজন নেই।",
  })

  const text = [
    "Vittimul MCQ — Password Reset / পাসওয়ার্ড রিসেট",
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
