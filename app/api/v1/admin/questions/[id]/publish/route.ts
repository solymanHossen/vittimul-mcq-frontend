import type { NextRequest } from "next/server"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handlePublishQuestion(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/questions/[id]/publish",
    message: "Admin privileges required to publish.",
  })
  if (!auth.ok) return auth.response

  const { id } = await context.params
  const result = await adminDb.questions.publish(id, auth.user.id)
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_QUESTION_PUBLISHED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { questionId: id, version: result.revision.version },
  })

  return apiSuccess(
    {
      question: result.question,
      revision: result.revision,
    },
    "Question published and immutable revision minted."
  )
}

export const POST = withApiGuard(handlePublishQuestion, {
  rateLimit: { scope: "admin-questions-publish", ...RATE_LIMIT_POLICIES.adminMutation },
})
