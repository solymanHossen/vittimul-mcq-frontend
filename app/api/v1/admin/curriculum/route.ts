import type { NextRequest } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/server/auth-service"
import { adminDb } from "@/lib/server/admin-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess, parseValidatedBody } from "@/lib/server/response"

const createCurriculumSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("SUBJECT"),
    name: z.string().trim().min(2).max(120),
    order: z.number().int().min(0).max(999).optional(),
  }),
  z.object({
    entity: z.literal("TOPIC"),
    subjectId: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional(),
    order: z.number().int().min(0).max(999).optional(),
  }),
  z.object({
    entity: z.literal("VIDEO"),
    topicId: z.string().trim().min(2).max(60).nullable().optional(),
    youtubeUrl: z.string().trim().min(5).max(300),
    title: z.string().trim().min(2).max(255),
    durationSec: z.number().int().min(0).max(86400).optional().default(0),
  }),
])

async function handleGetCurriculum(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "staff",
    endpoint: "/api/v1/admin/curriculum",
  })
  if (!auth.ok) return auth.response

  const data = await adminDb.curriculum.list()
  return apiSuccess(data, "Curriculum retrieved.")
}

async function handleCreateCurriculum(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/curriculum",
  })
  if (!auth.ok) return auth.response

  const body = await parseValidatedBody(request, createCurriculumSchema)
  if (!body.ok) return body.response

  if (body.data.entity === "SUBJECT") {
    const subject = await adminDb.curriculum.createSubject(body.data)
    await recordAuditEvent({
      request,
      action: "ADMIN_SUBJECT_CREATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: { subjectId: subject.id },
    })
    return apiSuccess({ subject }, "Subject created.", 201)
  }

  if (body.data.entity === "VIDEO") {
    const res = await adminDb.curriculum.createVideo(body.data)
    if (!res.ok) {
      return apiError(res.message, res.status, res.code)
    }
    await recordAuditEvent({
      request,
      action: "ADMIN_VIDEO_CREATED",
      severity: "INFO",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: {
        videoId: res.video.id,
        youtubeVideoId: res.video.youtubeVideoId,
        topicId: res.video.topicId,
      },
    })
    return apiSuccess({ video: res.video }, "YouTube video lesson saved.", 201)
  }

  const topic = await adminDb.curriculum.createTopic(body.data)
  if (!topic) {
    return apiError("Parent subject not found.", 404, "SUBJECT_NOT_FOUND")
  }
  await recordAuditEvent({
    request,
    action: "ADMIN_TOPIC_CREATED",
    severity: "INFO",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { topicId: topic.id, subjectId: topic.subjectId },
  })
  return apiSuccess({ topic }, "Topic created.", 201)
}

async function handleDeleteCurriculum(request: NextRequest) {
  const auth = await requireRole(request, {
    roles: "admin",
    endpoint: "/api/v1/admin/curriculum",
  })
  if (!auth.ok) return auth.response

  const entity = request.nextUrl.searchParams.get("entity")
  const id = request.nextUrl.searchParams.get("id")
  if (!id || (entity !== "SUBJECT" && entity !== "TOPIC" && entity !== "VIDEO")) {
    return apiError("Valid entity and id required.", 400, "INVALID_PARAMS")
  }

  const ok =
    entity === "SUBJECT"
      ? await adminDb.curriculum.deleteSubject(id)
      : entity === "VIDEO"
        ? await adminDb.curriculum.deleteVideo(id)
        : await adminDb.curriculum.deleteTopic(id)
  if (!ok) {
    return apiError("Item not found.", 404, "NOT_FOUND")
  }
  await recordAuditEvent({
    request,
    action: `ADMIN_${entity}_DELETED`,
    severity: "WARN",
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    metadata: { entity, id },
  })
  return apiSuccess({ deleted: true, id }, `${entity} deleted.`)
}

export const GET = withApiGuard(handleGetCurriculum, {
  rateLimit: { scope: "admin-curriculum-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleCreateCurriculum, {
  rateLimit: { scope: "admin-curriculum-write", ...RATE_LIMIT_POLICIES.adminMutation },
})

export const DELETE = withApiGuard(handleDeleteCurriculum, {
  rateLimit: { scope: "admin-curriculum-write", ...RATE_LIMIT_POLICIES.adminMutation },
})
