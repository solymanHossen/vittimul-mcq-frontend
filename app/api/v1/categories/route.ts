import { adminDb } from "@/lib/server/admin-db"
import { apiSuccess } from "@/lib/server/response"

export async function GET() {
  const categories = await adminDb.categories.list(false)
  return apiSuccess({ categories }, "Dynamic exam categories retrieved.")
}
