export type QuestStageId = "LEARN" | "PRACTICE" | "BLITZ" | "BOSS"

export type QuestSubjectRank = "BRONZE" | "SILVER" | "GOLD" | "GRANDMASTER"

export type QuestTopicStatus =
  | "LOCKED"
  | "UNLOCKED"
  | "IN_PROGRESS"
  | "CONQUERED"
  | "SHIELD_WEAK"

export interface QuestSubjectCard {
  id: string
  name: string
  slug: string
  order: number
  topicCount: number
  questionCount: number
  conqueredCount: number
  shieldWeakCount: number
  masteryPercent: number
  rank: QuestSubjectRank
  nextTopicId: string | null
  nextTopicName: string | null
}

export interface QuestTopicNode {
  id: string
  subjectId: string
  name: string
  slug: string
  description: string | null
  order: number
  questionCount: number
  prerequisiteIds: string[]
  prerequisiteNames: string[]
  masteryScore: number
  totalAnswered: number
  totalCorrect: number
  dueCount: number
  mistakeCount: number
  confusionCount: number
  stars: 0 | 1 | 2 | 3
  status: QuestTopicStatus
  recommendedStage: QuestStageId
}

export interface QuestOverviewSummary {
  totalXp: number
  streakDays: number
  conqueredTopics: number
  totalTopics: number
  dueShields: number
  dailyRunsUsed: number
  dailyXpCapRuns: number
}

export interface QuestOverviewResponse {
  subjects: QuestSubjectCard[]
  activeSubject: QuestSubjectCard | null
  topics: QuestTopicNode[]
  summary: QuestOverviewSummary
}

export interface QuestOptionClient {
  optionKey: "A" | "B" | "C" | "D"
  text: string
}

export interface QuestQuestionClient {
  id: string
  statement: string
  difficulty: 1 | 2 | 3
  isConfusionTrap: boolean
  confusionTitle: string | null
  hasMnemonic: boolean
  options: QuestOptionClient[]
}

export interface QuestStartResponse {
  questToken: string
  questId: string
  subjectId: string
  subjectName: string
  topicId: string
  topicName: string
  stage: QuestStageId
  defendShield: boolean
  timePerQuestionSec: number | null
  maxHearts: number | null
  bossMaxHp: number | null
  lifelines: {
    fiftyFifty: number
    mnemonicHint: number
  }
  questions: QuestQuestionClient[]
}

export interface QuestHintResponse {
  questionId: string
  hintType: "FIFTY_FIFTY" | "MNEMONIC"
  eliminatedKeys?: Array<"A" | "B" | "C" | "D">
  hintText?: string
}

export interface QuestAnswerFeedback {
  questionId: string
  isCorrect: boolean
  correctOptionKey: "A" | "B" | "C" | "D"
  explanation: string
  mnemonic: string | null
  confusionTitle: string | null
  confusionNote: string | null
}

export interface QuestRescueStartResponse {
  rescueQuestions: QuestQuestionClient[]
}

export interface QuestRescueVerifyResponse {
  healed: boolean
  correctCount: number
  totalCount: number
  feedback: QuestAnswerFeedback[]
}

export interface QuestCompleteSummary {
  questId: string
  subjectId: string
  subjectName: string
  topicId: string
  topicName: string
  stage: QuestStageId
  defendShield: boolean
  correctCount: number
  totalCount: number
  accuracyPercent: number
  maxCombo: number
  feverTriggered: boolean
  bossDefeated: boolean
  shieldRestored: boolean
  passed: boolean
  starsEarned: 0 | 1 | 2 | 3
  xpEarned: number
  xpCapped: boolean
  updatedMasteryScore: number
  nextRecommendedStage: QuestStageId | null
  reviewItems: Array<{
    questionId: string
    statement: string
    selectedOptionKey: "A" | "B" | "C" | "D" | null
    correctOptionKey: "A" | "B" | "C" | "D"
    isCorrect: boolean
    explanation: string
  }>
}
