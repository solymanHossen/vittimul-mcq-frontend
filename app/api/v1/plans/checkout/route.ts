import type { NextRequest } from "next/server"
import { requireAuth } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { createCheckoutOrderSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleCheckout(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, createCheckoutOrderSchema)
  if (!body.ok) return body.response

  const result = await planService.createCheckoutOrder({
    user: auth.user,
    planId: body.data.planId,
    billingCycle: body.data.billingCycle,
    paymentMethod: body.data.paymentMethod,
    expectedAmountPaisa: body.data.expectedAmountPaisa,
    couponCode: body.data.couponCode,
    senderNumber: body.data.senderNumber,
    transactionId: body.data.transactionId,
    paymentNote: body.data.paymentNote,
    idempotencyKey: body.data.idempotencyKey,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const entitlements = await planService.getUserEntitlements(auth.user)
  const statusCode = result.idempotentReplay ? 200 : 201
  const message = result.activated
    ? `${result.order.planName} activated immediately!`
    : "Payment submitted for verification. Admin review usually completes shortly."

  return apiSuccess(
    {
      order: result.order,
      activated: result.activated,
      idempotentReplay: result.idempotentReplay,
      entitlements,
    },
    message,
    statusCode
  )
}

export const POST = withApiGuard(handleCheckout, {
  rateLimit: { scope: "plans-checkout", ...RATE_LIMIT_POLICIES.billingCheckout },
})
