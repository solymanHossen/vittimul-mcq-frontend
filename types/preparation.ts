import type { PaginationMeta } from "@/lib/pagination"

export type PreparationKind = "STUDY" | "EXAM" | "PRACTICE" | "REVIEW"
export type PreparationCreateInput =
  | { kind: "STUDY"; subjectId: string; topicId?: string }
  | { kind: "EXAM"; examId: string }
  | {
      kind: "PRACTICE"
      subjectId: string
      topicId?: string
      questionCount: number
      difficulty?: number
    }
  | { kind: "REVIEW"; deckId: string }

export function buildPreparationConfigKey(
  input: PreparationCreateInput
): string {
  if (input.kind === "EXAM") return `EXAM:${input.examId}`
  if (input.kind === "REVIEW") return `REVIEW:${input.deckId}`
  return `${input.kind}:${input.subjectId}:${input.topicId ?? ""}${
    input.kind === "PRACTICE"
      ? `:${input.questionCount}:${input.difficulty ?? ""}`
      : ""
  }`
}

export interface PreparationItem {
  id: string
  kind: PreparationKind
  configKey?: string
  title: string
  subtitle?: string
  href: string
  completed: boolean
  available?: boolean
  createdAtMs: number
  updatedAtMs: number
  subjectId?: string
  topicId?: string
  questionCount?: number
  difficulty?: number
  examId?: string
  deckId?: string
}

export interface PreparationListResponse {
  items: PreparationItem[]
  counts: {
    all: number
    study: number
    exam: number
    practice: number
    review: number
    completed: number
  }
  pagination: PaginationMeta
}

export interface PreparationSavedKeyEntry {
  id: string
  completed: boolean
}

export interface PreparationKeysResponse {
  keys: Record<string, PreparationSavedKeyEntry>
  activeCount: number
}
