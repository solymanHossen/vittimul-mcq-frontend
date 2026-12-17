import { existsSync } from "node:fs"
import { resolve } from "node:path"
import dotenv from "dotenv"
import { defineConfig } from "prisma/config"

// Match Next.js env precedence:
// - Real shell / CI environment variables always win (dotenv never overwrites them).
// - In non-production, .env.local overrides .env.
// - In production, only .env is loaded as fallback so a stray .env.local cannot override prod.
const isProd = process.env.NODE_ENV === "production"
const envLocalPath = resolve(process.cwd(), ".env.local")
const envPath = resolve(process.cwd(), ".env")

if (!isProd && existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath })
}
if (existsSync(envPath)) {
  dotenv.config({ path: envPath })
}

const databaseUrl = process.env.DATABASE_URL?.trim()
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim()

// Note: Do NOT throw if DATABASE_URL is unset here — `prisma generate` and `prisma validate`
// must succeed in CI / Docker build stages before runtime database secrets are injected.
// Commands that touch the DB (`migrate deploy`, `migrate status`, `db push`) fail cleanly on their own.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "NODE_OPTIONS='--conditions=react-server' tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl ?? "",
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
})
