import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminReviewPaymentSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ orderId: string }>
}

async function handleReviewPayment(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/payments/[orderId]",
  })
  if (!auth.ok) return auth.response

  const { orderId } = await context.params
  const body = await parseValidatedBody(request, adminReviewPaymentSchema)
  if (!body.ok) return body.response

  const result = await planService.adminReviewPaymentOrder({
    actor: auth.user,
    orderId,
    decision: body.data.decision,
    rejectionReason: body.data.rejectionReason,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    { order: result.order },
    body.data.decision === "APPROVE"
      ? "Payment approved and subscription activated."
      : body.data.decision === "REJECT"
        ? "Payment rejected."
        : "Payment marked as refunded and subscription cancelled."
  )
}

export const PATCH = withApiGuard(handleReviewPayment, {
  rateLimit: {
    scope: "admin-payments-review",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
