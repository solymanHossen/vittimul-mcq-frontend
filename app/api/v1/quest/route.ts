import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/lib/server/auth-service"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import {
  checkQuestAnswer,
  completeQuestRun,
  getQuestHint,
  getQuestOverview,
  startQuestRescue,
  startQuestRun,
  verifyQuestRescue,
} from "@/lib/server/quest-service"

const stageEnum = z.enum(["LEARN", "PRACTICE", "BLITZ", "BOSS"])
const optionKeyEnum = z.enum(["A", "B", "C", "D"])

const startQuestSchema = z.object({
  action: z.literal("START"),
  subjectId: z.string().min(1).max(60),
  topicId: z.string().min(1).max(60),
  stage: stageEnum,
  defendShield: z.boolean().optional(),
})

const hintQuestSchema = z.object({
  action: z.literal("HINT"),
  questToken: z.string().min(16).max(8192),
  questionId: z.string().min(1).max(60),
  hintType: z.enum(["FIFTY_FIFTY", "MNEMONIC"]),
})

const answerQuestSchema = z.object({
  action: z.literal("ANSWER"),
  questToken: z.string().min(16).max(8192),
  questionId: z.string().min(1).max(60),
  optionKey: optionKeyEnum,
})

const rescueStartSchema = z.object({
  action: z.literal("RESCUE_START"),
  questToken: z.string().min(16).max(8192),
})

const rescueVerifySchema = z.object({
  action: z.literal("RESCUE_VERIFY"),
  questToken: z.string().min(16).max(8192),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(60),
        optionKey: optionKeyEnum,
      })
    )
    .max(5),
})

const completeQuestSchema = z.object({
  action: z.literal("COMPLETE"),
  questToken: z.string().min(16).max(8192),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(60),
        optionKey: optionKeyEnum.nullable(),
        timeSpentSec: z.number().min(0).max(600).optional(),
      })
    )
    .max(30),
})

const questPostSchema = z.discriminatedUnion("action", [
  startQuestSchema,
  hintQuestSchema,
  answerQuestSchema,
  rescueStartSchema,
  rescueVerifySchema,
  completeQuestSchema,
])

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

async function handleGetQuest(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const subjectId = request.nextUrl.searchParams.get("subjectId") ?? undefined
  const category = request.nextUrl.searchParams.get("category") ?? undefined

  const overview = await getQuestOverview(auth.user.id, {
    subjectId,
    category,
  })
  return apiSuccess(overview, "Subject Quest overview retrieved.")
}

async function handlePostQuest(request: NextRequest) {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth.response

  const parsed = await parseValidatedBody(request, questPostSchema)
  if (!parsed.ok) return parsed.response

  if (!isMemoryTestMode()) {
    const { hasActiveRankedOrLive } = await getActiveExamLockState(
      auth.user.id,
      Date.now()
    )
    if (hasActiveRankedOrLive) {
      return apiError(
        "Subject Quest is paused while a live or friend challenge exam is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  switch (parsed.data.action) {
    case "START": {
      const res = await startQuestRun(auth.user.id, {
        subjectId: parsed.data.subjectId,
        topicId: parsed.data.topicId,
        stage: parsed.data.stage,
        defendShield: parsed.data.defendShield,
      })
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Quest stage ready.")
    }
    case "HINT": {
      const res = await getQuestHint(
        auth.user.id,
        parsed.data.questToken,
        parsed.data.questionId,
        parsed.data.hintType
      )
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Lifeline hint activated.")
    }
    case "ANSWER": {
      const res = await checkQuestAnswer(
        auth.user.id,
        parsed.data.questToken,
        parsed.data.questionId,
        parsed.data.optionKey
      )
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Answer checked.")
    }
    case "RESCUE_START": {
      const res = await startQuestRescue(auth.user.id, parsed.data.questToken)
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Mistake Rescue challenge ready.")
    }
    case "RESCUE_VERIFY": {
      const res = await verifyQuestRescue(
        auth.user.id,
        parsed.data.questToken,
        parsed.data.answers
      )
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Mistake Rescue verified.")
    }
    case "COMPLETE": {
      const res = await completeQuestRun(
        auth.user.id,
        parsed.data.questToken,
        parsed.data.answers
      )
      if (!res.ok) return apiError(res.message, res.status, res.code)
      return apiSuccess(res.data, "Quest run completed.", 201)
    }
  }
}

export const GET = withApiGuard(handleGetQuest, {
  rateLimit: { scope: "quest-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostQuest, {
  rateLimit: { scope: "quest-write", ...RATE_LIMIT_POLICIES.mutation },
})
