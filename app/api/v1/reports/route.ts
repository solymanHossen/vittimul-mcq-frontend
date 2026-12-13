import type { NextRequest } from "next/server"
import { isStaffRole } from "@/auth.config"
import { requireAuth } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { createReportSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

async function handleGetReports(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const reports = await adminDb.reports.list(
    auth.user.id,
    isStaffRole(auth.user.role)
  )
  return apiSuccess({ reports }, "Reports retrieved.")
}

async function handlePostReport(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const parsed = await parseValidatedBody(request, createReportSchema)
  if (!parsed.ok) return parsed.response

  const report = await adminDb.reports.create(
    auth.user.id,
    auth.user.name || auth.user.email,
    parsed.data
  )
  if (!report) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  return apiSuccess({ report }, "Question report filed.", 201)
}

export const GET = withApiGuard(handleGetReports, {
  rateLimit: { scope: "reports-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostReport, {
  rateLimit: { scope: "reports-write", ...RATE_LIMIT_POLICIES.mutation },
})
