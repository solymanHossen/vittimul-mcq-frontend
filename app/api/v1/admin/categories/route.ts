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
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

function isAdmin(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(32).optional(),
  description: z.string().trim().max(255).optional(),
  order: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
})

async function handleGetCategories(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role) && auth.user.role !== "TEACHER") {
    return apiError("Staff privileges required.", 403, "FORBIDDEN")
  }

  const categories = await adminDb.categories.list(true)
  return apiSuccess({ categories }, "Categories retrieved.")
}

async function handleCreateCategory(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isAdmin(auth.user.role)) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { endpoint: "/api/v1/admin/categories", method: "POST" },
    })
    return apiError("Admin privileges required.", 403, "FORBIDDEN")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON body.", 400, "INVALID_JSON")
  }

  const parsed = createCategorySchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const category = await adminDb.categories.create(parsed.data)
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
