import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { recordVideoWatchProgress } from "@/lib/server/video-gate-service"
import { videoWatchProgressSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ videoId: string }>
}

async function handleRecordVideoProgress(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { videoId } = await context.params
  const body = await parseValidatedBody(request, videoWatchProgressSchema)
  if (!body.ok) {
    return body.response
  }

  const result = await recordVideoWatchProgress(auth.user.id, videoId, body.data)
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    { progress: result.progress },
    "Video watch progress updated."
  )
}

export const POST = withApiGuard(handleRecordVideoProgress, {
  rateLimit: { scope: "video-progress", ...RATE_LIMIT_POLICIES.mutation },
})
