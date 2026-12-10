import { PrismaMariaDb } from "@prisma/adapter-mariadb"
import { PrismaClient } from "@/lib/generated/prisma/client"

const PRISMA_CLIENT_REVISION = "v4_dynamic_categories_admin_studio"

const globalForPrisma = globalThis as unknown as {
  __vittimulPrisma?: PrismaClient
  __vittimulPrismaRev?: string
}

function createPrismaClient(): PrismaClient {
  const databaseUrl =
    process.env.DATABASE_URL ??
    "mysql://root:root@127.0.0.1:3306/vittimul_mcq"

  const url = new URL(databaseUrl)
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    connectionLimit: 10,
  })

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })
}

function isFreshClient(client: PrismaClient | undefined): boolean {
  if (!client) return false
  if (globalForPrisma.__vittimulPrismaRev !== PRISMA_CLIENT_REVISION) {
    return false
  }
  const c = client as unknown as Record<string, unknown>
  return Boolean(
    c.examCategory &&
      c.questionBankFolder &&
      c.questionBankPaper &&
      c.battleMatch &&
      c.aiTutorSession &&
      c.communityPost &&
      c.chatThread
  )
}

function resolvePrismaClient(): PrismaClient {
  const cached = globalForPrisma.__vittimulPrisma
  if (cached && isFreshClient(cached)) {
    return cached
  }

  if (cached) {
    void cached.$disconnect().catch(() => {})
  }

  const nextClient = createPrismaClient()
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.__vittimulPrisma = nextClient
    globalForPrisma.__vittimulPrismaRev = PRISMA_CLIENT_REVISION
  }
  return nextClient
}

export const prisma: PrismaClient = resolvePrismaClient()
