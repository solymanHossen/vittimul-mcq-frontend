import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetSubscription(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const summary = await planService.getUserBillingSummary(auth.user, {
    page: request.nextUrl.searchParams.get("page"),
    pageSize: request.nextUrl.searchParams.get("pageSize"),
  })

  return apiSuccess(summary, "Billing and subscription details retrieved.")
}

export const GET = withApiGuard(handleGetSubscription, {
  rateLimit: { scope: "plans-subscription-read", ...RATE_LIMIT_POLICIES.read },
})
