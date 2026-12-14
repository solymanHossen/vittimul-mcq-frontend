import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminGrantSubscriptionSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleGrantSubscription(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/subscriptions/grant",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, adminGrantSubscriptionSchema)
  if (!body.ok) return body.response

  const result = await planService.adminGrantSubscription({
    actor: auth.user,
    userEmail: body.data.userEmail,
    planId: body.data.planId,
    billingCycle: body.data.billingCycle,
    notes: body.data.notes,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    { order: result.order },
    "Subscription granted to user successfully.",
    201
  )
}

export const POST = withApiGuard(handleGrantSubscription, {
  rateLimit: {
    scope: "admin-subscription-grant",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
