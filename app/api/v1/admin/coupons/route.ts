import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminCreateCouponSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleCreateCoupon(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/coupons",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, adminCreateCouponSchema)
  if (!body.ok) return body.response

  const result = await planService.adminCreateCoupon({
    actor: auth.user,
    data: body.data,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess({ coupon: result.coupon }, "Promo coupon created.", 201)
}

export const POST = withApiGuard(handleCreateCoupon, {
  rateLimit: {
    scope: "admin-coupons-write",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
