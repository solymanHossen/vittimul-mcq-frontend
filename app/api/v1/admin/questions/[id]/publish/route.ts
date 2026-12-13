import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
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
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (auth.user.role !== "ADMIN" && auth.user.role !== "SUPER_ADMIN") {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/admin/questions/[id]/publish" },
    })
    return apiError("Admin privileges required to publish.", 403, "FORBIDDEN")
  }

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
