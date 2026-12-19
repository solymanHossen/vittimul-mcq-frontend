import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { archiveListQuerySchema } from "@/lib/validators/archive"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess, apiValidationError } from "@/lib/server/response"

async function handleListArchiveExams(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const sp = request.nextUrl.searchParams

  const rawQuery: Record<string, string> = {}
  for (const [k, v] of sp.entries()) {
    if (v.trim() !== "") rawQuery[k] = v
  }

  const parsed = archiveListQuerySchema.safeParse(rawQuery)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const result = await archiveService.listArchivedExams(
    auth?.user.id ?? null,
    parsed.data
  )

  return apiSuccess(result, "Archived exams retrieved.")
}

export const GET = withApiGuard(handleListArchiveExams, {
  rateLimit: { scope: "archive-exams-read", ...RATE_LIMIT_POLICIES.read },
})
