import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const folderId = request.nextUrl.searchParams.get("folderId") ?? undefined
  const paperId = request.nextUrl.searchParams.get("paperId") ?? undefined
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim() || undefined

  if (paperId) {
    const data = await hubDb.questionBank.getPaperWithQuestions(paperId)
    if (!data) {
      return apiError("Question paper not found.", 404, "PAPER_NOT_FOUND")
    }
    return apiSuccess(data, "Question paper retrieved.")
  }

  const vault = await hubDb.questionBank.listFolders(q, folderId)
  return apiSuccess(vault, "Question bank vault retrieved.")
}
