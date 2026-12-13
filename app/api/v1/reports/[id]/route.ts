import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { resolveReportSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handleResolveReport(request: NextRequest, context: RouteContext) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/reports/[id]",
    message: "Only Teachers or Admins can resolve question reports.",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, resolveReportSchema)
  if (!body.ok) return body.response

  const { id } = await context.params
  const res = await adminDb.reports.resolve(id, auth.user.id, body.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  return apiSuccess({ report: res.report }, "Report updated.")
}

export const PATCH = withApiGuard(handleResolveReport, {
  rateLimit: { scope: "admin-reports-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
