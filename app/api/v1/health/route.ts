import { db } from "@/lib/server/db"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET() {
  const dbHealthy = await db.ping()
  if (!dbHealthy) {
    return apiError(
      "Database connection unavailable.",
      503,
      "DATABASE_UNAVAILABLE"
    )
  }

  return apiSuccess(
    {
      status: "ok",
      service: "vittimul-mcq-api",
      database: "mysql-prisma",
      version: "1.0.0",
      timestamp: new Date().toISOString(),
    },
    "Service is healthy"
  )
}
