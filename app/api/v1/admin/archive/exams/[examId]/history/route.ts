import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleGetArchiveHistory(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/archive/exams/[examId]/history",
  })
  if (!auth.ok) return auth.response

  const { examId } = await context.params
  const history = await archiveService.getArchiveHistory(examId)
  return apiSuccess({ history }, "Archive lifecycle history retrieved.")
}

export const GET = withApiGuard(handleGetArchiveHistory, {
  rateLimit: { scope: "admin-archive-history", ...RATE_LIMIT_POLICIES.read },
})
