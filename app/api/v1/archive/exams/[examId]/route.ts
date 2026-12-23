import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleGetArchivedExam(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  const { examId } = await context.params

  const detail = await archiveService.getArchivedExamDetail(
    auth?.user.id ?? null,
    examId
  )
  if (!detail) {
    return apiError("Archived exam not found.", 404, "ARCHIVE_EXAM_NOT_FOUND")
  }

  return apiSuccess(detail, "Archived exam details retrieved.")
}

export const GET = withApiGuard(handleGetArchivedExam, {
  rateLimit: { scope: "archive-exam-detail", ...RATE_LIMIT_POLICIES.read },
})
