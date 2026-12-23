import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleAdminListArchive(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/archive/exams",
  })
  if (!auth.ok) return auth.response

  const sp = request.nextUrl.searchParams
  const status = sp.get("status") ?? undefined
  const q = sp.get("q") ?? undefined

  const data = await archiveService.listAdminArchive({ status, q })
  return apiSuccess(data, "Archive management list retrieved.")
}

export const GET = withApiGuard(handleAdminListArchive, {
  rateLimit: { scope: "admin-archive-read", ...RATE_LIMIT_POLICIES.read },
})
