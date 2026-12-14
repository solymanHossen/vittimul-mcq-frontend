import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { cancelSubscriptionSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleCancelSubscription(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, cancelSubscriptionSchema)
  if (!body.ok) return body.response

  const result = await planService.cancelUserSubscription({
    user: auth.user,
    reason: body.data.reason,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const entitlements = await planService.getUserEntitlements(auth.user)
  return apiSuccess(
    { cancelled: true, entitlements },
    "Subscription renewal cancelled. Your current access stays active until the end of the billing period."
  )
}

export const POST = withApiGuard(handleCancelSubscription, {
  rateLimit: {
    scope: "plans-cancel",
    ...RATE_LIMIT_POLICIES.billingCheckout,
  },
})
