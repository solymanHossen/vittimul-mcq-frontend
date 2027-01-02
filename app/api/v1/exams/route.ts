import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb, isMemoryTestMode } from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { createCustomExamSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"

async function handleGetExams(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const sp = request.nextUrl.searchParams
  const track = sp.get("track")
  const type = sp.get("type")
  const tab = sp.get("tab")
  const attemptStatus = sp.get("attemptStatus")
  const q = sp.get("q")
  const { page, pageSize } = parsePaginationParams(sp, 8, 60)

  const result = await hubDb.exams.listPaginated(auth?.user.id ?? null, {
    track,
    type,
    tab,
    attemptStatus,
    q,
    page,
    pageSize,
  })
  return apiSuccess(
    {
      exams: result.exams,
      counts: result.counts,
      pagination: buildPaginationMeta(
        result.total,
        result.page,
        result.pageSize
      ),
    },
    "Exam catalog retrieved."
  )
}

async function handlePostExam(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, createCustomExamSchema)
  if (!body.ok) {
    return body.response
  }

  if (!isMemoryTestMode()) {
    const { hasActiveRankedOrLive } = await getActiveExamLockState(
      auth.user.id,
      Date.now()
    )
    if (hasActiveRankedOrLive) {
      return apiError(
        "Custom drills are paused while a live or friend challenge exam is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  const exam = await hubDb.exams.createCustom(auth.user.id, body.data)
  if (!exam) {
    return apiError("No published questions available.", 400, "NO_QUESTIONS")
  }

  return apiSuccess({ exam }, "Custom drill created.", 201)
}

export const GET = withApiGuard(handleGetExams, {
  rateLimit: { scope: "exams-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostExam, {
  rateLimit: { scope: "exams-create", ...RATE_LIMIT_POLICIES.mutation },
})
