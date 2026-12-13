import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { createReportSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

async function handleGetReports(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const isStaff =
    auth.user.role === "ADMIN" ||
    auth.user.role === "SUPER_ADMIN" ||
    auth.user.role === "TEACHER"

  const reports = await adminDb.reports.list(auth.user.id, isStaff)
  return apiSuccess({ reports }, "Reports retrieved.")
}

async function handlePostReport(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = createReportSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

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
