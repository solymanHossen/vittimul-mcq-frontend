import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.string().url(),
    DATABASE_CONNECTION_LIMIT: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .default(4),
    AUTH_SECRET: z.string().min(32),
    AUTH_REFRESH_SECRET: z.string().min(32).optional(),
    TRUST_PROXY: z.enum(["true", "false"]).optional(),
    TRUSTED_PROXY_HEADER: z
      .enum(["auto", "x-real-ip", "x-forwarded-for", "cf-connecting-ip"])
      .optional(),
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    ENABLE_DEV_AUTH_HINTS: z.enum(["true", "false"]).optional(),
    ALLOW_MOCK_SMS: z.enum(["true", "false"]).optional(),
    ALLOW_MOCK_EMAIL: z.enum(["true", "false"]).optional(),
    EMAIL_PROVIDER: z.enum(["mock", "smtp", "brevo", "resend"]).optional(),
    EMAIL_FROM: z.string().min(3).max(200).optional(),
    EMAIL_FROM_NAME: z.string().min(1).max(80).optional(),
    EMAIL_REPLY_TO: z.string().email().optional(),
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    SMTP_SECURE: z.enum(["true", "false"]).optional(),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    BREVO_API_KEY: z.string().min(1).optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    AI_TUTOR_API_KEY: z.string().min(1).optional(),
    AI_TUTOR_MODEL: z.string().min(1).optional(),
    SMS_PROVIDER: z
      .enum(["mock", "console", "webhook", "bulksmsbd", "twilio"])
      .optional(),
    SMS_API_URL: z.string().url().optional(),
    SMS_API_KEY: z.string().min(1).optional(),
    SMS_SENDER_ID: z.string().min(1).max(32).optional(),
    SMS_TWILIO_ACCOUNT_SID: z.string().min(1).optional(),
    SMS_TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
    SMS_TWILIO_FROM: z.string().min(4).max(24).optional(),
    PAYMENT_WEBHOOK_SECRET: z.string().min(16).optional(),
    MFS_BKASH_NUMBER: z.string().min(10).max(20).optional(),
    MFS_NAGAD_NUMBER: z.string().min(10).max(20).optional(),
    MFS_ROCKET_NUMBER: z.string().min(10).max(20).optional(),
  },
  client: {
    NEXT_PUBLIC_APP_URL: z
      .string()
      .url()
      .default("http://localhost:3006"),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  emptyStringAsUndefined: true,
  skipValidation:
    Boolean(process.env.SKIP_ENV_VALIDATION) ||
    process.env.VITEST === "true" ||
    process.env.NODE_ENV === "test",
})
