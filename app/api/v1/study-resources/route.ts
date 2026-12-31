import type { NextRequest } from "next/server"
import { z } from "zod"
import { isStaffRole } from "@/auth.config"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  createStudyResource,
  listStudyResources,
} from "@/lib/server/ecosystem-service"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { planService } from "@/lib/server/plan-service"
import { getActiveExamLockState } from "@/lib/server/review-helpers"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { StudyResourceKind } from "@/types/domain"

const optionalIdSchema = z
  .string()
  .trim()
  .max(30)
  .transform((v) => (v.length > 0 ? v : null))
  .optional()
  .nullable()

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(512)
  .transform((v) => (v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (v === null) return true
      try {
        const parsed = new URL(v)
        return parsed.protocol === "https:" || parsed.protocol === "http:"
      } catch {
        return false
      }
    },
    { message: "File URL must be a valid http:// or https:// URL." }
  )
  .optional()
  .nullable()

const createResourceSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1500).optional().nullable(),
  kind: z
    .enum(["PDF_LECTURE", "SYLLABUS", "OMR_SHEET", "STUDY_NOTE"])
    .default("PDF_LECTURE"),
  fileUrl: safeHttpUrlSchema,
  contentMd: z.string().trim().max(20000).optional().nullable(),
  pageCount: z.coerce.number().int().min(1).max(2000).default(1),
  isFree: z.boolean().default(true),
  categoryId: optionalIdSchema,
  subjectId: optionalIdSchema,
  topicId: optionalIdSchema,
  examId: optionalIdSchema,
})

const VALID_KINDS = new Set<StudyResourceKind>([
  "PDF_LECTURE",
  "SYLLABUS",
  "OMR_SHEET",
  "STUDY_NOTE",
])

async function handleGetResources(request: NextRequest) {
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
        "Study PDFs and notes are paused while a live exam or friend challenge is in progress.",
        403,
        "LIVE_EXAM_IN_PROGRESS"
      )
    }
  }

  const sp = request.nextUrl.searchParams
  const rawKind = (sp.get("kind") ?? "ALL").trim().toUpperCase()
  const kind = VALID_KINDS.has(rawKind as StudyResourceKind)
    ? (rawKind as StudyResourceKind)
    : "ALL"

  const [rawResources, entitlements] = await Promise.all([
    listStudyResources({
      kind,
      category: sp.get("category"),
      subjectId: sp.get("subjectId"),
      examId: sp.get("examId"),
      q: sp.get("q"),
    }),
    planService.getUserEntitlements(auth.user),
  ])

  const hasPremiumAccess =
    isStaffRole(auth.user.role) ||
    entitlements.isStaffBypass ||
    entitlements.plan.tier !== "FREE"

  const resources = rawResources.map((r) => {
    if (r.isFree || hasPremiumAccess) {
      return { ...r, isLocked: false }
    }
    return {
      ...r,
      fileUrl: null,
      contentMd: null,
      isLocked: true,
    }
  })

  return apiSuccess({ resources }, "Study resources retrieved.")
}

async function handlePostResource(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }
  if (!isStaffRole(auth.user.role)) {
    return apiError("Staff permission required.", 403, "FORBIDDEN")
  }

  const parsed = await parseValidatedBody(request, createResourceSchema)
  if (!parsed.ok) return parsed.response

  const resource = await createStudyResource(parsed.data)
  return apiSuccess({ resource }, "Study resource created.", 201)
}

export const GET = withApiGuard(handleGetResources, {
  rateLimit: { scope: "study-resources-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostResource, {
  rateLimit: { scope: "study-resources-write", ...RATE_LIMIT_POLICIES.mutation },
})
