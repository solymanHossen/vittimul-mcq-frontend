import type { PaginationMeta } from "@/lib/pagination"

export type PreparationKind =
  | "STUDY"
  | "EXAM"
  | "PRACTICE"
  | "REVIEW"
  | "PAPER"
  | "MISTAKES"

export interface PreparationPlannerFields {
  pinned?: boolean
  targetDate?: string | null
  note?: string | null
}

export type PreparationCreateInput =
  | ({ kind: "STUDY"; subjectId: string; topicId?: string } & PreparationPlannerFields)
  | ({ kind: "EXAM"; examId: string } & PreparationPlannerFields)
  | ({
      kind: "PRACTICE"
      subjectId: string
      topicId?: string
      questionCount: number
      difficulty?: number
    } & PreparationPlannerFields)
  | ({ kind: "REVIEW"; deckId: string } & PreparationPlannerFields)
  | ({ kind: "PAPER"; paperId: string } & PreparationPlannerFields)
  | ({
      kind: "MISTAKES"
      subjectId?: string
      questionCount: number
    } & PreparationPlannerFields)

export interface PreparationUpdateInput {
  completed?: boolean
  pinned?: boolean
  targetDate?: string | null
  note?: string | null
  questionCount?: number
  difficulty?: number | null
}

export function buildPreparationConfigKey(
  input: PreparationCreateInput
): string {
  if (input.kind === "EXAM") return `EXAM:${input.examId}`
  if (input.kind === "REVIEW") return `REVIEW:${input.deckId}`
  if (input.kind === "PAPER") return `PAPER:${input.paperId}`
  if (input.kind === "MISTAKES") {
    return `MISTAKES:${input.subjectId ?? "ALL"}:${input.questionCount}`
  }
  return `${input.kind}:${input.subjectId}:${input.topicId ?? ""}${
    input.kind === "PRACTICE"
      ? `:${input.questionCount}:${input.difficulty ?? ""}`
      : ""
  }`
}

export interface PreparationLiveMeta {
  attemptCount?: number
  inProgressAttemptId?: string | null
  bestScoreCenti?: number | null
  hasSealedResult?: boolean
  startsAtMs?: number | null
  masteryPercent?: number | null
  videosWatched?: number
  videosTotal?: number
  dueCards?: number
  newCards?: number
  totalCards?: number
  isRead?: boolean
  paperExamId?: string | null
  mistakeCount?: number
  readyToComplete?: boolean
}

export interface PreparationItem {
  id: string
  kind: PreparationKind
  configKey?: string
  title: string
  subtitle?: string
  href: string
  completed: boolean
  pinned: boolean
  targetDateIso: string | null
  note: string | null
  available?: boolean
  live?: PreparationLiveMeta
  createdAtMs: number
  updatedAtMs: number
  subjectId?: string
  topicId?: string
  questionCount?: number
  difficulty?: number
  examId?: string
  deckId?: string
  paperId?: string
}

export interface PreparationListResponse {
  items: PreparationItem[]
  counts: {
    all: number
    study: number
    exam: number
    practice: number
    review: number
    paper: number
    mistakes: number
    completed: number
    pinned: number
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
