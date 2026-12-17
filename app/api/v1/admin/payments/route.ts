import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { planService } from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleListPayments(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/payments",
  })
  if (!auth.ok) return auth.response

  const sp = request.nextUrl.searchParams
  const result = await planService.listAdminPayments({
    status: sp.get("status"),
    q: sp.get("q"),
    page: sp.get("page"),
    pageSize: sp.get("pageSize"),
  })

  return apiSuccess(result, "Payment orders retrieved.")
}

export const GET = withApiGuard(handleListPayments, {
  rateLimit: { scope: "admin-payments-read", ...RATE_LIMIT_POLICIES.read },
})
