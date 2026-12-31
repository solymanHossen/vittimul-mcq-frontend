import "server-only"
import { PrismaMariaDb } from "@prisma/adapter-mariadb"
import { PrismaClient } from "@/lib/generated/prisma/client"
import { env } from "@/lib/env"

const PRISMA_CLIENT_REVISION = "v13_modern_exam_study_ecosystem"

const globalForPrisma = globalThis as unknown as {
  __vittimulPrisma?: PrismaClient
  __vittimulPrismaRev?: string
}

function getPoolLimit(): number {
  return Math.min(env.DATABASE_CONNECTION_LIMIT ?? 6, 12)
}

function createPrismaClient(): PrismaClient {
  const databaseUrl =
    env.DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("FATAL: DATABASE_URL must be configured in production.")
    }
    throw new Error(
      "DATABASE_URL is not set. Configure DATABASE_URL in your .env file."
    )
  }

  const url = new URL(databaseUrl)
  if (decodeURIComponent(url.password) === "YOUR_MYSQL_PASSWORD") {
    throw new Error(
      "Replace YOUR_MYSQL_PASSWORD in .env DATABASE_URL with your actual MySQL password (URL-encoded)."
    )
  }
  const allowPublicKeyParam = url.searchParams.get("allowPublicKeyRetrieval")
  const isLocalHost =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "::1"
  const allowPublicKeyRetrieval =
    allowPublicKeyParam !== null
      ? allowPublicKeyParam === "true"
      : isLocalHost || process.env.NODE_ENV !== "production"

  const sslParam = (
    url.searchParams.get("ssl") ??
    url.searchParams.get("ssl-mode") ??
    url.searchParams.get("sslaccept") ??
    ""
  )
    .trim()
    .toLowerCase()

  const sslConfig =
    sslParam === "true" ||
    sslParam === "1" ||
    sslParam === "required" ||
    sslParam === "strict" ||
    sslParam === "verify_ca" ||
    sslParam === "verify_identity"
      ? { rejectUnauthorized: true }
      : sslParam === "accept_invalid_certs"
        ? { rejectUnauthorized: process.env.NODE_ENV === "production" }
        : undefined

  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    collation: "UTF8MB4_UNICODE_CI",
    // MariaDB 12 defaults session collation to utf8mb4_uca1400_ai_ci on prepared LIKE CONCAT('%', ?, '%'),
    // which causes Error 1267 against utf8mb4_unicode_ci tables unless SET NAMES runs on each connection.
    initSql: "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
    connectionLimit: getPoolLimit(),
    minimumIdle: 0,
    connectTimeout: 10_000,
    acquireTimeout: 10_000,
    idleTimeout: 30,
    allowPublicKeyRetrieval,
    ...(sslConfig ? { ssl: sslConfig } : {}),
  })

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })
}

function isFreshClient(client: PrismaClient | undefined): boolean {
  if (!client) return false
  const c = client as unknown as Record<string, unknown>
  return Boolean(
    c.examCategory &&
    c.questionBankFolder &&
    c.questionBankPaper &&
    c.battleMatch &&
    c.aiTutorSession &&
    c.communityPost &&
    c.chatThread &&
    c.subscriptionPlan &&
    c.promoCoupon &&
    c.userSubscription &&
    c.paymentOrder &&
    c.paymentWebhookEvent &&
    c.studyDeck &&
    c.studyDeckCard &&
    c.phoneOtpChallenge &&
    c.examArchiveEvent &&
    c.examBookmark &&
    c.userVideoProgress &&
    c.questRun &&
    c.studyResource &&
    c.knowledgeEntry &&
    c.userPaperReadState &&
    c.studyReel &&
    c.userFollow
  )
}

function resolvePrismaClient(): PrismaClient {
  const cached = globalForPrisma.__vittimulPrisma
  if (
    cached &&
    globalForPrisma.__vittimulPrismaRev === PRISMA_CLIENT_REVISION &&
    isFreshClient(cached)
  ) {
    return cached
  }

  if (cached) {
    void cached.$disconnect().catch(() => {})
  }

  const nextClient = createPrismaClient()
  if (!isFreshClient(nextClient)) {
    void nextClient.$disconnect().catch(() => {})
    throw new Error(
      "Generated Prisma client is outdated. Run the db:generate script and restart the dev server."
    )
  }
  globalForPrisma.__vittimulPrisma = nextClient
  globalForPrisma.__vittimulPrismaRev = PRISMA_CLIENT_REVISION
  return nextClient
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = resolvePrismaClient()
    const value = Reflect.get(client, prop, receiver)
    return typeof value === "function" ? value.bind(client) : value
  },
})
