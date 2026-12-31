import type { NextRequest } from "next/server"
import { z } from "zod"
import { isStaffRole } from "@/auth.config"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  createKnowledgeEntry,
  listKnowledgeEntries,
} from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { KnowledgeEntryKind } from "@/types/domain"

const createKnowledgeSchema = z.object({
  kind: z
    .enum(["DYNAMIC_INFO", "CURRENT_AFFAIRS", "ENCYCLOPEDIA", "CORRECTION"])
    .default("DYNAMIC_INFO"),
  title: z.string().trim().min(3).max(220),
  summary: z.string().trim().max(400).optional().nullable(),
  content: z.string().trim().min(5).max(15000),
  categoryTag: z.string().trim().max(80).optional().nullable(),
  subjectId: z.string().trim().max(30).optional().nullable(),
  linkedQuestionId: z.string().trim().max(30).optional().nullable(),
  linkedExamId: z.string().trim().max(30).optional().nullable(),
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
