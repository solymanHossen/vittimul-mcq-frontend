import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { spawnSync } from "node:child_process"
import dotenv from "dotenv"

const isProd = process.env.NODE_ENV === "production"
const envLocalPath = resolve(process.cwd(), ".env.local")
const envPath = resolve(process.cwd(), ".env")

if (!isProd && existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath })
}
if (existsSync(envPath)) {
  dotenv.config({ path: envPath })
}

const args = new Set(process.argv.slice(2))
const shouldSeed = args.has("--seed")
const skipDriftCheck = args.has("--skip-drift-check")

function redactDatabaseUrl(raw: string): string {
  try {
    const parsed = new URL(raw)
    const dbName = parsed.pathname.replace(/^\//, "") || "(unknown)"
    return `${parsed.protocol}//${parsed.hostname}:${parsed.port || "3306"}/${dbName}`
  } catch {
    return "(invalid DATABASE_URL)"
  }
}

function resolvePrismaBin(): { command: string; prefixArgs: string[] } {
  const binName = process.platform === "win32" ? "prisma.cmd" : "prisma"
  const localBin = resolve(process.cwd(), "node_modules", ".bin", binName)
  if (existsSync(localBin)) {
    return { command: localBin, prefixArgs: [] }
  }
  return { command: "npx", prefixArgs: ["--no-install", "prisma"] }
}

function runPrisma(prismaArgs: string[], label: string): number {
  console.log(`\n▶ ${label}`)
  const { command, prefixArgs } = resolvePrismaBin()
  const result = spawnSync(command, [...prefixArgs, ...prismaArgs], {
    stdio: "inherit",
    env: process.env,
    shell: process.platform === "win32",
  })
  return result.status ?? 1
}

function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    console.error("✖ FATAL: DATABASE_URL is not set.")
    process.exit(1)
  }

  console.log("========================================")
  console.log(" Vittimul MCQ — Prisma Migration Deploy ")
  console.log("========================================")
  console.log(`Target DB : ${redactDatabaseUrl(databaseUrl)}`)
  console.log(`Mode      : ${process.env.NODE_ENV ?? "development"}`)

  // 1. Validate schema syntax & relations
  if (
    runPrisma(["validate"], "Step 1/4: Validating prisma/schema.prisma") !== 0
  ) {
    console.error("✖ Schema validation failed. Aborting deploy.")
    process.exit(1)
  }

  // 2. Apply pending migrations idempotently (safe for CI/CD & production)
  if (
    runPrisma(
      ["migrate", "deploy"],
      "Step 2/4: Applying pending migrations"
    ) !== 0
  ) {
    console.error(
      "✖ Migration deploy failed. Inspect _prisma_migrations before retrying."
    )
    process.exit(1)
  }

  // 3. Confirm migration status is clean
  if (
    runPrisma(["migrate", "status"], "Step 3/4: Verifying migration status") !==
    0
  ) {
    console.error("✖ Migration status check reported an issue.")
    process.exit(1)
  }

  // 4. Verify zero schema drift between live DB and prisma/schema.prisma
  if (!skipDriftCheck) {
    const diffCode = runPrisma(
      [
        "migrate",
        "diff",
        "--from-config-datasource",
        "--to-schema",
        "prisma/schema.prisma",
        "--exit-code",
      ],
      "Step 4/4: Checking for schema drift"
    )
    if (diffCode === 2) {
      console.error(
        "✖ Schema drift detected! Live database differs from prisma/schema.prisma. Run `npm run db:migrate:diff` to inspect."
      )
      process.exit(1)
    }
    if (diffCode !== 0) {
      console.error("✖ Drift check failed unexpectedly.")
      process.exit(1)
    }
    console.log("✔ Zero schema drift detected.")
  }

  // Optional idempotent seed for fresh environments (never auto-run in prod unless --seed explicitly passed)
  if (shouldSeed) {
    console.log("\n▶ Optional: Running idempotent database seed")
    const seedRes = spawnSync("npm", ["run", "db:seed"], {
      stdio: "inherit",
      env: process.env,
      shell: process.platform === "win32",
    })
    if ((seedRes.status ?? 1) !== 0) {
      console.error("✖ Seed failed.")
      process.exit(1)
    }
  }

  console.log("\n✔ Database migration deploy completed cleanly.")
}

main()
