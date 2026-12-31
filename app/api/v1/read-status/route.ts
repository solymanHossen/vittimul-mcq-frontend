import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getReadStateIds, setReadState } from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const toggleReadSchema = z.object({
  entityType: z.enum(["EXAM", "PAPER"]),
  entityId: z.string().trim().min(1).max(64),
  checked: z.boolean(),
})

async function handleGetReadStatus(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const rawType = (
    request.nextUrl.searchParams.get("entityType") ?? "EXAM"
  )
    .trim()
    .toUpperCase()
  const entityType = rawType === "PAPER" ? "PAPER" : "EXAM"
  const checkedIds = await getReadStateIds(auth.user.id, entityType)
  return apiSuccess({ entityType, checkedIds }, "Read status retrieved.")
}

async function handlePostReadStatus(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, toggleReadSchema)
  if (!parsed.ok) return parsed.response

  const updated = await setReadState(
    auth.user.id,
    parsed.data.entityType,
    parsed.data.entityId,
    parsed.data.checked
  )
  return apiSuccess(updated, "Read status updated.")
}

export const GET = withApiGuard(handleGetReadStatus, {
  rateLimit: { scope: "read-status-get", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostReadStatus, {
  rateLimit: { scope: "read-status-set", ...RATE_LIMIT_POLICIES.mutation },
})
