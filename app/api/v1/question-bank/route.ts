import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"

const ensurePaperExamSchema = z.object({
  action: z.literal("ENSURE_PAPER_EXAM"),
  paperId: z.string().trim().min(2).max(60),
})

async function handleGetQuestionBank(request: NextRequest) {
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

  const categoryParam = (
    request.nextUrl.searchParams.get("category") ?? ""
  )
    .trim()
    .toUpperCase()
  const { page, pageSize, skip } = parsePaginationParams(
    request.nextUrl.searchParams,
    12,
    60
  )

  const vault = await hubDb.questionBank.listFolders(q)
  const filteredFolders =
    categoryParam && categoryParam !== "ALL"
      ? vault.folders.filter(
          (f) =>
            f.category.toUpperCase() === categoryParam ||
            f.categoryId === request.nextUrl.searchParams.get("category")
        )
      : vault.folders

  const total = filteredFolders.length
  const pagedFolders = filteredFolders.slice(skip, skip + pageSize)

  return apiSuccess(
    {
      folders: pagedFolders,
      totalVaultQuestions: vault.totalVaultQuestions,
      pagination: buildPaginationMeta(total, page, pageSize),
    },
    "Question bank vault retrieved."
  )
}

async function handlePostQuestionBank(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, ensurePaperExamSchema)
  if (!body.ok) {
    return body.response
  }

  const ensured = await hubDb.questionBank.ensurePaperExam(
    body.data.paperId,
    auth.user.id
  )
  if (!ensured) {
    return apiError("Question paper not found.", 404, "PAPER_NOT_FOUND")
  }

  return apiSuccess(ensured, "Canonical practice exam ready.")
}

export const GET = withApiGuard(handleGetQuestionBank, {
  rateLimit: { scope: "question-bank-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostQuestionBank, {
  rateLimit: { scope: "question-bank-write", ...RATE_LIMIT_POLICIES.mutation },
})
