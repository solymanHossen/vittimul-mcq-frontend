import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z.string().trim().min(2).max(32).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Use a valid hex color like #4736e6")
    .optional(),
  brandIcon: z.string().trim().min(2).max(40).optional(),
  description: z.string().trim().max(255).optional(),
  order: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
})

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handleUpdateCategory(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/categories/[id]",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, updateCategorySchema)
  if (!body.ok) return body.response

  const { id } = await context.params
  const category = await adminDb.categories.update(id, body.data)
  if (!category) {
    return apiError("Category not found.", 404, "CATEGORY_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_CATEGORY_UPDATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { categoryId: category.id, code: category.code },
  })

  return apiSuccess({ category }, "Category updated.")
}

async function handleDeleteCategory(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/categories/[id]",
  })
  if (!auth.ok) return auth.response

  const { id } = await context.params
  const ok = await adminDb.categories.remove(id)
  if (!ok) {
    return apiError("Category not found.", 404, "CATEGORY_NOT_FOUND")
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_CATEGORY_DELETED",
    severity: "WARN",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { categoryId: id },
  })

  return apiSuccess({ deleted: true, id }, "Category deleted.")
}

export const PATCH = withApiGuard(handleUpdateCategory, {
  rateLimit: { scope: "admin-categories-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const DELETE = withApiGuard(handleDeleteCategory, {
  rateLimit: { scope: "admin-categories-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
