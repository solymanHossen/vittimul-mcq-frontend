import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { createCustomExamSchema } from "@/lib/validators/platform"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

export async function GET(request: NextRequest) {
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

  const exam = await hubDb.exams.createCustom(auth.user.id, parsed.data)
  if (!exam) {
    return apiError("No published questions available.", 400, "NO_QUESTIONS")
  }

  return apiSuccess({ exam }, "Custom drill created.", 201)
}
