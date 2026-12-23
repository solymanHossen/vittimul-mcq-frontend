import { existsSync } from "node:fs"
import { resolve } from "node:path"
import dotenv from "dotenv"

// Match Next.js and prisma.config.ts env precedence:
// Real shell/CI env vars always win; .env.local overrides .env in non-production.
const isProd = process.env.NODE_ENV === "production"
const envLocalPath = resolve(process.cwd(), ".env.local")
const envPath = resolve(process.cwd(), ".env")

if (!isProd && existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath })
}
if (existsSync(envPath)) {
  dotenv.config({ path: envPath })
}
