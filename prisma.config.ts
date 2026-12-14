import "dotenv/config"
import { defineConfig } from "prisma/config"

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl && process.env.NODE_ENV === "production") {
  throw new Error("FATAL: DATABASE_URL is required in production.")
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "NODE_OPTIONS='--conditions=react-server' tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl ?? "",
  },
})
