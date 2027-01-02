import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { listQuestionBankPapersForPicker } from "@/lib/server/preparation-service"
import {
  getQuestionBankLenses,
  getQuestionsByTopicOrAuthority,
} from "@/lib/server/ecosystem-service"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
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
  const papersOnly =
    request.nextUrl.searchParams.get("papers") === "1" ||
    request.nextUrl.searchParams.get("papers") === "true"
  const lens = (request.nextUrl.searchParams.get("lens") ?? "").trim().toLowerCase()
  const topicId = request.nextUrl.searchParams.get("topicId") ?? undefined
  const authority = request.nextUrl.searchParams.get("authority") ?? undefined
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim() || undefined

  if (papersOnly) {
    const { page, pageSize } = parsePaginationParams(
      request.nextUrl.searchParams,
      6,
      30
    )
    const result = await listQuestionBankPapersForPicker({
      q,
      page,
      pageSize,
    })
    return apiSuccess(result, "Question bank papers retrieved.")
  }

  if (topicId || authority) {
    const isMemoryTest =
      (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
      process.env.USE_PRISMA_IN_TESTS !== "true"
    if (!isMemoryTest) {
      const { hasActiveRankedOrLive } = await getActiveExamLockState(
        auth.user.id,
        Date.now()
      )
      if (hasActiveRankedOrLive) {
        return apiError(
          "Question Bank solutions are paused while a live or friend challenge exam is in progress.",
          403,
          "LIVE_EXAM_IN_PROGRESS"
        )
      }
    }
    const questions = await getQuestionsByTopicOrAuthority({
      topicId,
      authority,
    })
    return apiSuccess({ questions }, "Filtered question bank items retrieved.")
  }

  if (lens === "topics" || lens === "authorities") {
    const lenses = await getQuestionBankLenses({ q })
    return apiSuccess(lenses, "Question bank lenses retrieved.")
  }

  if (paperId) {
    const isMemoryTest =
      (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
      process.env.USE_PRISMA_IN_TESTS !== "true"
    if (!isMemoryTest) {
      const { hasActiveRankedOrLive } = await getActiveExamLockState(
        auth.user.id,
        Date.now()
      )
      if (hasActiveRankedOrLive) {
        return apiError(
          "Question Bank solutions are paused while a live or friend challenge exam is in progress.",
          403,
          "LIVE_EXAM_IN_PROGRESS"
        )
      }
    }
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
  ).trim()
  const { page, pageSize, skip } = parsePaginationParams(
    request.nextUrl.searchParams,
    12,
    60
  )

  const vault = await hubDb.questionBank.listFolders(q, undefined, {
    category: categoryParam || undefined,
    skip,
    take: pageSize,
  })

  return apiSuccess(
    {
      folders: vault.folders,
      totalVaultQuestions: vault.totalVaultQuestions,
      pagination: buildPaginationMeta(vault.totalCount, page, pageSize),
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
