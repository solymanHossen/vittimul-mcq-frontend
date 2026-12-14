import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess, parseValidatedBody } from "@/lib/server/response"

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(32).optional(),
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

async function handleGetCategories(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/categories",
  })
  if (!auth.ok) return auth.response

  const categories = await adminDb.categories.list(true)
  return apiSuccess({ categories }, "Categories retrieved.")
}

async function handleCreateCategory(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/categories",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, createCategorySchema)
  if (!body.ok) return body.response

  const category = await adminDb.categories.create(body.data)
  await recordAuditEvent({
    request,
    action: "ADMIN_CATEGORY_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { categoryId: category.id, code: category.code },
  })

  return apiSuccess({ category }, "Category created.", 201)
}

export const GET = withApiGuard(handleGetCategories, {
  rateLimit: { scope: "admin-categories-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateCategory, {
  rateLimit: { scope: "admin-categories-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
