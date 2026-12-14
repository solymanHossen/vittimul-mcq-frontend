import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetAttempts(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const attempts = await hubDb.attempts.listByUser(auth.user.id)
  return apiSuccess({ attempts }, "Attempt history retrieved.")
}

export const GET = withApiGuard(handleGetAttempts, {
  rateLimit: { scope: "attempts-read", ...RATE_LIMIT_POLICIES.read },
})
