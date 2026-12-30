import "server-only"
import { maskPhoneNumber } from "@/lib/phone"

export type SmsOtpPurpose = "AUTH" | "REGISTER" | "LINK_PHONE" | "RECOVERY"

export interface SendOtpSmsInput {
  phone: string
  code: string
  purpose: SmsOtpPurpose
  expiresInSeconds: number
}

export interface SmsDispatchResult {
  delivered: boolean
  provider: string
  messageId?: string
  error?: string
}

export interface SmsProviderAdapter {
  readonly name: string
  sendOtp(input: SendOtpSmsInput): Promise<SmsDispatchResult>
}

function buildOtpMessage(input: SendOtpSmsInput): string {
  const minutes = Math.max(1, Math.round(input.expiresInSeconds / 60))
  const action =
    input.purpose === "LINK_PHONE"
      ? "verify your phone number on"
      : input.purpose === "RECOVERY"
        ? "recover your account on"
        : "sign in to"
  return `Your Vittimul MCQ verification code is ${input.code}. Use it to ${action} Vittimul MCQ within ${minutes} minutes. Never share this code.`
}

class MockSmsProvider implements SmsProviderAdapter {
  readonly name = "mock"

  async sendOtp(input: SendOtpSmsInput): Promise<SmsDispatchResult> {
    if (process.env.NODE_ENV === "development") {
      console.info(
        `[SMS:${this.name}] Dispatched ${input.purpose} OTP to ${maskPhoneNumber(input.phone)} (TTL ${input.expiresInSeconds}s)`
      )
    }
    return {
      delivered: true,
      provider: this.name,
      messageId: `mock_${Date.now()}`,
    }
  }
}

class WebhookSmsProvider implements SmsProviderAdapter {
  readonly name = "webhook"

  async sendOtp(input: SendOtpSmsInput): Promise<SmsDispatchResult> {
    const apiUrl = process.env.SMS_API_URL?.trim()
    const apiKey = process.env.SMS_API_KEY?.trim()
    const senderId = process.env.SMS_SENDER_ID?.trim() || "VittimulMCQ"
    if (!apiUrl) {
      return {
        delivered: false,
        provider: this.name,
        error: "SMS_API_URL is not configured.",
      }
    }

    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          to: input.phone,
          senderId,
          message: buildOtpMessage(input),
          purpose: input.purpose,
          expiresInSeconds: input.expiresInSeconds,
        }),
        signal: AbortSignal.timeout(8_000),
      })

      if (!res.ok) {
        return {
          delivered: false,
          provider: this.name,
          error: `Webhook returned HTTP ${res.status}`,
        }
      }

      return {
        delivered: true,
        provider: this.name,
        messageId: res.headers.get("x-message-id") ?? `wh_${Date.now()}`,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "SMS webhook failed",
      }
    }
  }
}

class BulkSmsBdProvider implements SmsProviderAdapter {
  readonly name = "bulksmsbd"

  async sendOtp(input: SendOtpSmsInput): Promise<SmsDispatchResult> {
    const apiKey = process.env.SMS_API_KEY?.trim()
    const senderId = process.env.SMS_SENDER_ID?.trim()
    const apiUrl =
      process.env.SMS_API_URL?.trim() || "https://bulksmsbd.net/api/smsapi"

    if (!apiKey || !senderId) {
      return {
        delivered: false,
        provider: this.name,
        error: "SMS_API_KEY and SMS_SENDER_ID are required for BulkSMSBD.",
      }
    }

    try {
      const form = new URLSearchParams({
        api_key: apiKey,
        type: "text",
        number: input.phone.replace(/^\+/, ""),
        senderid: senderId,
        message: buildOtpMessage(input),
      })
      // Send API key and OTP in POST body rather than URL query params to avoid proxy/access-log leakage
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
        signal: AbortSignal.timeout(8_000),
      })
      if (!res.ok) {
        return {
          delivered: false,
          provider: this.name,
          error: `BulkSMSBD returned HTTP ${res.status}`,
        }
      }
      return {
        delivered: true,
        provider: this.name,
        messageId: `bsbd_${Date.now()}`,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "BulkSMSBD error",
      }
    }
  }
}

class TwilioSmsProvider implements SmsProviderAdapter {
  readonly name = "twilio"

  async sendOtp(input: SendOtpSmsInput): Promise<SmsDispatchResult> {
    const accountSid = process.env.SMS_TWILIO_ACCOUNT_SID?.trim()
    const authToken = process.env.SMS_TWILIO_AUTH_TOKEN?.trim()
    const fromNumber = process.env.SMS_TWILIO_FROM?.trim()

    if (!accountSid || !authToken || !fromNumber) {
      return {
        delivered: false,
        provider: this.name,
        error: "Twilio credentials are not configured.",
      }
    }

    try {
      const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64")
      const form = new URLSearchParams({
        To: input.phone,
        From: fromNumber,
        Body: buildOtpMessage(input),
      })
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
          signal: AbortSignal.timeout(8_000),
        }
      )
      if (!res.ok) {
        return {
          delivered: false,
          provider: this.name,
          error: `Twilio returned HTTP ${res.status}`,
        }
      }
      const data = (await res.json().catch(() => ({}))) as { sid?: string }
      return {
        delivered: true,
        provider: this.name,
        messageId: data.sid ?? `tw_${Date.now()}`,
      }
    } catch (error) {
      return {
        delivered: false,
        provider: this.name,
        error: error instanceof Error ? error.message : "Twilio error",
      }
    }
  }
}

let customProviderOverride: SmsProviderAdapter | null = null

export function setSmsProviderOverride(
  adapter: SmsProviderAdapter | null
): void {
  customProviderOverride = adapter
}

export function getSmsProvider(): SmsProviderAdapter {
  if (customProviderOverride) return customProviderOverride

  const configured = (process.env.SMS_PROVIDER ?? "").trim().toLowerCase()
  if (configured === "webhook") return new WebhookSmsProvider()
  if (configured === "bulksmsbd") return new BulkSmsBdProvider()
  if (configured === "twilio") return new TwilioSmsProvider()

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_MOCK_SMS !== "true"
  ) {
    return {
      name: "unconfigured",
      async sendOtp(): Promise<SmsDispatchResult> {
        console.error(
          "[SMS_PROVIDER] SMS_PROVIDER is not configured for production; refusing to fake SMS delivery."
        )
        return {
          delivered: false,
          provider: "unconfigured",
          error:
            "SMS gateway is not configured in production. Contact support or sign in with email.",
        }
      },
    }
  }

  return new MockSmsProvider()
}

export async function sendOtpSms(
  input: SendOtpSmsInput
): Promise<SmsDispatchResult> {
  const provider = getSmsProvider()
  return provider.sendOtp(input)
}
