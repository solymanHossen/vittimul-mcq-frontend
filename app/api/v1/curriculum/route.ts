import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"

async function handleGetCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim()
  const examId = (request.nextUrl.searchParams.get("examId") ?? "").trim()
  const subjectId = (request.nextUrl.searchParams.get("subjectId") ?? "").trim()
  const hasPageParams =
    request.nextUrl.searchParams.has("page") ||
    request.nextUrl.searchParams.has("pageSize") ||
    Boolean(q) ||
    Boolean(examId) ||
    Boolean(subjectId)

  if (!hasPageParams) {
    const graph = await hubDb.curriculum.getGraph(auth?.user.id)
    return apiSuccess(
      {
        ...graph,
        pagination: buildPaginationMeta(
          graph.totalSubjects,
          1,
          Math.max(1, graph.totalSubjects)
        ),
      },
      "Curriculum graph retrieved."
    )
  }

  const { page, pageSize, skip } = parsePaginationParams(
    request.nextUrl.searchParams,
    8,
    50
  )

  const graph = await hubDb.curriculum.getGraph(auth?.user.id, {
    q: q || undefined,
    examId: examId || undefined,
    subjectId: subjectId || undefined,
    skip,
    take: pageSize,
  })

  return apiSuccess(
    {
      ...graph,
      pagination: buildPaginationMeta(graph.totalSubjects, page, pageSize),
    },
    "Filtered curriculum retrieved."
  )
}

export const GET = withApiGuard(handleGetCurriculum, {
  rateLimit: { scope: "curriculum-read", ...RATE_LIMIT_POLICIES.read },
})
