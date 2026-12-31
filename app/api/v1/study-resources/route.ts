import type { NextRequest } from "next/server"
import { z } from "zod"
import { isStaffRole } from "@/auth.config"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  createStudyResource,
  listStudyResources,
} from "@/lib/server/ecosystem-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"
import type { StudyResourceKind } from "@/types/domain"

const createResourceSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1500).optional().nullable(),
  kind: z
    .enum(["PDF_LECTURE", "SYLLABUS", "OMR_SHEET", "STUDY_NOTE"])
    .default("PDF_LECTURE"),
  fileUrl: z.string().trim().url().max(512).optional().nullable(),
  contentMd: z.string().trim().max(20000).optional().nullable(),
  pageCount: z.coerce.number().int().min(1).max(2000).default(1),
  isFree: z.boolean().default(true),
  categoryId: z.string().trim().max(30).optional().nullable(),
  subjectId: z.string().trim().max(30).optional().nullable(),
  topicId: z.string().trim().max(30).optional().nullable(),
  examId: z.string().trim().max(30).optional().nullable(),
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

  const sp = request.nextUrl.searchParams
  const rawKind = (sp.get("kind") ?? "ALL").trim().toUpperCase()
  const kind = VALID_KINDS.has(rawKind as StudyResourceKind)
    ? (rawKind as StudyResourceKind)
    : "ALL"

  const resources = await listStudyResources({
    kind,
    category: sp.get("category"),
    subjectId: sp.get("subjectId"),
    examId: sp.get("examId"),
    q: sp.get("q"),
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
