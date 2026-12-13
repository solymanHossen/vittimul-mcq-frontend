import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const startBattleSchema = z.object({
  action: z.literal("START"),
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  questionCount: z.number().int().min(3).max(100).default(10),
})

const completeBattleSchema = z.object({
  action: z.literal("COMPLETE"),
  opponentName: z.string().min(1).max(100),
  opponentHandle: z.string().min(1).max(60),
  subjectName: z.string().min(1).max(120),
  topicName: z.string().min(1).max(120),
  questionCount: z.number().int().min(1).max(100),
  userScore: z.number().int().min(0).max(100),
  opponentScore: z.number().int().min(0).max(100),
})

const battlePostSchema = z.discriminatedUnion("action", [
  startBattleSchema,
  completeBattleSchema,
])

async function handleGetBattles(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const matches = await hubDb.battles.listByUser(auth.user.id)
  return apiSuccess({ matches }, "Battle history retrieved.")
}

async function handlePostBattle(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = battlePostSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  if (parsed.data.action === "START") {
    const started = await hubDb.battles.startMatch(auth.user.id, parsed.data)
    return apiSuccess(started, "Match found! Battle ready.")
  }

  const match = await hubDb.battles.recordMatch(
    auth.user.id,
    auth.user.name || auth.user.email,
    parsed.data
  )
  return apiSuccess({ match }, "Battle result recorded.", 201)
}

export const GET = withApiGuard(handleGetBattles, {
  rateLimit: { scope: "battles-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostBattle, {
  rateLimit: { scope: "battles-write", ...RATE_LIMIT_POLICIES.mutation },
})
