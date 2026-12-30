import { existsSync } from "node:fs"
import { resolve } from "node:path"
import dotenv from "dotenv"
import { PrismaMariaDb } from "@prisma/adapter-mariadb"
import { PrismaClient } from "../lib/generated/prisma/client"

const isProd = process.env.NODE_ENV === "production"
const envLocalPath = resolve(process.cwd(), ".env.local")
const envPath = resolve(process.cwd(), ".env")

if (!isProd && existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath })
}
if (existsSync(envPath)) {
  dotenv.config({ path: envPath })
}

const BATCH_SIZE = 1000
const MAX_BATCHES_PER_TABLE = 50
const dryRun = process.argv.includes("--dry-run")

function buildAdapter(rawUrl: string): PrismaMariaDb {
  const parsed = new URL(rawUrl)
  return new PrismaMariaDb({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ""),
    connectionLimit: 2,
    collation: "UTF8MB4_UNICODE_CI",
    initSql: "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
  })
}

async function deleteInBatches(
  label: string,
  runBatch: () => Promise<number>
): Promise<number> {
  let total = 0
  for (let i = 0; i < MAX_BATCHES_PER_TABLE; i++) {
    const affected = await runBatch()
    total += affected
    if (affected < BATCH_SIZE) break
  }
  console.log(`  ✔ ${label}: ${total} row(s) removed`)
  return total
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    console.error("✖ FATAL: DATABASE_URL is not set.")
    process.exit(1)
  }

  const prisma = new PrismaClient({ adapter: buildAdapter(databaseUrl) })
  const now = Date.now()
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000)
  const ninetyDaysAgo = new Date(now - 90 * 24 * 60 * 60 * 1000)
  const oneEightyDaysAgo = new Date(now - 180 * 24 * 60 * 60 * 1000)

  console.log("============================================")
  console.log(" Vittimul MCQ — Expired Auth & Log Cleanup ")
  console.log("============================================")
  console.log(`Mode: ${dryRun ? "DRY RUN" : "DELETE"}`)

  try {
    if (dryRun) {
      const [rt, otp, vOtp, prt, notif, audit] = await Promise.all([
        prisma.refreshToken.count({
          where: {
            OR: [
              { expiresAt: { lt: sevenDaysAgo } },
              { revokedAt: { lt: sevenDaysAgo } },
            ],
          },
        }),
        prisma.phoneOtpChallenge.count({
          where: {
            OR: [
              { expiresAt: { lt: sevenDaysAgo } },
              { consumedAt: { lt: sevenDaysAgo } },
            ],
          },
        }),
        prisma.verificationOtp.count({
          where: {
            OR: [
              { expiresAt: { lt: sevenDaysAgo } },
              { consumedAt: { lt: sevenDaysAgo } },
            ],
          },
        }),
        prisma.passwordResetToken.count({
          where: {
            OR: [
              { expiresAt: { lt: sevenDaysAgo } },
              { usedAt: { lt: sevenDaysAgo } },
            ],
          },
        }),
        prisma.notification.count({
          where: { readAt: { lt: ninetyDaysAgo } },
        }),
        prisma.auditLog.count({
          where: { timestamp: { lt: oneEightyDaysAgo } },
        }),
      ])
      console.log(
        JSON.stringify(
          {
            refreshTokens: rt,
            phoneOtpChallenges: otp,
            verificationOtps: vOtp,
            passwordResetTokens: prt,
            readNotificationsOlderThan90d: notif,
            auditLogsOlderThan180d: audit,
          },
          null,
          2
        )
      )
      return
    }

    await deleteInBatches("refresh_tokens (expired/revoked >7d)", () =>
      prisma.$executeRaw`
        DELETE FROM refresh_tokens
        WHERE expiresAt < ${sevenDaysAgo} OR (revokedAt IS NOT NULL AND revokedAt < ${sevenDaysAgo})
        LIMIT ${BATCH_SIZE}
      `
    )

    await deleteInBatches("phone_otp_challenges (expired/consumed >7d)", () =>
      prisma.$executeRaw`
        DELETE FROM phone_otp_challenges
        WHERE expiresAt < ${sevenDaysAgo} OR (consumedAt IS NOT NULL AND consumedAt < ${sevenDaysAgo})
        LIMIT ${BATCH_SIZE}
      `
    )

    await deleteInBatches("verification_otps (expired/consumed >7d)", () =>
      prisma.$executeRaw`
        DELETE FROM verification_otps
        WHERE expiresAt < ${sevenDaysAgo} OR (consumedAt IS NOT NULL AND consumedAt < ${sevenDaysAgo})
        LIMIT ${BATCH_SIZE}
      `
    )

    await deleteInBatches("password_reset_tokens (expired/used >7d)", () =>
      prisma.$executeRaw`
        DELETE FROM password_reset_tokens
        WHERE expiresAt < ${sevenDaysAgo} OR (usedAt IS NOT NULL AND usedAt < ${sevenDaysAgo})
        LIMIT ${BATCH_SIZE}
      `
    )

    await deleteInBatches("notifications (read >90d)", () =>
      prisma.$executeRaw`
        DELETE FROM notifications
        WHERE readAt IS NOT NULL AND readAt < ${ninetyDaysAgo}
        LIMIT ${BATCH_SIZE}
      `
    )

    await deleteInBatches("audit_logs (>180d)", () =>
      prisma.$executeRaw`
        DELETE FROM audit_logs
        WHERE timestamp < ${oneEightyDaysAgo}
        LIMIT ${BATCH_SIZE}
      `
    )

    console.log("✔ Cleanup completed cleanly.")
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error("✖ Cleanup failed:", err instanceof Error ? err.message : err)
  process.exit(1)
})
