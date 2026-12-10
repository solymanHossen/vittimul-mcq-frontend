import type {
  Question,
  QuestionRevision,
  TopicPrerequisite,
} from "@/types/domain"

/**
 * DFS Cycle Detection on the TopicPrerequisite Directed Acyclic Graph (DAG).
 * Returns true if adding `topicId -> prerequisiteId` would create a cycle.
 */
export function wouldCreatePrerequisiteCycle(
  existingEdges: readonly TopicPrerequisite[],
  topicId: string,
  prerequisiteId: string
): boolean {
  if (topicId === prerequisiteId) return true

  const adj = new Map<string, string[]>()
  for (const edge of existingEdges) {
    const list = adj.get(edge.topicId) ?? []
    list.push(edge.prerequisiteId)
    adj.set(edge.topicId, list)
  }
  const candidateList = adj.get(topicId) ?? []
  candidateList.push(prerequisiteId)
  adj.set(topicId, candidateList)

  const visited = new Set<string>()
  const stack: string[] = [prerequisiteId]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (current === topicId) return true
    if (visited.has(current)) continue
    visited.add(current)
    const neighbors = adj.get(current) ?? []
    for (const next of neighbors) {
      if (!visited.has(next)) {
        stack.push(next)
      }
    }
  }

  return false
}

/**
 * Deterministic 64-char hex content hash for duplicate question detection
 * that runs identically in browser, edge, and Node tests.
 */
export function computeContentHash(
  statement: string,
  optionLabels: readonly string[]
): string {
  const normalized = [statement, ...optionLabels]
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, " "))
    .join("|")

  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  let h3 = 0x243f6a88
  let h4 = 0xb7e15162
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193)
    h2 = Math.imul(h2 ^ (ch + ((i & 0xff) << 3)), 0x85ebca6b)
    h3 = Math.imul(h3 ^ (ch + i), 0xc2b2ae35)
    h4 = Math.imul(h4 ^ (ch << 2), 0x27d4eb2f)
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0")
  return `${hex(h1)}${hex(h2)}${hex(h3)}${hex(h4)}${hex(h1 ^ h3)}${hex(h2 ^ h4)}${hex(h1 ^ h2)}${hex(h3 ^ h4)}`
}

export interface PublishValidationResult {
  ok: boolean
  errorCode?: "SELF_APPROVAL_FORBIDDEN" | "INVALID_OPTIONS" | "DUPLICATE_HASH"
  message?: string
}

/**
 * Enforces the Self-Approval Guard (`reviewedById !== createdById`), exactly 1 correct option,
 * and contentHash deduplication before minting an immutable QuestionRevision snapshot.
 */
export function validateQuestionPublish(params: {
  question: Question
  reviewerId: string
  allQuestions: readonly Question[]
}): PublishValidationResult {
  const { question, reviewerId, allQuestions } = params

  if (question.createdById === reviewerId) {
    return {
      ok: false,
      errorCode: "SELF_APPROVAL_FORBIDDEN",
      message:
        "Self-approval blocked: reviewer cannot be the same author who created this draft.",
    }
  }

  const correctCount = question.options.filter((o) => o.isCorrect).length
  if (question.options.length < 2 || correctCount !== 1) {
    return {
      ok: false,
      errorCode: "INVALID_OPTIONS",
      message:
        "Question must have at least 2 options with exactly 1 marked as correct.",
    }
  }

  const duplicate = allQuestions.find(
    (q) =>
      q.id !== question.id &&
      q.status === "PUBLISHED" &&
      q.contentHash === question.contentHash
  )
  if (duplicate) {
    return {
      ok: false,
      errorCode: "DUPLICATE_HASH",
      message: `Duplicate question detected (matches published question ${duplicate.id}).`,
    }
  }

  return { ok: true }
}

/** Mints a new immutable QuestionRevision snapshot and increments latestVersion. */
export function publishQuestionImmutable(
  question: Question,
  reviewerId: string,
  nowIso: string
): Question {
  const nextVersion = question.latestVersion + 1
  const revision: QuestionRevision = {
    id: `${question.id}_v${nextVersion}`,
    questionId: question.id,
    version: nextVersion,
    statement: question.statement,
    explanation: question.explanation,
    options: question.options.map((o) => ({ ...o })),
    createdAt: nowIso,
  }

  return {
    ...question,
    status: "PUBLISHED",
    latestVersion: nextVersion,
    reviewedById: reviewerId,
    revisions: [...question.revisions, revision],
  }
}

export function serializeWithBigInt<T>(payload: T): string {
  return JSON.stringify(payload, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value
  )
}
