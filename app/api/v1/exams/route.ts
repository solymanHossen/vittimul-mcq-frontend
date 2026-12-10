import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import { createCustomExamSchema } from "@/lib/validators/platform"
import {
  selectDueMicroDrillIds,
  selectFixItQuestionIds,
} from "@/lib/engine/fsrs"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { Exam } from "@/types/domain"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const state = getPlatformState()
  const track = request.nextUrl.searchParams.get("track")
  const type = request.nextUrl.searchParams.get("type")

  let exams = state.exams.filter(
    (e) =>
      e.status === "PUBLISHED" &&
      (e.visibility === "PUBLIC" || (auth && e.ownerId === auth.user.id))
  )

  if (track) {
    exams = exams.filter((e) => e.targetTrack === track)
  }
  if (type) {
    exams = exams.filter((e) => e.type === type)
  }

  return apiSuccess({ exams }, "Exam catalog retrieved.")
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = createCustomExamSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const state = getPlatformState()
  const progressMap = getUserProgressMap(auth.user.id)
  const published = state.questions.filter((q) => q.status === "PUBLISHED")

  const questionIds =
    parsed.data.mode === "FIX_IT_CUSTOM"
      ? selectFixItQuestionIds(progressMap, published, parsed.data.maxQuestions)
      : selectDueMicroDrillIds(
          progressMap,
          published,
          Date.now(),
          parsed.data.maxQuestions
        )

  if (questionIds.length === 0) {
    return apiError("No published questions available.", 400, "NO_QUESTIONS")
  }

  const exam: Exam = {
    id: `exam_${randomUUID().slice(0, 12)}`,
    title:
      parsed.data.mode === "FIX_IT_CUSTOM"
        ? `Fix-It Weak-Area Drill (${questionIds.length} Qs)`
        : `FSRS Due Micro-Drill (${questionIds.length} Qs)`,
    slug: null,
    type: parsed.data.mode,
    targetTrack: "BCS",
    visibility: "PRIVATE",
    ownerId: auth.user.id,
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: Math.max(5, questionIds.length * 2),
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 50,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionIds,
  }

  state.exams.unshift(exam)
  return apiSuccess({ exam }, "Custom drill created.", 201)
}
