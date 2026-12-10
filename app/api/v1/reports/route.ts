import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { createReportSchema } from "@/lib/validators/platform"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const state = getPlatformState()
  const isStaff =
    auth.user.role === "ADMIN" ||
    auth.user.role === "SUPER_ADMIN" ||
    auth.user.role === "TEACHER"

  // Anti-scraping invariant: students can ONLY view reports they filed themselves
  const reports = isStaff
    ? state.reports
    : state.reports.filter((r) => r.reportedById === auth.user.id)

  return apiSuccess({ reports }, "Reports retrieved.")
}

export async function POST(request: NextRequest) {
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

  const state = getPlatformState()
  const question = state.questions.find((q) => q.id === parsed.data.questionId)
  if (!question) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  // Always enforce status: PENDING on student report creation
  const report = {
    id: `rep_${randomUUID().slice(0, 12)}`,
    questionId: question.id,
    reportedById: auth.user.id,
    reportedByName: auth.user.name || auth.user.email,
    resolvedById: null,
    reason: parsed.data.reason,
    details: parsed.data.details,
    status: "PENDING" as const,
    resolutionNote: "",
    createdAtMs: Date.now(),
    resolvedAtMs: null,
  }

  state.reports.unshift(report)
  return apiSuccess({ report }, "Question report filed.", 201)
}
