import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"

const DEV_BATTLE_SECRET = "vittimul-mcq-dev-battle-token-secret-min-32-chars"
const BATTLE_TOKEN_TTL_MS = 60 * 60 * 1000 // 1 hour

export interface BattleSessionClaims {
  battleId: string
  userId: string
  opponentName: string
  opponentHandle: string
  subjectName: string
  topicName: string
  questionIds: string[]
  expMs: number
}

function getBattleSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim()
  if (secret && secret.length >= 32) {
    return `${secret}:battle-v1`
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: AUTH_SECRET must be configured in production.")
  }
  return DEV_BATTLE_SECRET
}

function signPayload(encoded: string): string {
  return createHmac("sha256", getBattleSecret())
    .update(encoded)
    .digest("base64url")
}

export function signBattleSession(
  claims: Omit<BattleSessionClaims, "expMs">,
  ttlMs: number = BATTLE_TOKEN_TTL_MS
): string {
  const payload: BattleSessionClaims = {
    ...claims,
    expMs: Date.now() + ttlMs,
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  )
  const sig = signPayload(encoded)
  return `${encoded}.${sig}`
}

export function verifyBattleSession(
  token: string,
  expectedUserId: string
): BattleSessionClaims | null {
  if (!token || typeof token !== "string") return null
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expectedSig = signPayload(encoded)
  const a = Buffer.from(sig, "utf8")
  const b = Buffer.from(expectedSig, "utf8")
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<BattleSessionClaims>

    if (
      typeof parsed.battleId !== "string" ||
      typeof parsed.userId !== "string" ||
      parsed.userId !== expectedUserId ||
      typeof parsed.opponentName !== "string" ||
      typeof parsed.opponentHandle !== "string" ||
      typeof parsed.subjectName !== "string" ||
      typeof parsed.topicName !== "string" ||
      !Array.isArray(parsed.questionIds) ||
      parsed.questionIds.length === 0 ||
      parsed.questionIds.length > 100 ||
      !parsed.questionIds.every((id) => typeof id === "string") ||
      typeof parsed.expMs !== "number" ||
      parsed.expMs <= Date.now()
    ) {
      return null
    }

    return parsed as BattleSessionClaims
  } catch {
    return null
  }
}

export function computeBattleOpponentCorrect(
  battleId: string,
  questionId: string,
  index: number
): boolean {
  const qCode = questionId.charCodeAt(questionId.length - 1) || 1
  const bCode = battleId.charCodeAt(battleId.length - 1) || 2
  return (qCode + bCode + index) % 3 !== 0
}
