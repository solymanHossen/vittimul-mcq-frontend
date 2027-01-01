import type { FsrsRating, OptionKey, QuestionOption } from "@/types/domain"

export type DeckCardState = "NEW" | "RELEARN" | "DUE" | "MASTERED"

export interface StudyDeckSummary {
  id: string
  name: string
  description: string
  accentColor: string
  iconKey: string
  categoryId: string | null
  categoryName: string | null
  categoryCode: string | null
  newCount: number
  learningCount: number
  dueCount: number
  totalCards: number
  updatedAt: string
}

export interface StudyDeckCardQuestion {
  id: string
  topicId: string
  topicName: string
  subjectId: string
  subjectName: string
  statement: string
  explanation: string
  difficulty: number
  examSourceNames: string[]
  options: Array<QuestionOption & { optionKey: OptionKey }>
}

export interface StudyDeckCardItem {
  id: string
  deckId: string
  kind: "MCQ" | "CUSTOM"
  questionId: string | null
  front: string
  back: string
  note: string
  repetitions: number
  intervalDays: number
  mistakeCount: number
  nextReviewAtMs: number
  lastReviewedAtMs: number | null
  cardState: DeckCardState
  intervalPreviews: Record<FsrsRating, string>
  isBookmarked: boolean
  question: StudyDeckCardQuestion | null
}

export interface FavoriteQuestionItem {
  questionId: string
  statement: string
  explanation: string
  difficulty: number
  topicId: string
  topicName: string
  subjectId: string
  subjectName: string
  examSourceNames: string[]
  options: QuestionOption[]
  mistakeCount: number
  repetitions: number
  intervalDays: number
  isDue: boolean
  savedAt: string
  deckIds: string[]
}

export interface BrowseDeckCardItem extends StudyDeckCardItem {
  deckName: string
}

export interface DeckFutureDuePoint {
  dayLabel: string
  count: number
  isToday: boolean
}

export interface DeckOverviewPayload {
  today: {
    reviewedCount: number
    studySec: number
    avgSecPerCard: number
  }
  cardCounts: {
    newCount: number
    learningCount: number
    youngCount: number
    matureCount: number
    totalCards: number
  }
  futureDue: DeckFutureDuePoint[]
  retentionPct: number | null
  suggestedDeckPaths?: string[]
  activeLiveExam?: {
    examId: string
    title: string
    attemptId: string
    expiresAtMs: number
  } | null
  cards?: BrowseDeckCardItem[]
}
