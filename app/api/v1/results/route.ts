import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"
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
  if (sp.has("page") || sp.has("pageSize")) {
    const { page, pageSize } = parsePaginationParams(sp, 12, 60)
    const pagination = buildPaginationMeta(results.length, page, pageSize)
    const start = (pagination.page - 1) * pageSize
    return apiSuccess({ results: results.slice(start, start + pageSize), pagination }, "Exam results history retrieved.")
  }
  return apiSuccess({ results }, "Exam results history retrieved.")
}

export const GET = withApiGuard(handleGetResults, {
  rateLimit: { scope: "results-read", ...RATE_LIMIT_POLICIES.read },
})
