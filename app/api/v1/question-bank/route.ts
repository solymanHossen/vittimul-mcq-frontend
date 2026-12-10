import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { apiError, apiSuccess } from "@/lib/server/response"

const ensurePaperExamSchema = z.object({
  action: z.literal("ENSURE_PAPER_EXAM"),
  paperId: z.string().trim().min(2).max(60),
})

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

  if (folderId) {
    const folderView = await hubDb.questionBank.getFolderView(folderId, q)
    if (!folderView) {
      return apiError("Question bank folder not found.", 404, "FOLDER_NOT_FOUND")
    }
    return apiSuccess(
      {
        folders: [folderView.folder],
        folderView,
        totalVaultQuestions: folderView.folder.totalQuestions,
      },
      "Question bank folder retrieved."
    )
  }

  const vault = await hubDb.questionBank.listFolders(q)
  return apiSuccess(vault, "Question bank vault retrieved.")
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError("Invalid JSON body.", 400, "INVALID_JSON")
  }

  const parsed = ensurePaperExamSchema.safeParse(body)
  if (!parsed.success) {
    return apiError("Invalid request payload.", 422, "VALIDATION_ERROR")
  }

  const ensured = await hubDb.questionBank.ensurePaperExam(
    parsed.data.paperId,
    auth.user.id
  )
  if (!ensured) {
    return apiError("Question paper not found.", 404, "PAPER_NOT_FOUND")
  }

  return apiSuccess(ensured, "Canonical practice exam ready.")
}
