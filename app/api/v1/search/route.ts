import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { smartGlobalSearch } from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

const VALID_SCOPES = new Set([
  "ALL",
  "QUESTIONS",
  "EXAMS",
  "RESOURCES",
  "KNOWLEDGE",
])

async function handleSmartSearch(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const sp = request.nextUrl.searchParams
  const q = (sp.get("q") ?? "").trim().slice(0, 120)
  const rawScope = (sp.get("scope") ?? "ALL").trim().toUpperCase()
  const scope = (
    VALID_SCOPES.has(rawScope) ? rawScope : "ALL"
  ) as "ALL" | "QUESTIONS" | "EXAMS" | "RESOURCES" | "KNOWLEDGE"

  const result = await smartGlobalSearch(auth.user.id, q, scope)
  return apiSuccess(result, "Smart search results retrieved.")
}

export const GET = withApiGuard(handleSmartSearch, {
  rateLimit: { scope: "smart-search", ...RATE_LIMIT_POLICIES.read },
})
