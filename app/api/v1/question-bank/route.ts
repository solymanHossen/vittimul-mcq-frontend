import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { getHubState } from "@/lib/server/hub-store"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const hub = getHubState()
  const platform = getPlatformState()
  const folderId = request.nextUrl.searchParams.get("folderId")
  const paperId = request.nextUrl.searchParams.get("paperId")
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase()

  const published = platform.questions.filter((item) => item.status === "PUBLISHED")

  if (paperId) {
    const folder = hub.questionBankFolders.find((f) =>
      f.papers.some((p) => p.id === paperId)
    )
    const paper = folder?.papers.find((p) => p.id === paperId)
    if (!folder || !paper) {
      return apiError("Question paper not found.", 404, "PAPER_NOT_FOUND")
    }

    const topicIdsBySubject = new Set(
      platform.topics
        .filter((t) => paper.subjectIds.includes(t.subjectId))
        .map((t) => t.id)
    )

    const matched = published.filter(
      (item) =>
        item.examSourceNames.some((s) =>
          s.toLowerCase().includes(paper.sourceTag.toLowerCase())
        ) || topicIdsBySubject.has(item.topicId)
    )
    const questions = (matched.length > 0 ? matched : published).map((item) => {
      const topic = platform.topics.find((t) => t.id === item.topicId)
      const subject = platform.subjects.find((s) => s.id === topic?.subjectId)
      return {
        id: item.id,
        statement: item.statement,
        explanation: item.explanation,
        difficulty: item.difficulty,
        topicName: topic?.name ?? "General",
        subjectName: subject?.name ?? "General",
        examSourceNames: item.examSourceNames,
        options: item.options,
      }
    })

    return apiSuccess({ folder, paper, questions }, "Question paper retrieved.")
  }

  let folders = hub.questionBankFolders
  if (folderId) {
    folders = folders.filter((f) => f.id === folderId)
  }
  if (q) {
    folders = folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.shortCode.toLowerCase().includes(q) ||
        f.subtitle.toLowerCase().includes(q) ||
        f.papers.some((p) => p.title.toLowerCase().includes(q))
    )
  }

  return apiSuccess(
    {
      folders,
      totalVaultQuestions: hub.questionBankFolders.reduce(
        (sum, f) => sum + f.totalQuestions,
        0
      ),
    },
    "Question bank vault retrieved."
  )
}
