import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetLeaderboard(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const track = request.nextUrl.searchParams.get("track") ?? "ALL"
  const result = await hubDb.leaderboard.get(auth.user, track)
  return apiSuccess(result, "Leaderboard retrieved.")
}

export const GET = withApiGuard(handleGetLeaderboard, {
  rateLimit: { scope: "leaderboard-read", ...RATE_LIMIT_POLICIES.read },
})
