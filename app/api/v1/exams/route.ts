import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { createCustomExamSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

async function handleGetExams(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const track = request.nextUrl.searchParams.get("track")
  const type = request.nextUrl.searchParams.get("type")
  const q = request.nextUrl.searchParams.get("q")
  const limitParam = request.nextUrl.searchParams.get("limit")
  const parsedLimit = limitParam ? Number(limitParam) : undefined

  const exams = await hubDb.exams.list(auth?.user.id ?? null, {
    track,
    type,
    q,
    limit:
      typeof parsedLimit === "number" && Number.isFinite(parsedLimit)
        ? parsedLimit
        : undefined,
  })
  return apiSuccess({ exams }, "Exam catalog retrieved.")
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
