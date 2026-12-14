import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"

async function handleGetCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const graph = await hubDb.curriculum.getGraph(auth?.user.id)

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase()
  const hasPageParams =
    request.nextUrl.searchParams.has("page") ||
    request.nextUrl.searchParams.has("pageSize") ||
    Boolean(q)

  if (!hasPageParams) {
    return apiSuccess(
      {
        ...graph,
        pagination: buildPaginationMeta(
          graph.subjects.length,
          1,
          Math.max(1, graph.subjects.length)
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

  const filteredSubjects = q
    ? graph.subjects.filter((subject) => {
        if (subject.name.toLowerCase().includes(q)) return true
        return graph.topics.some(
          (t) =>
            t.subjectId === subject.id &&
            (t.name.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q))
        )
      })
    : graph.subjects

  const total = filteredSubjects.length
  const pagedSubjects = filteredSubjects.slice(skip, skip + pageSize)
  const pagedSubjectIds = new Set(pagedSubjects.map((s) => s.id))
  const pagedTopics = graph.topics.filter((t) =>
    pagedSubjectIds.has(t.subjectId)
  )
  const pagedTopicIds = new Set(pagedTopics.map((t) => t.id))

  return apiSuccess(
    {
      ...graph,
      subjects: pagedSubjects,
      topics: pagedTopics,
      videos: graph.videos.filter((v) => pagedTopicIds.has(v.topicId)),
      topicMastery: graph.topicMastery.filter((m) =>
        pagedTopicIds.has(m.topicId)
      ),
      totalSubjects: total,
      pagination: buildPaginationMeta(total, page, pageSize),
    },
    "Filtered curriculum retrieved."
  )
}

export const GET = withApiGuard(handleGetCurriculum, {
  rateLimit: { scope: "curriculum-read", ...RATE_LIMIT_POLICIES.read },
})
