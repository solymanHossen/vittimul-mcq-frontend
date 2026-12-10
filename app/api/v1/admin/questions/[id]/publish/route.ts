import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import {
  publishQuestionImmutable,
  validateQuestionPublish,
} from "@/lib/engine/curriculum"
import { recordAuditEvent } from "@/lib/server/audit"
import { apiError, apiSuccess } from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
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
  const state = getPlatformState()
  const idx = state.questions.findIndex((q) => q.id === id)
  if (idx === -1) {
    return apiError("Question not found.", 404, "QUESTION_NOT_FOUND")
  }

  const question = state.questions[idx]!
  const check = validateQuestionPublish({
    question,
    reviewerId: auth.user.id,
    allQuestions: state.questions,
  })

  if (!check.ok) {
    const status = check.errorCode === "SELF_APPROVAL_FORBIDDEN" ? 403 : 400
    return apiError(
      check.message ?? "Question publish validation failed.",
      status,
      check.errorCode ?? "PUBLISH_FAILED"
    )
  }

  const published = publishQuestionImmutable(
    question,
    auth.user.id,
    new Date().toISOString()
  )
  state.questions[idx] = published

  return apiSuccess(
    {
      question: published,
      revision: published.revisions[published.revisions.length - 1],
    },
    "Question published and immutable revision minted."
  )
}
