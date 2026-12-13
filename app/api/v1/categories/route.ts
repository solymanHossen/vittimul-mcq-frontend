import { adminDb } from "@/lib/server/admin-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetCategories() {
  const categories = await adminDb.categories.list(false)
  return apiSuccess({ categories }, "Dynamic exam categories retrieved.")
}

export const GET = withApiGuard(handleGetCategories, {
  rateLimit: { scope: "categories-read", ...RATE_LIMIT_POLICIES.read },
})
