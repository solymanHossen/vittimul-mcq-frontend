import type { NextRequest } from "next/server"
import { z } from "zod"
import { isAdminRole } from "@/auth.config"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"

const updateUserSchema = z.object({
  id: z.string().trim().min(2).max(60),
  role: z
    .enum(["STUDENT", "TEACHER", "INSTRUCTOR", "MODERATOR", "ADMIN"])
    .optional(),
  isActive: z.boolean().optional(),
})

async function handleGetUsers(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/users",
  })
  if (!auth.ok) return auth.response

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim() || undefined
  const { page, pageSize } = parsePaginationParams(
    request.nextUrl.searchParams,
    20,
    100
  )
  const { users: pagedUsers, total } = await adminDb.users.listPaginated(
    q,
    page,
    pageSize
  )
  return apiSuccess(
    {
      users: pagedUsers,
      pagination: buildPaginationMeta(total, page, pageSize),
    },
    "Users retrieved."
  )
}

async function handlePatchUser(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/users",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, updateUserSchema)
  if (!body.ok) return body.response

  if (body.data.id === auth.user.id && body.data.isActive === false) {
    return apiError(
      "You cannot suspend your own active admin account.",
      400,
      "SELF_SUSPEND_FORBIDDEN"
    )
  }

  if (
    body.data.id === auth.user.id &&
    body.data.role &&
    !isAdminRole(body.data.role)
  ) {
    return apiError(
      "You cannot demote your own active admin role.",
      400,
      "SELF_DEMOTE_FORBIDDEN"
    )
  }

  const result = await adminDb.users.update(body.data.id, {
    role: body.data.role,
    isActive: body.data.isActive,
    actorRole: auth.user.role,
  })
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  const updated = result.user
  await recordAuditEvent({
    request,
    action: "ADMIN_USER_UPDATED",
    severity: "WARN",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      targetUserId: updated.id,
      role: updated.role,
      isActive: updated.isActive,
    },
  })

  return apiSuccess({ user: updated }, "User updated.")
}

export const GET = withApiGuard(handleGetUsers, {
  rateLimit: { scope: "admin-users-read", ...RATE_LIMIT_POLICIES.read },
})

export const PATCH = withApiGuard(handlePatchUser, {
  rateLimit: { scope: "admin-users-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
