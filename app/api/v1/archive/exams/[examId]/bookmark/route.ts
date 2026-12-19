import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { archiveService } from "@/lib/server/archive-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ examId: string }>
}

async function handleToggleExamBookmark(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { examId } = await context.params
  const result = await archiveService.toggleBookmark(auth.user.id, examId)
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    {
      examId,
      isBookmarked: result.isBookmarked,
      bookmarkCount: result.bookmarkCount,
    },
    result.isBookmarked ? "Saved to bookmarks." : "Removed from bookmarks."
  )
}

export const POST = withApiGuard(handleToggleExamBookmark, {
  rateLimit: { scope: "archive-bookmark", ...RATE_LIMIT_POLICIES.mutation },
})
