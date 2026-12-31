import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  createMistakeRetestExam,
  getWrongAndUnanswered,
} from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const retestSchema = z.object({
  scope: z.enum(["ALL", "LIVE"]).optional().default("ALL"),
  subjectId: z.string().trim().max(60).optional().nullable(),
  maxQuestions: z.coerce.number().int().min(1).max(60).optional().default(20),
})

async function handleGetMistakes(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const sp = request.nextUrl.searchParams
  const rawOutcome = (sp.get("outcome") ?? "WRONG").trim().toUpperCase()
  const outcome =
    rawOutcome === "UNANSWERED" ||
    rawOutcome === "CORRECT" ||
    rawOutcome === "ALL"
      ? rawOutcome
      : "WRONG"
  const rawScope = (sp.get("scope") ?? "ALL").trim().toUpperCase()
  const scope = rawScope === "LIVE" ? "LIVE" : "ALL"
  const subjectId = sp.get("subjectId") ?? null
  const category = sp.get("category") ?? null
  const q = sp.get("q") ?? null
  const limit = Number(sp.get("limit") ?? 50)

  const data = await getWrongAndUnanswered(auth.user.id, {
    outcome,
    scope,
    subjectId,
    category,
    q,
    limit: Number.isFinite(limit) ? limit : 50,
  })

  return apiSuccess(data, "Wrong and unanswered bank retrieved.")
}

async function handlePostMistakeRetest(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const parsed = await parseValidatedBody(request, retestSchema)
  if (!parsed.ok) return parsed.response

  const exam = await createMistakeRetestExam(auth.user.id, parsed.data)
  if (!exam) {
    return apiError(
      "Not enough published questions to generate a mistake retest.",
      400,
      "NO_QUESTIONS"
    )
  }

  return apiSuccess({ exam }, "Mistake retest created.", 201)
}

export const GET = withApiGuard(handleGetMistakes, {
  rateLimit: { scope: "mistakes-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostMistakeRetest, {
  rateLimit: { scope: "mistakes-retest", ...RATE_LIMIT_POLICIES.mutation },
})
