import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetOverview(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/overview",
  })
  if (!auth.ok) return auth.response

  const stats = await adminDb.getOverview()
  return apiSuccess({ stats }, "Admin overview retrieved.")
}

export const GET = withApiGuard(handleGetOverview, {
  rateLimit: { scope: "admin-overview", ...RATE_LIMIT_POLICIES.read },
})
