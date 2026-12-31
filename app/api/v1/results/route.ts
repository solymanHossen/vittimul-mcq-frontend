import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getCentralResults } from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetResults(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const sp = request.nextUrl.searchParams
  const category = sp.get("category") ?? null
  const q = sp.get("q") ?? null

  const results = await getCentralResults(auth.user.id, { category, q })
  return apiSuccess({ results }, "Exam results history retrieved.")
}

export const GET = withApiGuard(handleGetResults, {
  rateLimit: { scope: "results-read", ...RATE_LIMIT_POLICIES.read },
})
