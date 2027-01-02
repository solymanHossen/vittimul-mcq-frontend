import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { getRoutineAndTodayAgenda } from "@/lib/server/ecosystem-service"
import { planService } from "@/lib/server/plan-service"
import { countActivePreparationItems } from "@/lib/server/preparation-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetSummary(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (request.nextUrl.searchParams.get("shell") === "true") {
    const [shellSummary, plan, activePreparationCount] = await Promise.all([
      hubDb.workspace.getShellSummary(auth.user),
      planService.getCompactPlanBadge(auth.user),
      countActivePreparationItems(auth.user.id),
    ])
    return apiSuccess(
      { ...shellSummary, plan, activePreparationCount },
      "Workspace header summary retrieved."
    )
  }

  const track = request.nextUrl.searchParams.get("track") ?? undefined
  const rawDays = Number(request.nextUrl.searchParams.get("days"))
  let days: 7 | 14 | 30 = rawDays === 14 || rawDays === 30 ? rawDays : 7
  if (days > 7) {
    const snap = await planService.getUserEntitlements(auth.user)
    if (!snap.isStaffBypass && !snap.entitlements.canAccessDetailedAnalytics) {
      days = 7
    }
  }
  const [summary, routine] = await Promise.all([
    hubDb.workspace.getSummary(auth.user, track, days),
    getRoutineAndTodayAgenda(auth.user.id, { view: "TODAY" }),
  ])
  return apiSuccess(
    { ...summary, todayAgenda: routine.todayAgenda },
    "Workspace summary retrieved."
  )
}

export const GET = withApiGuard(handleGetSummary, {
  rateLimit: { scope: "workspace-summary", ...RATE_LIMIT_POLICIES.read },
})
