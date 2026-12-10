import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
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

export async function GET(request: NextRequest) {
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

export async function PATCH(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON body.", 400, "INVALID_JSON")
  }
  const parsed = updateUserSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  if (parsed.data.id === auth.user.id && parsed.data.isActive === false) {
    return apiError(
      "You cannot suspend your own active admin account.",
      400,
      "SELF_SUSPEND_FORBIDDEN"
    )
  }

  const updated = await adminDb.users.update(parsed.data.id, {
    role: parsed.data.role,
    isActive: parsed.data.isActive,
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
