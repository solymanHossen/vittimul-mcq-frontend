import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { adminCreatePlanSchema } from "@/lib/validators/plans"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleGetAdminPlans(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/plans",
  })
  if (!auth.ok) return auth.response

  const data = await planService.getAdminPlansAndOverview()
  return apiSuccess(data, "Admin billing plans & overview retrieved.")
}

async function handleCreateAdminPlan(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/plans",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, adminCreatePlanSchema)
  if (!body.ok) return body.response

  const result = await planService.adminCreatePlan({
    actor: auth.user,
    data: {
      ...body.data,
      badgeText: body.data.badgeText ?? null,
      dailyExamLimit: body.data.dailyExamLimit ?? null,
      dailyAiTutorLimit: body.data.dailyAiTutorLimit ?? null,
      maxFriendChallengesPerDay: body.data.maxFriendChallengesPerDay ?? null,
    },
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess({ plan: result.plan }, "Subscription plan created.", 201)
}

export const GET = withApiGuard(handleGetAdminPlans, {
  rateLimit: { scope: "admin-plans-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateAdminPlan, {
  rateLimit: { scope: "admin-plans-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
