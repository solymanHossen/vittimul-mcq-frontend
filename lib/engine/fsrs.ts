import type {
  FsrsRating,
  Question,
  Subject,
  Topic,
  TopicMastery,
  UserQuestionProgress,
} from "@/types/domain"

const DAY_MS = 24 * 60 * 60 * 1000

export const FSRS_SCHEDULER_VERSION = "fsrs-v1"

export function createInitialProgress(
  questionId: string,
  nowMs: number
): UserQuestionProgress {
  return {
    questionId,
    schedulerVersion: FSRS_SCHEDULER_VERSION,
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    stability: 0.4,
    difficulty: 5.0,
    mistakeCount: 0,
    isBookmarked: false,
    personalNote: "",
    nextReviewAtMs: nowMs,
    lastReviewedAtMs: null,
  }
}

/**
 * Pure FSRS-inspired spaced repetition scheduler (`fsrs-v1`).
 * Rating scale: 1 = Again (lapse), 2 = Hard, 3 = Good, 4 = Easy
 */
export function scheduleFsrsReview(
  current: UserQuestionProgress,
  rating: FsrsRating,
  nowMs: number
): UserQuestionProgress {
  let { repetitions, easeFactor, stability, difficulty, mistakeCount } = current
  let intervalDays = 1

  if (rating === 1) {
    repetitions = 0
    mistakeCount = Math.min(30_000, mistakeCount + 1)
    difficulty = Math.min(10, Number((difficulty + 0.85).toFixed(2)))
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)))
    stability = Math.max(0.4, Number((stability * 0.45).toFixed(2)))
    intervalDays = 1
  } else {
    repetitions = Math.min(30_000, repetitions + 1)
    if (rating === 2) {
      difficulty = Math.min(10, Number((difficulty + 0.25).toFixed(2)))
      easeFactor = Math.max(1.3, Number((easeFactor - 0.08).toFixed(2)))
      stability =
        repetitions === 1
          ? 1.2
          : Math.min(
              3650,
              Number((stability * (1.15 + (10 - difficulty) * 0.04)).toFixed(2))
            )
      intervalDays = Math.max(1, Math.round(stability))
    } else if (rating === 3) {
      difficulty = Math.max(1, Number((difficulty - 0.15).toFixed(2)))
      stability =
        repetitions === 1
          ? 2.5
          : Math.min(
              3650,
              Number((stability * (1.55 + (10 - difficulty) * 0.09)).toFixed(2))
            )
      intervalDays = Math.max(2, Math.round(stability))
    } else {
      difficulty = Math.max(1, Number((difficulty - 0.45).toFixed(2)))
      easeFactor = Math.min(3.4, Number((easeFactor + 0.15).toFixed(2)))
      stability =
        repetitions === 1
          ? 4.5
          : Math.min(
              3650,
              Number((stability * (2.1 + (10 - difficulty) * 0.13)).toFixed(2))
            )
      intervalDays = Math.max(4, Math.round(stability))
    }
  }

  intervalDays = Math.min(365, intervalDays)
  const nextReviewAtMs =
    rating === 1 ? nowMs + 10 * 60 * 1000 : nowMs + intervalDays * DAY_MS

  return {
    ...current,
    schedulerVersion: FSRS_SCHEDULER_VERSION,
    repetitions,
    intervalDays,
    easeFactor,
    stability,
    difficulty,
    mistakeCount,
    nextReviewAtMs,
    lastReviewedAtMs: nowMs,
  }
}

export function previewFsrsIntervals(
  current: UserQuestionProgress,
  nowMs: number
): Record<FsrsRating, string> {
  const ratings: FsrsRating[] = [1, 2, 3, 4]
  const out = {} as Record<FsrsRating, string>
  for (const r of ratings) {
    if (r === 1) {
      out[r] = "10 min"
    } else {
      const next = scheduleFsrsReview(current, r, nowMs)
      out[r] = next.intervalDays === 1 ? "1 day" : `${next.intervalDays} days`
    }
  }
  return out
}

export function buildReviewEventKey(
  userId: string,
  questionId: string,
  repetitions: number,
  bucketMinute: number,
  rating?: FsrsRating
): string {
  const suffix = rating ? `:rt${rating}` : ""
  return `${userId}:${questionId}:r${repetitions}:m${bucketMinute}${suffix}`.slice(
    0,
    64
  )
}

export function selectFixItQuestionIds(
  progressMap: Record<string, UserQuestionProgress>,
  publishedQuestions: readonly Question[],
  maxCount = 8
): string[] {
  const publishedSet = new Set(
    publishedQuestions.filter((q) => q.status === "PUBLISHED").map((q) => q.id)
  )

  const ranked = Object.values(progressMap)
    .filter((p) => publishedSet.has(p.questionId) && p.mistakeCount > 0)
    .sort((a, b) => {
      if (b.mistakeCount !== a.mistakeCount)
        return b.mistakeCount - a.mistakeCount
      return b.difficulty - a.difficulty
    })
    .map((p) => p.questionId)

  if (ranked.length >= maxCount) {
    return ranked.slice(0, maxCount)
  }

  const picked = new Set(ranked)
  const fallback = publishedQuestions
    .filter((q) => q.status === "PUBLISHED" && !picked.has(q.id))
    .sort((a, b) => b.difficulty - a.difficulty)
    .map((q) => q.id)

  return [...ranked, ...fallback].slice(0, maxCount)
}

export function selectDueMicroDrillIds(
  progressMap: Record<string, UserQuestionProgress>,
  publishedQuestions: readonly Question[],
  nowMs: number,
  maxCount = 6
): string[] {
  const publishedSet = new Set(
    publishedQuestions.filter((q) => q.status === "PUBLISHED").map((q) => q.id)
  )

  const due = Object.values(progressMap)
    .filter((p) => publishedSet.has(p.questionId) && p.nextReviewAtMs <= nowMs)
    .sort((a, b) => a.nextReviewAtMs - b.nextReviewAtMs)
    .map((p) => p.questionId)

  if (due.length >= maxCount) return due.slice(0, maxCount)

  const picked = new Set(due)
  const unseen = publishedQuestions
    .filter((q) => q.status === "PUBLISHED" && !picked.has(q.id))
    .map((q) => q.id)

  return [...due, ...unseen].slice(0, maxCount)
}

export function computeTopicMastery(params: {
  subjects: readonly Subject[]
  topics: readonly Topic[]
  questions: readonly Question[]
  progressMap: Record<string, UserQuestionProgress>
}): TopicMastery[] {
  const { subjects, topics, questions, progressMap } = params
  const subjectById = new Map(subjects.map((s) => [s.id, s.name]))

  return topics.map((topic) => {
    const topicQuestions = questions.filter(
      (q) => q.topicId === topic.id && q.status === "PUBLISHED"
    )
    let totalAnswered = 0
    let totalCorrect = 0

    for (const q of topicQuestions) {
      const p = progressMap[q.id]
      if (!p) continue
      const attempts = p.repetitions + p.mistakeCount
      if (attempts > 0) {
        totalAnswered += attempts
        totalCorrect += p.repetitions
      }
    }

    const masteryScore =
      totalAnswered === 0 ? 0 : Math.round((totalCorrect / totalAnswered) * 100)

    return {
      topicId: topic.id,
      topicName: topic.name,
      subjectName: subjectById.get(topic.subjectId) ?? "General",
      totalAnswered,
      totalCorrect,
      masteryScore,
    }
  })
}
