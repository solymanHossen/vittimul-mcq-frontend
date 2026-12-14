import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { checkoutQuoteSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleQuote(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, checkoutQuoteSchema)
  if (!body.ok) return body.response

  const result = await planService.quoteCheckout({
    userId: auth.user.id,
    planId: body.data.planId,
    billingCycle: body.data.billingCycle,
    couponCode: body.data.couponCode,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess({ quote: result.quote }, "Checkout quote calculated.")
}

export const POST = withApiGuard(handleQuote, {
  rateLimit: { scope: "plans-quote", ...RATE_LIMIT_POLICIES.billingQuote },
})
