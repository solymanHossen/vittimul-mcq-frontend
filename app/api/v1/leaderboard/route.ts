import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { buildLeaderboard } from "@/lib/server/hub-store"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const track = request.nextUrl.searchParams.get("track") ?? "ALL"
  const result = buildLeaderboard(auth.user, track)

  return apiSuccess(
    {
      track,
      totalLearners: Math.max(1008, result.entries.length),
      entries: result.entries,
      currentUserRank: result.currentUserRank,
      currentUserEntry: result.currentUserEntry,
    },
    "Leaderboard retrieved."
  )
}
