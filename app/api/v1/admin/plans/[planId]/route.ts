import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminUpdatePlanSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ planId: string }>
}

async function handleUpdatePlan(request: NextRequest, context: RouteContext) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/plans/[planId]",
  })
  if (!auth.ok) return auth.response

  const { planId } = await context.params
  const body = await parseValidatedBody(request, adminUpdatePlanSchema)
  if (!body.ok) return body.response

  const result = await planService.adminUpdatePlan({
    actor: auth.user,
    planId,
    patch: body.data,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess({ plan: result.plan }, "Subscription plan updated.")
}

export const PATCH = withApiGuard(handleUpdatePlan, {
  rateLimit: { scope: "admin-plans-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
