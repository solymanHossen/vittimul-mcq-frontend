import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getRoutineAndTodayAgenda } from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetRoutine(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const sp = request.nextUrl.searchParams
  const dateIso = (sp.get("date") ?? "").trim() || null
  const q = (sp.get("q") ?? "").trim() || null
  const rawView = (sp.get("view") ?? "ALL").trim().toUpperCase()
  const view =
    rawView === "TODAY" || rawView === "UPCOMING" ? rawView : "ALL"

  const categories = (sp.get("categories") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
  const subjects = (sp.get("subjects") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)

  const data = await getRoutineAndTodayAgenda(auth?.user.id ?? null, {
    dateIso,
    categories,
    subjects,
    q,
    view,
  })
  if (sp.has("page") || sp.has("pageSize")) {
    const { page, pageSize } = parsePaginationParams(sp, 12, 60)
    const pagination = buildPaginationMeta(data.items.length, page, pageSize)
    const start = (pagination.page - 1) * pageSize
    return apiSuccess({ ...data, items: data.items.slice(start, start + pageSize), pagination }, "Exam routine retrieved.")
  }
  return apiSuccess(data, "Exam routine retrieved.")
}

export const GET = withApiGuard(handleGetRoutine, {
  rateLimit: { scope: "routine-read", ...RATE_LIMIT_POLICIES.read },
})
