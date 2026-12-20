import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { archiveService } from "@/lib/server/archive-service"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

const createExamSchema = z.object({
  title: z.string().trim().min(3).max(200),
  type: z.enum(["LIVE_MODEL_TEST", "PRACTICE"]).default("LIVE_MODEL_TEST"),
  categoryId: z.string().trim().min(2).max(60),
  subjectId: z.string().trim().max(60).nullable().optional(),
  durationMin: z.number().int().min(5).max(240).default(30),
  marksPerCorrectCenti: z.number().int().min(25).max(500).default(100),
  negativeMarkCenti: z.number().int().min(0).max(200).default(25),
  startsAtIso: z.string().nullable().optional(),
  endsAtIso: z.string().nullable().optional(),
  questionIds: z.array(z.string()).optional().default([]),
  youtubeUrl: z.string().trim().max(300).nullable().optional(),
  videoLessonId: z.string().trim().max(60).nullable().optional(),
  videoTitle: z.string().trim().max(255).nullable().optional(),
  videoDurationSec: z.number().int().min(0).max(86400).nullable().optional(),
  requireVideoBeforeExam: z.boolean().optional().default(true),
  minVideoWatchPercent: z.number().int().min(0).max(100).optional().default(80),
})

const patchExamSchema = z.object({
  id: z.string().trim().min(2).max(60),
  status: z
    .enum(["DRAFT", "SCHEDULED", "LIVE", "PUBLISHED", "ARCHIVED"])
    .optional(),
  reason: z.string().trim().max(300).optional(),
  endsAtIso: z.string().nullable().optional(),
  publishResultsNow: z.boolean().optional(),
  subjectId: z.string().trim().max(60).nullable().optional(),
  youtubeUrl: z.string().trim().max(300).nullable().optional(),
  videoLessonId: z.string().trim().max(60).nullable().optional(),
  videoTitle: z.string().trim().max(255).nullable().optional(),
  videoDurationSec: z.number().int().min(0).max(86400).nullable().optional(),
  requireVideoBeforeExam: z.boolean().optional(),
  minVideoWatchPercent: z.number().int().min(0).max(100).optional(),
  removeVideo: z.boolean().optional(),
})

async function handleGetAdminExams(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/exams",
  })
  if (!auth.ok) return auth.response

  const exams = await adminDb.exams.listAll()
  return apiSuccess({ exams }, "Exams retrieved.")
}

async function handleCreateAdminExam(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/exams",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, createExamSchema)
  if (!body.ok) return body.response

  const res = await adminDb.exams.create(auth.user.id, body.data)
  if (!res.ok) {
    return apiError(res.message, res.status, res.code)
  }

  await recordAuditEvent({
    request,
    action: "ADMIN_EXAM_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: {
      examId: res.exam.id,
      title: res.exam.title,
      subjectId: res.exam.subjectId ?? null,
      videoLessonId: res.exam.videoLessonId ?? null,
      requireVideoBeforeExam: Boolean(res.exam.requireVideoBeforeExam),
    },
  })
  return apiSuccess({ exam: res.exam }, "Exam created and published.", 201)
}

async function handlePatchAdminExam(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/exams",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, patchExamSchema)
  if (!body.ok) return body.response

  const isStudyMaterialPatch =
    body.data.subjectId !== undefined ||
    body.data.removeVideo !== undefined ||
    body.data.youtubeUrl !== undefined ||
    body.data.videoLessonId !== undefined ||
    body.data.requireVideoBeforeExam !== undefined ||
    body.data.minVideoWatchPercent !== undefined

  if (isStudyMaterialPatch && !body.data.status) {
    const res = await adminDb.exams.updateVideoGate(body.data.id, body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    await recordAuditEvent({
      request,
      action: "ADMIN_EXAM_VIDEO_UPDATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: {
        examId: body.data.id,
        subjectId: res.subjectId,
        videoLessonId: res.videoLesson?.id ?? null,
        requireVideoBeforeExam: res.requireVideoBeforeExam,
        minVideoWatchPercent: res.minVideoWatchPercent,
      },
    })
    return apiSuccess(
      {
        updated: true,
        subjectId: res.subjectId,
        subjectName: res.subjectName,
        videoLesson: res.videoLesson,
        requireVideoBeforeExam: res.requireVideoBeforeExam,
        minVideoWatchPercent: res.minVideoWatchPercent,
      },
      res.videoLesson || res.subjectId
        ? "Study material linked to exam."
        : "Study material removed from exam."
    )
  }

  const isSchedulePatch =
    body.data.publishResultsNow === true || body.data.endsAtIso !== undefined
  if (isSchedulePatch && !body.data.status) {
    const res = await adminDb.exams.updateResultSchedule(body.data.id, {
      endsAtIso: body.data.endsAtIso,
      publishResultsNow: body.data.publishResultsNow,
    })
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    await recordAuditEvent({
      request,
      action: body.data.publishResultsNow
        ? "ADMIN_EXAM_RESULTS_PUBLISHED"
        : "ADMIN_EXAM_SCHEDULE_UPDATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { examId: body.data.id, endsAtMs: res.endsAtMs },
    })
    return apiSuccess(
      { updated: true, endsAtMs: res.endsAtMs },
      body.data.publishResultsNow
        ? "Live exam closed — official results and merit list are now published for all students."
        : "Exam closing / result publish time updated."
    )
  }

  if (!body.data.status) {
    return apiError("No update fields provided.", 400, "NO_CHANGES")
  }

  if (body.data.status === "ARCHIVED") {
    const res = await archiveService.archiveExam(auth.user.id, body.data.id, {
      reason: body.data.reason ?? "Archived via Admin Studio",
    })
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    await recordAuditEvent({
      request,
      action: "ADMIN_EXAM_ARCHIVED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { examId: body.data.id, reason: body.data.reason ?? null },
    })
    return apiSuccess(
      { updated: true, archivedAtMs: res.archivedAtMs },
      "Exam archived."
    )
  }

  const ok = await adminDb.exams.updateStatus(body.data.id, body.data.status)
  if (!ok) {
    return apiError("Exam not found.", 404, "EXAM_NOT_FOUND")
  }
  await recordAuditEvent({
    request,
    action: "ADMIN_EXAM_RESTORED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { examId: body.data.id, status: body.data.status },
  })
  return apiSuccess({ updated: true }, "Exam status updated.")
}

export const GET = withApiGuard(handleGetAdminExams, {
  rateLimit: { scope: "admin-exams-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateAdminExam, {
  rateLimit: { scope: "admin-exams-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const PATCH = withApiGuard(handlePatchAdminExam, {
  rateLimit: { scope: "admin-exams-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
