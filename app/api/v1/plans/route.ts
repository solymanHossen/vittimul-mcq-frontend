import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  getMfsMerchantOptions,
  planService,
} from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetPlans(request: NextRequest) {
  const [plans, auth] = await Promise.all([
    planService.listPublicPlans(),
    authenticateRequest(request),
  ])

  const entitlements = auth
    ? await planService.getUserEntitlements(auth.user)
    : null

  return apiSuccess(
    {
      plans,
      mfsOptions: getMfsMerchantOptions(),
      entitlements,
    },
    "Subscription plans retrieved."
  )
}

export const GET = withApiGuard(handleGetPlans, {
  rateLimit: { scope: "plans-read", ...RATE_LIMIT_POLICIES.read },
})
