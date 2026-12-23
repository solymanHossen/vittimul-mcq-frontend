import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

const startBattleSchema = z.object({
  action: z.literal("START"),
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  questionCount: z.number().int().min(3).max(50).default(10),
})

const answerBattleSchema = z.object({
  action: z.literal("ANSWER"),
  battleToken: z.string().min(16).max(8192),
  questionId: z.string().min(1).max(60),
  optionKey: z.enum(["A", "B", "C", "D"]),
})

const completeBattleSchema = z.object({
  action: z.literal("COMPLETE"),
  battleToken: z.string().min(16).max(8192),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(60),
        optionKey: z.enum(["A", "B", "C", "D"]),
      })
    )
    .max(50),
})

const battlePostSchema = z.discriminatedUnion("action", [
  startBattleSchema,
  answerBattleSchema,
  completeBattleSchema,
])

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

async function handleGetBattles(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const matches = await hubDb.battles.listByUser(auth.user.id)
  return apiSuccess({ matches }, "Battle history retrieved.")
}

async function handlePostBattle(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const parsed = await parseValidatedBody(request, battlePostSchema)
  if (!parsed.ok) return parsed.response

  if (!isMemoryTestMode()) {
    const { hasActiveRankedOrLive } = await getActiveExamLockState(
      auth.user.id,
      Date.now()
    )
    if (hasActiveRankedOrLive) {
      return apiError(
        "Battle Arena is paused while a live or friend challenge exam is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  if (parsed.data.action === "START") {
    const started = await hubDb.battles.startMatch(auth.user.id, parsed.data)
    return apiSuccess(started, "Match found! Battle ready.")
  }

  if (parsed.data.action === "ANSWER") {
    const result = await hubDb.battles.checkAnswer(
      auth.user.id,
      parsed.data.battleToken,
      parsed.data.questionId,
      parsed.data.optionKey
    )
    if (!result.ok) {
      return apiError(result.message, result.status, result.code)
    }
    return apiSuccess(result.data, "Answer checked.")
  }

  const completed = await hubDb.battles.completeMatch(
    auth.user.id,
    auth.user.name?.trim() || "Aspirant",
    parsed.data.battleToken,
    parsed.data.answers
  )
  if (!completed.ok) {
    return apiError(completed.message, completed.status, completed.code)
  }
  return apiSuccess({ match: completed.match }, "Battle result recorded.", 201)
}

export const GET = withApiGuard(handleGetBattles, {
  rateLimit: { scope: "battles-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostBattle, {
  rateLimit: { scope: "battles-write", ...RATE_LIMIT_POLICIES.mutation },
})
