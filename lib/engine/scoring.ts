import type {
  Exam,
  ExamAttempt,
  GradedAttemptQuestion,
  LiveAttemptQuestion,
  OptionKey,
  PublicQuestionOption,
  Question,
} from "@/types/domain"

/**
 * Formats integer centi-marks into an exact 2-decimal string without floating-point drift.
 * Example: 1450 -> "14.50", -50 -> "-0.50", 0 -> "0.00"
 */
export function formatCentiMarks(centi: number): string {
  const safe = Math.trunc(centi)
  const sign = safe < 0 ? "-" : ""
  const abs = Math.abs(safe)
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, "0")
  return `${sign}${whole}.${frac}`
}

/** Deterministic PRNG (Mulberry32) so question/option shuffles are reproducible per seed. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state |= 0
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function deterministicShuffle<T>(
  items: readonly T[],
  seed: number
): T[] {
  const copy = [...items]
  const rng = createSeededRng(seed)
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Anti-Cheat DTO Stripper: removes `isCorrect` & `explanation` from options
 * before entering an IN_PROGRESS live exam session so answer keys never leak to the client.
 */
export function buildLiveAttemptQuestions(
  exam: Exam,
  questionPool: readonly Question[],
  seed: number
): LiveAttemptQuestion[] {
  const byId = new Map(questionPool.map((q) => [q.id, q]))
  const orderedQuestions: Question[] = []

  for (const qId of exam.questionIds) {
    const found = byId.get(qId)
    if (found) orderedQuestions.push(found)
  }

  const finalQuestions = exam.shuffleQuestions
    ? deterministicShuffle(orderedQuestions, seed)
    : orderedQuestions

  return finalQuestions.map((q, idx) => {
    const strippedOptions: PublicQuestionOption[] = q.options.map((opt) => ({
      optionKey: opt.optionKey,
      label: opt.label,
      order: opt.order,
    }))

    const optionOrder = exam.shuffleOptions
      ? deterministicShuffle(strippedOptions, seed + idx * 97 + 13)
      : [...strippedOptions].sort((a, b) => a.order - b.order)

    return {
      position: idx + 1,
      questionId: q.id,
      statement: q.statement,
      topicId: q.topicId,
      difficulty: q.difficulty,
      examSourceNames: [...q.examSourceNames],
      optionOrder,
      selectedOptionKey: null,
      firstSelectedOptionKey: null,
      eliminatedOptionKeys: [],
      confidence: "SURE",
      timeSpentSec: 0,
      changedCount: 0,
    }
  })
}

/**
 * Pure answer mutation that preserves `firstSelectedOptionKey` and increments `changedCount`
 * for Second-Thought Loss behavioral analytics.
 */
export function recordOptionSelection(
  item: LiveAttemptQuestion,
  optionKey: OptionKey
): LiveAttemptQuestion {
  if (item.selectedOptionKey === optionKey) {
    return {
      ...item,
      selectedOptionKey: null,
      changedCount: item.changedCount + 1,
    }
  }

  const firstSelectedOptionKey = item.firstSelectedOptionKey ?? optionKey
  const changedCount =
    item.selectedOptionKey !== null && item.selectedOptionKey !== optionKey
      ? item.changedCount + 1
      : item.changedCount

  const eliminatedOptionKeys = item.eliminatedOptionKeys.filter(
    (k) => k !== optionKey
  )

  return {
    ...item,
    selectedOptionKey: optionKey,
    firstSelectedOptionKey,
    eliminatedOptionKeys,
    changedCount,
  }
}

/**
 * Atomic Centi-Mark Grader with exact integer arithmetic + behavioral diagnostics:
 * - finalScoreCenti
 * - whatIfNoGuessScoreCenti (if every GUESSED answer had been skipped)
 * - secondThoughtLossCenti (marks lost by switching away from a correct firstSelectedOptionKey)
 */
export function gradeExamAttempt(params: {
  attemptId: string
  userId: string
  exam: Exam
  liveQuestions: readonly LiveAttemptQuestion[]
  answerKeyPool: readonly Question[]
  startedAtMs: number
  expiresAtMs: number
  submittedAtMs: number
  tabSwitchCount: number
  status: "SUBMITTED" | "AUTO_SUBMITTED"
  challengeId?: string | null
  examMode?: "IN_APP" | "OMR"
  isRanked?: boolean
  isArchivePractice?: boolean
}): ExamAttempt {
  const {
    attemptId,
    userId,
    exam,
    liveQuestions,
    answerKeyPool,
    startedAtMs,
    expiresAtMs,
    submittedAtMs,
    tabSwitchCount,
    status,
    challengeId,
    examMode,
    isRanked,
    isArchivePractice,
  } = params

  const byId = new Map(answerKeyPool.map((q) => [q.id, q]))
  const marksCorrect = Math.trunc(exam.marksPerCorrectCenti)
  const marksNegative = Math.trunc(exam.negativeMarkCenti)

  let totalCorrect = 0
  let totalWrong = 0
  let totalSkipped = 0
  let finalScoreCenti = 0
  let whatIfNoGuessScoreCenti = 0
  let secondThoughtLossCenti = 0

  const gradedQuestions: GradedAttemptQuestion[] = liveQuestions.map((lq) => {
    const question = byId.get(lq.questionId)
    const correctOption = question?.options.find((o) => o.isCorrect)
    const correctOptionKey: OptionKey = correctOption?.optionKey ?? "A"

    let isCorrect: boolean | null = null
    let awardedMarksCenti = 0

    if (lq.selectedOptionKey === null) {
      totalSkipped += 1
      isCorrect = null
      awardedMarksCenti = 0
    } else if (lq.selectedOptionKey === correctOptionKey) {
      totalCorrect += 1
      isCorrect = true
      awardedMarksCenti = marksCorrect
    } else {
      totalWrong += 1
      isCorrect = false
      awardedMarksCenti = -marksNegative
    }

    finalScoreCenti += awardedMarksCenti

    if (lq.confidence === "SURE") {
      whatIfNoGuessScoreCenti += awardedMarksCenti
    }

    let secondThoughtDeltaCenti = 0
    if (
      lq.firstSelectedOptionKey !== null &&
      lq.firstSelectedOptionKey !== lq.selectedOptionKey
    ) {
      const firstInstinctMarks =
        lq.firstSelectedOptionKey === correctOptionKey
          ? marksCorrect
          : -marksNegative
      secondThoughtDeltaCenti = awardedMarksCenti - firstInstinctMarks
      if (secondThoughtDeltaCenti < 0) {
        secondThoughtLossCenti += Math.abs(secondThoughtDeltaCenti)
      }
    }

    return {
      position: lq.position,
      questionId: lq.questionId,
      selectedOptionKey: lq.selectedOptionKey,
      firstSelectedOptionKey: lq.firstSelectedOptionKey,
      correctOptionKey,
      confidence: lq.confidence,
      isCorrect,
      awardedMarksCenti,
      secondThoughtDeltaCenti,
      timeSpentSec: Math.max(0, Math.min(30000, Math.round(lq.timeSpentSec))),
      changedCount: lq.changedCount,
    }
  })

  const durationSec = Math.max(
    1,
    Math.round((submittedAtMs - startedAtMs) / 1000)
  )

  return {
    id: attemptId,
    userId,
    examId: exam.id,
    examTitle: exam.title,
    examType: exam.type,
    examMode: examMode ?? "IN_APP",
    examRevisionVersion: exam.latestVersion,
    challengeId: challengeId ?? null,
    isRanked,
    isArchivePractice,
    status,
    marksPerCorrectCenti: marksCorrect,
    negativeMarkCenti: marksNegative,
    startedAtMs,
    expiresAtMs,
    submittedAtMs,
    durationSec,
    totalCorrect,
    totalWrong,
    totalSkipped,
    finalScoreCenti,
    whatIfNoGuessScoreCenti,
    secondThoughtLossCenti,
    tabSwitchCount: Math.max(0, Math.round(tabSwitchCount)),
    gradedQuestions,
  }
}
