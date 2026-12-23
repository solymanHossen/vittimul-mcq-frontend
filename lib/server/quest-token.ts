import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import type { QuestStageId } from "@/types/quest"

const DEV_QUEST_SECRET = "vittimul-mcq-dev-quest-token-secret-min-32-chars"
const QUEST_TOKEN_TTL_MS = 60 * 60 * 1000 // 1 hour

export interface QuestSessionClaims {
  questId: string
  userId: string
  subjectId: string
  subjectName: string
  topicId: string
  topicName: string
  stage: QuestStageId
  defendShield: boolean
  questionIds: string[]
  rescueQuestionIds: string[]
  maxHearts: number | null
  bossMaxHp: number | null
  expMs: number
}

function getQuestSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim()
  if (secret && secret.length >= 32) {
    return `${secret}:quest-v1`
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: AUTH_SECRET must be configured in production.")
  }
  return DEV_QUEST_SECRET
}

function signEncoded(encoded: string): string {
  return createHmac("sha256", getQuestSecret())
    .update(encoded)
    .digest("base64url")
}

export function signQuestSession(
  claims: Omit<QuestSessionClaims, "expMs">,
  ttlMs: number = QUEST_TOKEN_TTL_MS
): string {
  const payload: QuestSessionClaims = {
    ...claims,
    expMs: Date.now() + ttlMs,
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  )
  return `${encoded}.${signEncoded(encoded)}`
}

const VALID_STAGES = new Set<QuestStageId>([
  "LEARN",
  "PRACTICE",
  "BLITZ",
  "BOSS",
])

export function verifyQuestSession(
  token: string,
  expectedUserId: string
): QuestSessionClaims | null {
  if (!token || typeof token !== "string") return null
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expectedSig = signEncoded(encoded)
  const a = Buffer.from(sig, "utf8")
  const b = Buffer.from(expectedSig, "utf8")
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<QuestSessionClaims>

    if (
      typeof parsed.questId !== "string" ||
      typeof parsed.userId !== "string" ||
      parsed.userId !== expectedUserId ||
      typeof parsed.subjectId !== "string" ||
      typeof parsed.subjectName !== "string" ||
      typeof parsed.topicId !== "string" ||
      typeof parsed.topicName !== "string" ||
      !VALID_STAGES.has(parsed.stage as QuestStageId) ||
      typeof parsed.defendShield !== "boolean" ||
      !Array.isArray(parsed.questionIds) ||
      parsed.questionIds.length === 0 ||
      parsed.questionIds.length > 30 ||
      !parsed.questionIds.every((id) => typeof id === "string") ||
      !Array.isArray(parsed.rescueQuestionIds) ||
      parsed.rescueQuestionIds.length > 5 ||
      !parsed.rescueQuestionIds.every((id) => typeof id === "string") ||
      typeof parsed.expMs !== "number" ||
      parsed.expMs <= Date.now()
    ) {
      return null
    }

    return parsed as QuestSessionClaims
  } catch {
    return null
  }
}
