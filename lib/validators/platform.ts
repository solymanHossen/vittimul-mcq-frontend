import { z } from "zod"

const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/

export const createCustomExamSchema = z.object({
  mode: z.enum(["FIX_IT_CUSTOM", "MICRO_DRILL", "CUSTOM_PRACTICE"]),
  maxQuestions: z.number().int().min(1).max(100).default(6),
  subjectId: z.string().regex(SAFE_ID).optional(),
  topicId: z.string().regex(SAFE_ID).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  durationMin: z.number().int().min(2).max(180).optional(),
  videoLessonId: z.string().regex(SAFE_ID).optional(),
  requireVideoBeforeExam: z.boolean().optional(),
  minVideoWatchPercent: z.number().int().min(0).max(100).optional(),
})

export const videoWatchProgressSchema = z.object({
  watchedDeltaSec: z.number().min(0).max(60).default(0),
  currentTimeSec: z.number().min(0).max(86400).default(0),
  durationSec: z.number().min(0).max(86400).optional(),
  ended: z.boolean().optional().default(false),
})

export const startAttemptSchema = z.object({
  challengeId: z.string().regex(SAFE_ID).optional().nullable(),
  examMode: z.enum(["IN_APP", "OMR"]).optional().default("IN_APP"),
})

export const submitAttemptSchema = z
  .object({
    status: z.enum(["SUBMITTED", "AUTO_SUBMITTED"]).default("SUBMITTED"),
    tabSwitchCount: z.number().int().min(0).max(1000).default(0),
    answers: z
      .array(
        z.object({
          questionId: z.string().regex(SAFE_ID),
          selectedOptionKey: z.enum(["A", "B", "C", "D"]).nullable(),
          firstSelectedOptionKey: z.enum(["A", "B", "C", "D"]).nullable(),
          eliminatedOptionKeys: z
            .array(z.enum(["A", "B", "C", "D"]))
            .max(4)
            .default([]),
          confidence: z.enum(["SURE", "GUESSED"]).default("SURE"),
          timeSpentSec: z.number().int().min(0).max(30000).default(0),
          changedCount: z.number().int().min(0).max(500).default(0),
        })
      )
      .max(200),
  })
  .refine((v) => v.status === "AUTO_SUBMITTED" || v.answers.length >= 1, {
    message: "At least one answer is required to submit.",
    path: ["answers"],
  })

export const submitReviewSchema = z.object({
  questionId: z.string().regex(SAFE_ID),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
})

export const toggleBookmarkSchema = z.object({
  questionId: z.string().regex(SAFE_ID),
  isBookmarked: z.boolean().optional(),
})

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export const createStudyDeckSchema = z.object({
  name: z.string().trim().min(1, "Deck name is required").max(120),
  description: z.string().trim().max(300).optional().default(""),
  categoryId: z.string().regex(SAFE_ID).nullable().optional(),
  accentColor: z.string().regex(HEX_COLOR).optional().default("#4736e6"),
  iconKey: z.string().trim().min(1).max(40).optional().default("layers"),
})

export const updateStudyDeckSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(300).optional(),
  categoryId: z.string().regex(SAFE_ID).nullable().optional(),
  accentColor: z.string().regex(HEX_COLOR).optional(),
  iconKey: z.string().trim().min(1).max(40).optional(),
})

export const addStudyDeckCardSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("MANUAL"),
    front: z.string().trim().min(1, "Front prompt is required").max(2000),
    back: z.string().trim().min(1, "Back answer is required").max(2000),
    note: z.string().trim().max(2000).optional().default(""),
  }),
  z.object({
    mode: z.literal("QUESTION"),
    questionId: z.string().regex(SAFE_ID),
    remove: z.boolean().optional().default(false),
  }),
  z.object({
    mode: z.literal("IMPORT"),
    subjectId: z.string().regex(SAFE_ID).optional(),
    topicId: z.string().regex(SAFE_ID).optional(),
    categoryId: z.string().trim().min(1).max(64).optional(),
    onlyMistakes: z.boolean().optional().default(false),
    onlyFavorites: z.boolean().optional().default(false),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  }),
])

export const updateStudyDeckCardSchema = z.object({
  front: z.string().trim().min(1).max(2000).optional(),
  back: z.string().trim().min(1).max(2000).optional(),
  note: z.string().trim().max(2000).optional(),
  targetDeckId: z.string().regex(SAFE_ID).optional(),
  eventKey: z
    .string()
    .trim()
    .min(4)
    .max(64)
    .regex(/^[a-zA-Z0-9:_-]+$/)
    .optional(),
  rating: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
    .optional(),
})

export const ankiStudyPrefsSchema = z.object({
  syncMode: z.enum(["AUTO", "ON_EXIT", "BEFORE_STUDY"]).default("AUTO"),
  syncBeforeStudy: z.boolean().default(true),
  autoSyncOnExit: z.boolean().default(true),
  dailyNewLimit: z.coerce.number().int().min(5).max(100).default(20),
  dailyReviewLimit: z.coerce.number().int().min(20).max(500).default(200),
  showIntervalPreviews: z.boolean().default(true),
  keyboardShortcuts: z.boolean().default(true),
})

export const ankiSyncBatchSchema = z.object({
  ratings: z
    .array(
      z.object({
        eventKey: z
          .string()
          .trim()
          .min(4)
          .max(64)
          .regex(/^[a-zA-Z0-9:_-]+$/),
        deckId: z.string().regex(SAFE_ID),
        cardId: z.string().regex(SAFE_ID),
        rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
        reviewedAtMs: z.number().int().positive().optional(),
      })
    )
    .min(1)
    .max(100),
})

export const createChallengeSchema = z.object({
  examId: z.string().regex(SAFE_ID),
  expiresInHours: z.number().int().min(1).max(168).default(48),
})

export const createMnemonicSchema = z.object({
  questionId: z.string().regex(SAFE_ID),
  content: z
    .string()
    .trim()
    .min(10, "Mnemonic must be at least 10 characters")
    .max(600, "Mnemonic cannot exceed 600 characters"),
})

export const createReportSchema = z.object({
  questionId: z.string().regex(SAFE_ID),
  reason: z.enum([
    "WRONG_ANSWER",
    "TYPO",
    "OUTDATED_INFO",
    "BROKEN_TIMESTAMP",
    "UNCLEAR_EXPLANATION",
  ]),
  details: z
    .string()
    .trim()
    .min(5, "Please provide at least 5 characters of detail")
    .max(1000, "Details cannot exceed 1000 characters"),
})

export const resolveReportSchema = z.object({
  status: z.enum(["RESOLVED", "REJECTED"]),
  resolutionNote: z
    .string()
    .trim()
    .min(3, "Resolution note is required")
    .max(500),
})

export const addPrerequisiteSchema = z.object({
  topicId: z.string().regex(SAFE_ID),
  prerequisiteId: z.string().regex(SAFE_ID),
})

export const createQuestionSchema = z
  .object({
    topicId: z.string().regex(SAFE_ID),
    statement: z
      .string()
      .trim()
      .min(10, "Question statement must be at least 10 characters")
      .max(2000),
    explanation: z
      .string()
      .trim()
      .min(5, "Explanation must be at least 5 characters")
      .max(2000),
    difficulty: z.coerce.number().int().min(1).max(5).default(2),
    examSourceNames: z.array(z.string().trim().min(1).max(120)).default([]),
    options: z
      .array(
        z.object({
          optionKey: z.enum(["A", "B", "C", "D"]),
          label: z.string().trim().min(1, "Option label is required").max(500),
          isCorrect: z.boolean(),
        })
      )
      .length(4, "Exactly 4 options (A, B, C, D) are required"),
  })
  .refine((v) => v.options.filter((o) => o.isCorrect).length === 1, {
    message: "Exactly 1 option must be marked as correct",
    path: ["options"],
  })
  .refine((v) => new Set(v.options.map((o) => o.optionKey)).size === 4, {
    message: "Options must have distinct keys (A, B, C, D)",
    path: ["options"],
  })

export const updateNotificationSchema = z.object({
  read: z.boolean().default(true),
})
