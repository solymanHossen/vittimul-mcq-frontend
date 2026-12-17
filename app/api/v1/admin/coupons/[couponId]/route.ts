import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminUpdateCouponSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ couponId: string }>
}

async function handleUpdateCoupon(request: NextRequest, context: RouteContext) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/coupons/[couponId]",
  })
  if (!auth.ok) return auth.response

  const { couponId } = await context.params
  const body = await parseValidatedBody(request, adminUpdateCouponSchema)
  if (!body.ok) return body.response

  const result = await planService.adminUpdateCoupon({
    actor: auth.user,
    couponId,
    patch: body.data,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess({ coupon: result.coupon }, "Promo coupon updated.")
}

export const PATCH = withApiGuard(handleUpdateCoupon, {
  rateLimit: {
    scope: "admin-coupons-write",
    ...RATE_LIMIT_POLICIES.adminMutation,
  },
})
