import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

function isAdmin(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

const updateUserSchema = z.object({
  id: z.string().trim().min(2).max(60),
  role: z
    .enum(["STUDENT", "TEACHER", "INSTRUCTOR", "MODERATOR", "ADMIN"])
    .optional(),
  isActive: z.boolean().optional(),
})

async function handleGetUsers(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim() || undefined
  const users = await adminDb.users.list(q)
  return apiSuccess({ users }, "Users retrieved.")
}

async function handlePatchUser(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const body = await parseValidatedBody(request, updateUserSchema)
  if (!body.ok) {
    return body.response
  }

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
    !isAdmin(body.data.role)
  ) {
    return apiError(
      "You cannot demote your own active admin role.",
      400,
      "SELF_DEMOTE_FORBIDDEN"
    )
  }

  const updated = await adminDb.users.update(body.data.id, {
    role: body.data.role,
    isActive: body.data.isActive,
  })
  if (!updated) {
    return apiError("User not found.", 404, "USER_NOT_FOUND")
  }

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
