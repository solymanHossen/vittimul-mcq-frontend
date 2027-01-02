import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"
import {
  updatePreparationItem,
  deletePreparationItem,
  preparationUpdateSchema,
  PreparationConflictError,
  PreparationNotFoundError,
} from "@/lib/server/preparation-service"

type Context = { params: Promise<{ id: string }> }
async function update(request: NextRequest, context: Context) {
  const auth = await authenticateRequest(request)
  if (!auth) return apiError("Authentication required.", 401, "UNAUTHORIZED")
  const body = await parseValidatedBody(request, preparationUpdateSchema)
  if (!body.ok) return body.response
  const { id } = await context.params
  try {
    return apiSuccess(
      {
        item: await updatePreparationItem(auth.user.id, id, body.data),
      },
      "Preparation updated."
    )
  } catch (error) {
    if (error instanceof PreparationNotFoundError)
      return apiError(error.message, 404, "ITEM_NOT_FOUND")
    if (error instanceof PreparationConflictError)
      return apiError(error.message, 409, "PREPARATION_CONFLICT")
    throw error
  }
}
async function remove(request: NextRequest, context: Context) {
  const auth = await authenticateRequest(request)
  if (!auth) return apiError("Authentication required.", 401, "UNAUTHORIZED")
  const { id } = await context.params
  try {
    await deletePreparationItem(auth.user.id, id)
    return apiSuccess({ id }, "Removed from your preparation.")
  } catch (error) {
    if (error instanceof PreparationNotFoundError)
      return apiError(error.message, 404, "ITEM_NOT_FOUND")
    throw error
  }
}
export const PATCH = withApiGuard(update, {
  rateLimit: { scope: "preparation-update", ...RATE_LIMIT_POLICIES.mutation },
})
export const DELETE = withApiGuard(remove, {
  rateLimit: { scope: "preparation-delete", ...RATE_LIMIT_POLICIES.mutation },
})
