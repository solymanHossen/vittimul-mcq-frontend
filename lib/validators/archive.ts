import { z } from "zod"

const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/

export const archiveListQuerySchema = z.object({
  cursor: z.string().trim().max(256).optional(),
  limit: z.coerce.number().int().min(1).max(36).default(12),
  category: z.string().trim().max(64).optional(),
  subjectId: z.string().regex(SAFE_ID).optional(),
  topicId: z.string().regex(SAFE_ID).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  session: z.string().trim().max(64).optional(),
  type: z
    .enum([
      "PRACTICE",
      "LIVE_MODEL_TEST",
      "FIX_IT_CUSTOM",
      "FRIEND_CHALLENGE",
      "MICRO_DRILL",
    ])
    .optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  attemptStatus: z
    .enum(["ALL", "ATTEMPTED", "UNATTEMPTED"])
    .default("ALL"),
  bookmarked: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  q: z.string().trim().max(160).optional(),
  sort: z
    .enum([
      "newest",
      "oldest",
      "most_attempted",
      "popular",
      "highest_score",
    ])
    .default("newest"),
})

export const archiveExamActionSchema = z.object({
  reason: z.string().trim().min(3).max(300).optional(),
  archiveYear: z.coerce.number().int().min(1990).max(2100).nullable().optional(),
  archiveSession: z.string().trim().max(64).nullable().optional(),
  subjectId: z.string().regex(SAFE_ID).nullable().optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
})

export const restoreExamActionSchema = z.object({
  targetStatus: z.enum(["PUBLISHED", "DRAFT"]).default("PUBLISHED"),
  reason: z.string().trim().max(300).optional(),
})

export const bulkArchiveActionSchema = z.object({
  action: z.enum(["ARCHIVE", "RESTORE"]),
  examIds: z.array(z.string().regex(SAFE_ID)).min(1).max(50),
  reason: z.string().trim().max(300).optional(),
  targetStatus: z.enum(["PUBLISHED", "DRAFT"]).optional(),
  archiveYear: z.coerce.number().int().min(1990).max(2100).nullable().optional(),
  archiveSession: z.string().trim().max(64).nullable().optional(),
})

export type ArchiveListQuery = z.infer<typeof archiveListQuerySchema>
export type ArchiveExamActionInput = z.infer<typeof archiveExamActionSchema>
export type RestoreExamActionInput = z.infer<typeof restoreExamActionSchema>
export type BulkArchiveActionInput = z.infer<typeof bulkArchiveActionSchema>
