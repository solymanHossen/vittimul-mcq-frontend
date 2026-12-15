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
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    ENABLE_DEV_AUTH_HINTS: z.enum(["true", "false"]).optional(),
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
