import { describe, it, expect } from "vitest"
import {
  buildLiveAttemptQuestions,
  formatCentiMarks,
  gradeExamAttempt,
  recordOptionSelection,
} from "@/lib/engine/scoring"
import {
  createInitialProgress,
  previewFsrsIntervals,
  scheduleFsrsReview,
  selectFixItQuestionIds,
} from "@/lib/engine/fsrs"
import {
  computeContentHash,
  publishQuestionImmutable,
  serializeWithBigInt,
  validateQuestionPublish,
  wouldCreatePrerequisiteCycle,
} from "@/lib/engine/curriculum"
import { getPlatformState } from "@/lib/server/platform-store"

describe("Core Domain Engines (Scoring, FSRS, Curriculum DAG)", () => {
  it("formats centi-marks exactly without floating point drift", () => {
    expect(formatCentiMarks(1450)).toBe("14.50")
    expect(formatCentiMarks(-50)).toBe("-0.50")
    expect(formatCentiMarks(0)).toBe("0.00")
    expect(formatCentiMarks(105)).toBe("1.05")
  })

  it("strips answer keys in live attempt DTO and computes What-If & Second-Thought analytics", () => {
    const state = getPlatformState()
    const exam = state.exams[0]!
    const live = buildLiveAttemptQuestions(exam, state.questions, 42)

    expect(live.length).toBe(exam.questionIds.length)
    // Verify anti-cheat DTO stripping
    const serialized = JSON.stringify(live)
    expect(serialized).not.toContain("isCorrect")
    expect(serialized).not.toContain("explanation")

    // Simulate switching from correct option to wrong option on Q1 (Second-Thought Loss)
    const q1 = state.questions.find((q) => q.id === live[0]!.questionId)!
    const correctKey = q1.options.find((o) => o.isCorrect)!.optionKey
    const wrongKey = q1.options.find((o) => !o.isCorrect)!.optionKey

    let mutated = recordOptionSelection(live[0]!, correctKey)
    mutated = recordOptionSelection(mutated, wrongKey)
    mutated.confidence = "GUESSED"
    expect(mutated.firstSelectedOptionKey).toBe(correctKey)
    expect(mutated.selectedOptionKey).toBe(wrongKey)
    expect(mutated.changedCount).toBe(1)

    const graded = gradeExamAttempt({
      attemptId: "att_test",
      userId: "usr_demo_student",
      exam,
      liveQuestions: [mutated, ...live.slice(1)],
      answerKeyPool: state.questions,
      startedAtMs: 1000,
      expiresAtMs: 901000,
      submittedAtMs: 61000,
      tabSwitchCount: 2,
      status: "SUBMITTED",
    })

    expect(graded.totalWrong).toBe(1)
    expect(graded.finalScoreCenti).toBe(-50)
    // If GUESSED answer had been skipped, score would be 0 instead of -50
    expect(graded.whatIfNoGuessScoreCenti).toBe(0)
    // Switching from correct (+100) to wrong (-50) lost 150 centi-marks
    expect(graded.secondThoughtLossCenti).toBe(150)
  })

  it("schedules FSRS spaced repetition cards across ratings 1..4 and selects Fix-It drills", () => {
    const now = 1_700_000_000_000
    const initial = createInitialProgress("q_bd_1", now)

    const again = scheduleFsrsReview(initial, 1, now)
    expect(again.repetitions).toBe(0)
    expect(again.mistakeCount).toBe(1)
    expect(again.nextReviewAtMs).toBe(now + 10 * 60 * 1000)

    const easy = scheduleFsrsReview(initial, 4, now)
    expect(easy.repetitions).toBe(1)
    expect(easy.intervalDays).toBeGreaterThanOrEqual(4)

    const previews = previewFsrsIntervals(initial, now)
    expect(previews[1]).toBe("10 min")
    expect(previews[4]).toContain("days")

    const state = getPlatformState()
    const fixIt = selectFixItQuestionIds(
      { q_bd_1: again },
      state.questions,
      3
    )
    expect(fixIt[0]).toBe("q_bd_1")
    expect(fixIt).toHaveLength(3)
  })

  it("detects cycles in TopicPrerequisite DAG and enforces Self-Approval & Duplicate Hash guards", () => {
    const edges = [
      { topicId: "B", prerequisiteId: "A" },
      { topicId: "C", prerequisiteId: "B" },
    ]
    expect(wouldCreatePrerequisiteCycle(edges, "A", "A")).toBe(true) // self-loop
    expect(wouldCreatePrerequisiteCycle(edges, "A", "C")).toBe(true) // transitive cycle
    expect(wouldCreatePrerequisiteCycle(edges, "D", "C")).toBe(false) // valid DAG edge

    const state = getPlatformState()
    const draft = state.questions.find((q) => q.id === "q_draft_1")!

    // Self-approval blocked
    const selfCheck = validateQuestionPublish({
      question: draft,
      reviewerId: draft.createdById,
      allQuestions: state.questions,
    })
    expect(selfCheck.ok).toBe(false)
    expect(selfCheck.errorCode).toBe("SELF_APPROVAL_FORBIDDEN")

    // Different reviewer passes and mints immutable revision
    const validCheck = validateQuestionPublish({
      question: draft,
      reviewerId: "usr_demo_admin",
      allQuestions: state.questions,
    })
    expect(validCheck.ok).toBe(true)

    const published = publishQuestionImmutable(
      draft,
      "usr_demo_admin",
      new Date().toISOString()
    )
    expect(published.status).toBe("PUBLISHED")
    expect(published.latestVersion).toBe(1)
    expect(published.revisions).toHaveLength(1)

    // BigInt JSON serialization never crashes
    expect(
      serializeWithBigInt({ id: BigInt("9007199254740993123") })
    ).toBe('{"id":"9007199254740993123"}')

    // Deterministic content hash
    expect(computeContentHash("Hello ", ["A", "B"])).toBe(
      computeContentHash("hello", ["a", "b"])
    )
  })
})
