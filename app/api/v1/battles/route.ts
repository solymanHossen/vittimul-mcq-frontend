import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { getHubState, pushUserNotification } from "@/lib/server/hub-store"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"
import type { BattleMatch } from "@/types/domain"

const OPPONENT_POOL = [
  { name: "Baizid Hossen", handle: "@baizid" },
  { name: "Sourav Sarkar", handle: "@sourav" },
  { name: "Safi Rahman", handle: "@safi" },
  { name: "Umme Habiba", handle: "@habiba" },
  { name: "Mahbub Hasan", handle: "@mahbub" },
] as const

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

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const hub = getHubState()
  const matches = hub.battleMatches
    .filter((m) => m.userId === auth.user.id)
    .sort((a, b) => b.playedAtMs - a.playedAtMs)

  return apiSuccess({ matches }, "Battle history retrieved.")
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

  const parsed = battlePostSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const platform = getPlatformState()
  const hub = getHubState()

  if (parsed.data.action === "START") {
    const { subjectId, topicId, questionCount } = parsed.data
    const published = platform.questions.filter((q) => q.status === "PUBLISHED")
    let pool = published
    if (topicId) {
      const byTopic = pool.filter((q) => q.topicId === topicId)
      if (byTopic.length > 0) pool = byTopic
    } else if (subjectId) {
      const topicIds = new Set(
        platform.topics
          .filter((t) => t.subjectId === subjectId)
          .map((t) => t.id)
      )
      const bySubject = pool.filter((q) => topicIds.has(q.topicId))
      if (bySubject.length > 0) pool = bySubject
    }

    const selected = pool.slice(0, Math.min(questionCount, pool.length))
    const opponent =
      OPPONENT_POOL[Math.floor(Math.random() * OPPONENT_POOL.length)] ??
      OPPONENT_POOL[0]
    const subject = platform.subjects.find((s) => s.id === subjectId)
    const topic = platform.topics.find((t) => t.id === topicId)

    return apiSuccess(
      {
        battleId: `bat_${randomUUID().slice(0, 10)}`,
        opponent,
        subjectName: subject?.name ?? "Mixed Track",
        topicName: topic?.name ?? "All Chapters",
        questions: selected.map((q) => ({
          id: q.id,
          statement: q.statement,
          explanation: q.explanation,
          options: q.options,
        })),
      },
      "Match found! Battle ready."
    )
  }

  const {
    opponentName,
    opponentHandle,
    subjectName,
    topicName,
    questionCount,
    userScore,
    opponentScore,
  } = parsed.data

  const outcome: BattleMatch["outcome"] =
    userScore > opponentScore
      ? "WIN"
      : userScore < opponentScore
        ? "LOSS"
        : "DRAW"
  const xpEarned =
    outcome === "WIN"
      ? 35 + userScore * 3
      : outcome === "DRAW"
        ? 20 + userScore * 2
        : 10 + userScore

  const match: BattleMatch = {
    id: `bat_${randomUUID().slice(0, 10)}`,
    userId: auth.user.id,
    userName: auth.user.name || auth.user.email,
    opponentName,
    opponentHandle,
    subjectName,
    topicName,
    questionCount,
    userScore,
    opponentScore,
    outcome,
    xpEarned,
    playedAtMs: Date.now(),
  }

  hub.battleMatches.unshift(match)
  pushUserNotification(auth.user.id, {
    title:
      outcome === "WIN"
        ? `Battle Victory vs ${opponentName}`
        : `Battle Completed vs ${opponentName}`,
    body: `Final score ${userScore}-${opponentScore} in ${subjectName} (+${xpEarned} XP).`,
    href: "/challenges",
  })

  return apiSuccess({ match }, "Battle result recorded.", 201)
}
