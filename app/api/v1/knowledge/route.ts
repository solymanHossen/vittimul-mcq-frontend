import type { NextRequest } from "next/server"
import { z } from "zod"
import { isStaffRole } from "@/auth.config"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  createKnowledgeEntry,
  listKnowledgeEntries,
} from "@/lib/server/ecosystem-service"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { KnowledgeEntryKind } from "@/types/domain"

const optionalIdSchema = z
  .string()
  .trim()
  .max(30)
  .transform((v) => (v.length > 0 ? v : null))
  .optional()
  .nullable()

const createKnowledgeSchema = z.object({
  kind: z
    .enum(["DYNAMIC_INFO", "CURRENT_AFFAIRS", "ENCYCLOPEDIA", "CORRECTION"])
    .default("DYNAMIC_INFO"),
  title: z.string().trim().min(3).max(220),
  summary: z.string().trim().max(400).optional().nullable(),
  content: z.string().trim().min(5).max(15000),
  categoryTag: z.string().trim().max(80).optional().nullable(),
  subjectId: optionalIdSchema,
  linkedQuestionId: optionalIdSchema,
  linkedExamId: optionalIdSchema,
  isPinned: z.boolean().default(false),
})

const VALID_KINDS = new Set<KnowledgeEntryKind>([
  "DYNAMIC_INFO",
  "CURRENT_AFFAIRS",
  "ENCYCLOPEDIA",
  "CORRECTION",
])

async function handleGetKnowledge(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (!isMemoryTestMode()) {
    const { hasActiveRankedOrLive } = await getActiveExamLockState(
      auth.user.id,
      Date.now()
    )
    if (hasActiveRankedOrLive) {
      return apiError(
        "Knowledge Hub is paused while a live exam or friend challenge is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  const sp = request.nextUrl.searchParams
  const rawKind = (sp.get("kind") ?? "ALL").trim().toUpperCase()
  const kind = VALID_KINDS.has(rawKind as KnowledgeEntryKind)
    ? (rawKind as KnowledgeEntryKind)
    : "ALL"

  const entries = await listKnowledgeEntries({
    kind,
    subjectId: sp.get("subjectId"),
    q: sp.get("q"),
  })

  return apiSuccess({ entries }, "Knowledge entries retrieved.")
}

async function handlePostKnowledge(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isStaffRole(auth.user.role)) {
    return apiError("Staff permission required.", 403, "FORBIDDEN")
  }

  const parsed = await parseValidatedBody(request, createKnowledgeSchema)
  if (!parsed.ok) return parsed.response

  const entry = await createKnowledgeEntry(parsed.data)
  return apiSuccess({ entry }, "Knowledge entry published.", 201)
}

export const GET = withApiGuard(handleGetKnowledge, {
  rateLimit: { scope: "knowledge-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostKnowledge, {
  rateLimit: { scope: "knowledge-write", ...RATE_LIMIT_POLICIES.mutation },
})
