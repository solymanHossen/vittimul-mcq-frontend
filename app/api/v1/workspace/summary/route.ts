import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { planService } from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetSummary(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (request.nextUrl.searchParams.get("shell") === "true") {
    const [shellSummary, plan] = await Promise.all([
      hubDb.workspace.getShellSummary(auth.user),
      planService.getCompactPlanBadge(auth.user),
    ])
    return apiSuccess(
      { ...shellSummary, plan },
      "Workspace header summary retrieved."
    )
  }

  const track = request.nextUrl.searchParams.get("track") ?? undefined
  const summary = await hubDb.workspace.getSummary(auth.user, track)
  return apiSuccess(summary, "Workspace summary retrieved.")
}

export const GET = withApiGuard(handleGetSummary, {
  rateLimit: { scope: "workspace-summary", ...RATE_LIMIT_POLICIES.read },
})
