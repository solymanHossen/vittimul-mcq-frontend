import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"
import { parsePaginationParams } from "@/lib/pagination"
import {
  addPreparationItem,
  clearCompletedPreparationItems,
  listPreparationItems,
  listPreparationKeys,
  preparationCreateSchema,
  preparationKindSchema,
  preparationStatusSchema,
  PreparationNotFoundError,
} from "@/lib/server/preparation-service"

async function list(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) return apiError("Authentication required.", 401, "UNAUTHORIZED")
  const sp = request.nextUrl.searchParams
  if (sp.get("keysOnly") === "1" || sp.get("keysOnly") === "true") {
    return apiSuccess(
      await listPreparationKeys(auth.user.id),
      "Preparation saved keys retrieved."
    )
  }
  const kind = preparationKindSchema.safeParse(
    (sp.get("kind") ?? "ALL").trim().toUpperCase()
  )
  const status = preparationStatusSchema.safeParse(
    (sp.get("status") ?? "ALL").trim().toUpperCase()
  )
  if (!kind.success || !status.success)
    return apiError("Invalid preparation filter.", 400, "INVALID_FILTER")
  const q = (sp.get("q") ?? "").trim().slice(0, 80)
  const pinnedOnly =
    sp.get("pinnedOnly") === "1" || sp.get("pinnedOnly") === "true"
  return apiSuccess(
    await listPreparationItems(auth.user.id, {
      kind: kind.data,
      status: status.data,
      pinnedOnly,
      q: q || undefined,
      ...parsePaginationParams(sp, 12, 60),
    }),
    "Preparation retrieved."
  )
}

async function create(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) return apiError("Authentication required.", 401, "UNAUTHORIZED")
  const body = await parseValidatedBody(request, preparationCreateSchema)
  if (!body.ok) return body.response
  try {
    return apiSuccess(
      { item: await addPreparationItem(auth.user.id, body.data) },
      "Saved to your preparation.",
      201
    )
  } catch (error) {
    if (error instanceof PreparationNotFoundError)
      return apiError(error.message, 404, "ITEM_NOT_FOUND")
    throw error
  }
}

async function clearCompleted(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) return apiError("Authentication required.", 401, "UNAUTHORIZED")
  const scope = (request.nextUrl.searchParams.get("scope") ?? "")
    .trim()
    .toLowerCase()
  if (scope !== "completed") {
    return apiError(
      "Specify scope=completed to clear completed preparation items.",
      400,
      "INVALID_SCOPE"
    )
  }
  const deletedCount = await clearCompletedPreparationItems(auth.user.id)
  return apiSuccess(
    { deletedCount },
    "Completed preparation items cleared."
  )
}

export const GET = withApiGuard(list, {
  rateLimit: { scope: "preparation-read", ...RATE_LIMIT_POLICIES.read },
})
export const POST = withApiGuard(create, {
  rateLimit: { scope: "preparation-write", ...RATE_LIMIT_POLICIES.mutation },
})
export const DELETE = withApiGuard(clearCompleted, {
  rateLimit: { scope: "preparation-clear", ...RATE_LIMIT_POLICIES.mutation },
})
