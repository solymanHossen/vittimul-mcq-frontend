import "server-only"
import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/server/prisma"
import { getOrSetCache, invalidateCacheByPrefix } from "@/lib/server/cache"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { resolveOrUpsertVideoLesson } from "@/lib/server/video-gate-service"
import { db } from "@/lib/server/db"
import { getHubState } from "@/lib/server/hub-store"
import { getPlatformState } from "@/lib/server/platform-store"
import {
  DEFAULT_BRAND_COLOR,
  normalizeHexColor,
} from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"
import {
  computeContentHash,
  publishQuestionImmutable,
  validateQuestionPublish,
} from "@/lib/engine/curriculum"
import type {
  ContentStatus,
  Exam,
  ExamCategory,
  OptionKey,
  Question,
  QuestionBankFolder,
  QuestionReport,
  Subject,
  TargetTrack,
  Topic,
  VideoLesson,
} from "@/types/domain"
import type { UserRole } from "@/lib/generated/prisma/client"

function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return cleaned || `item-${randomUUID().slice(0, 6)}`
}

function normalizeCode(value: string): string {
  const cleaned = value
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32)
  return cleaned || `CAT_${randomUUID().slice(0, 4).toUpperCase()}`
}

function mapCategoryCodeToTrack(code: string): TargetTrack {
  const upper = code.toUpperCase()
  if (upper === "BCS") return "BCS"
  if (upper === "BANK") return "BANK"
  if (upper === "NTRCA") return "NTRCA"
  if (upper === "PRIMARY") return "PRIMARY"
  return "GENERAL"
}

export interface AdminUserSummary {
  id: string
  name: string | null
  email: string
  phone: string | null
  role: string
  isActive: boolean
  targetTrack: string
  categoryId: string | null
  categoryName: string | null
  contributorPoints: number
  streakDays: number
  attemptCount: number
  createdAtMs: number
}

export interface AdminOverviewStats {
  totalUsers: number
  activeCategories: number
  totalSubjects: number
  totalTopics: number
  publishedQuestions: number
  draftQuestions: number
  totalFolders: number
  totalTestSets: number
  liveExams: number
  totalAttempts: number
  pendingReports: number
}

export const adminDb = {
  /* ======================================================================== */
  /* 1. Dynamic Exam Categories (Zero Hardcoded Categories!)                  */
  /* ======================================================================== */
  categories: {
    async list(includeInactive = false): Promise<ExamCategory[]> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        return hub.categories
          .filter((c) => includeInactive || c.isActive)
          .sort((a, b) => a.order - b.order)
          .map((c) => ({
            ...c,
            folderCount: hub.questionBankFolders.filter(
              (f) => f.category === c.code || f.categoryId === c.id
            ).length,
            examCount: getPlatformState().exams.filter(
              (e) => e.categoryId === c.id || e.targetTrack === c.code
            ).length,
          }))
      }

      const rows = await prisma.examCategory.findMany({
        where: {
          deletedAt: null,
          ...(includeInactive ? {} : { isActive: true }),
        },
        include: {
          _count: {
            select: {
              folders: { where: { deletedAt: null } },
              exams: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ order: "asc" }, { name: "asc" }],
      })

      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        code: r.code,
        brandColor: normalizeHexColor(r.brandColor, DEFAULT_BRAND_COLOR),
        brandIcon: normalizeBrandIcon(r.brandIcon),
        description: r.description ?? "",
        order: r.order,
        isActive: r.isActive,
        folderCount: r._count.folders,
        examCount: r._count.exams,
      }))
    },

    async create(input: {
      name: string
      code?: string
      brandColor?: string
      brandIcon?: string
      description?: string
      order?: number
      isActive?: boolean
    }): Promise<ExamCategory> {
      const code = normalizeCode(input.code || input.name)
      const slug = slugify(input.name)
      const brandColor = normalizeHexColor(
        input.brandColor,
        DEFAULT_BRAND_COLOR
      )
      const brandIcon = normalizeBrandIcon(input.brandIcon)

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const created: ExamCategory = {
          id: `cat_${randomUUID().slice(0, 8)}`,
          name: input.name.trim(),
          slug,
          code,
          brandColor,
          brandIcon,
          description: (input.description ?? "").trim(),
          order: input.order ?? hub.categories.length + 1,
          isActive: input.isActive ?? true,
          folderCount: 0,
          examCount: 0,
        }
        hub.categories.push(created)
        return created
      }

      const [count, slugExists, codeExists] = await Promise.all([
        prisma.examCategory.count({ where: { deletedAt: null } }),
        prisma.examCategory.findUnique({ where: { slug }, select: { id: true } }),
        prisma.examCategory.findUnique({ where: { code }, select: { id: true } }),
      ])
      const uniqueSlug = slugExists
        ? `${slug}-${randomUUID().slice(0, 4)}`
        : slug
      const uniqueCode = codeExists
        ? `${code.slice(0, 27)}_${randomUUID().slice(0, 4).toUpperCase()}`
        : code
      const created = await prisma.examCategory.create({
        data: {
          name: input.name.trim(),
          slug: uniqueSlug,
          code: uniqueCode,
          brandColor,
          brandIcon,
          description: (input.description ?? "").trim() || null,
          order: input.order ?? count + 1,
          isActive: input.isActive ?? true,
        },
      })

      return {
        id: created.id,
        name: created.name,
        slug: created.slug,
        code: created.code,
        brandColor: normalizeHexColor(created.brandColor, DEFAULT_BRAND_COLOR),
        brandIcon: normalizeBrandIcon(created.brandIcon),
        description: created.description ?? "",
        order: created.order,
        isActive: created.isActive,
        folderCount: 0,
        examCount: 0,
      }
    },

    async update(
      id: string,
      input: {
        name?: string
        code?: string
        brandColor?: string
        brandIcon?: string
        description?: string
        order?: number
        isActive?: boolean
      }
    ): Promise<ExamCategory | null> {
      const normalizedBrandColor =
        input.brandColor !== undefined
          ? normalizeHexColor(input.brandColor, DEFAULT_BRAND_COLOR)
          : undefined
      const normalizedBrandIcon =
        input.brandIcon !== undefined
          ? normalizeBrandIcon(input.brandIcon)
          : undefined

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const cat = hub.categories.find((c) => c.id === id)
        if (!cat) return null
        if (input.name !== undefined) {
          cat.name = input.name.trim()
          cat.slug = slugify(input.name)
        }
        if (input.code !== undefined) cat.code = normalizeCode(input.code)
        if (normalizedBrandColor !== undefined)
          cat.brandColor = normalizedBrandColor
        if (normalizedBrandIcon !== undefined)
          cat.brandIcon = normalizedBrandIcon
        if (input.description !== undefined)
          cat.description = input.description.trim()
        if (input.order !== undefined) cat.order = input.order
        if (input.isActive !== undefined) cat.isActive = input.isActive
        return cat
      }

      const existing = await prisma.examCategory.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return null

      const nextCode =
        input.code !== undefined ? normalizeCode(input.code) : existing.code
      const updated = await prisma.examCategory.update({
        where: { id },
        data: {
          ...(input.name !== undefined
            ? { name: input.name.trim(), slug: slugify(input.name) }
            : {}),
          ...(input.code !== undefined ? { code: nextCode } : {}),
          ...(normalizedBrandColor !== undefined
            ? { brandColor: normalizedBrandColor }
            : {}),
          ...(normalizedBrandIcon !== undefined
            ? { brandIcon: normalizedBrandIcon }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description.trim() || null }
            : {}),
          ...(input.order !== undefined ? { order: input.order } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: {
          _count: {
            select: {
              folders: { where: { deletedAt: null } },
              exams: { where: { deletedAt: null } },
            },
          },
        },
      })

      if (input.code !== undefined && nextCode !== existing.code) {
        await prisma.questionBankFolder.updateMany({
          where: { categoryId: id },
          data: { category: nextCode },
        })
      }

      return {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        code: updated.code,
        brandColor: normalizeHexColor(updated.brandColor, DEFAULT_BRAND_COLOR),
        brandIcon: normalizeBrandIcon(updated.brandIcon),
        description: updated.description ?? "",
        order: updated.order,
        isActive: updated.isActive,
        folderCount: updated._count.folders,
        examCount: updated._count.exams,
      }
    },

    async remove(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const idx = hub.categories.findIndex((c) => c.id === id)
        if (idx === -1) return false
        hub.categories.splice(idx, 1)
        return true
      }

      const existing = await prisma.examCategory.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      await prisma.examCategory.update({
        where: { id },
        data: {
          isActive: false,
          deletedAt: new Date(),
          slug: `${existing.slug}-del-${randomUUID().slice(0, 4)}`,
          code: `${existing.code}_D${randomUUID().slice(0, 3).toUpperCase()}`.slice(0, 32),
        },
      })
      return true
    },
  },

  /* ======================================================================== */
  /* 2. Dynamic Curriculum (Subjects & Topics CRUD)                           */
  /* ======================================================================== */
  curriculum: {
    async list(): Promise<{
      subjects: Array<Subject & { topicCount: number }>
      topics: Array<Topic & { subjectName: string; questionCount: number }>
      videos: Array<VideoLesson & { topicName: string | null }>
    }> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const subMap = new Map(state.subjects.map((s) => [s.id, s.name]))
        const topMap = new Map(state.topics.map((t) => [t.id, t.name]))
        return {
          subjects: state.subjects.map((s) => ({
            ...s,
            topicCount: state.topics.filter((t) => t.subjectId === s.id).length,
          })),
          topics: state.topics.map((t) => ({
            ...t,
            subjectName: subMap.get(t.subjectId) ?? "General",
            questionCount: state.questions.filter((q) => q.topicId === t.id)
              .length,
          })),
          videos: state.videos.map((v) => ({
            ...v,
            topicName: v.topicId ? (topMap.get(v.topicId) ?? null) : null,
          })),
        }
      }

      const [subjects, topics, videos] = await Promise.all([
        prisma.subject.findMany({
          where: { deletedAt: null },
          include: {
            _count: { select: { topics: { where: { deletedAt: null } } } },
          },
          orderBy: { order: "asc" },
          take: 200,
        }),
        prisma.topic.findMany({
          where: { deletedAt: null, subject: { deletedAt: null } },
          include: {
            subject: { select: { name: true } },
            _count: { select: { questions: { where: { deletedAt: null } } } },
          },
          orderBy: [{ subjectId: "asc" }, { order: "asc" }],
          take: 1000,
        }),
        prisma.videoLesson.findMany({
          include: {
            topic: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
      ])

      return {
        subjects: subjects.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          order: s.order,
          topicCount: s._count.topics,
        })),
        topics: topics.map((t) => ({
          id: t.id,
          subjectId: t.subjectId,
          parentId: t.parentId,
          name: t.name,
          slug: t.slug,
          description: t.description ?? "",
          order: t.order,
          subjectName: t.subject.name,
          questionCount: t._count.questions,
        })),
        videos: videos.map((v) => ({
          id: v.id,
          youtubeVideoId: v.youtubeVideoId,
          title: v.title,
          durationSec: v.durationSec,
          topicId: v.topicId,
          topicName: v.topic?.name ?? null,
        })),
      }
    },

    async createSubject(input: { name: string; order?: number }): Promise<Subject> {
      const slug = `${slugify(input.name)}-${randomUUID().slice(0, 4)}`
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const sub: Subject = {
          id: `sub_${randomUUID().slice(0, 8)}`,
          name: input.name.trim(),
          slug,
          order: input.order ?? state.subjects.length + 1,
        }
        state.subjects.push(sub)
        return sub
      }

      const count = await prisma.subject.count({ where: { deletedAt: null } })
      const created = await prisma.subject.create({
        data: {
          name: input.name.trim(),
          slug,
          order: input.order ?? count + 1,
        },
      })
      return {
        id: created.id,
        name: created.name,
        slug: created.slug,
        order: created.order,
      }
    },

    async deleteSubject(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const idx = state.subjects.findIndex((s) => s.id === id)
        if (idx === -1) return false
        state.subjects.splice(idx, 1)
        return true
      }

      const existing = await prisma.subject.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      const now = new Date()
      await prisma.$transaction(async (tx) => {
        const topicRows = await tx.topic.findMany({
          where: { subjectId: id, deletedAt: null },
          select: { id: true },
        })
        const topicIds = topicRows.map((t) => t.id)
        if (topicIds.length > 0) {
          await tx.question.updateMany({
            where: { topicId: { in: topicIds }, deletedAt: null },
            data: { deletedAt: now, activeMarker: null },
          })
          await tx.topic.updateMany({
            where: { id: { in: topicIds }, deletedAt: null },
            data: { deletedAt: now, activeMarker: null },
          })
        }
        await tx.subject.update({
          where: { id },
          data: { deletedAt: now, activeMarker: null },
        })
      })
      void invalidateCacheByPrefix("admin:overview")
      return true
    },

    async createTopic(input: {
      subjectId: string
      name: string
      description?: string
      order?: number
    }): Promise<Topic | null> {
      const slug = `${slugify(input.name)}-${randomUUID().slice(0, 4)}`
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        if (!state.subjects.some((s) => s.id === input.subjectId)) return null
        const top: Topic = {
          id: `top_${randomUUID().slice(0, 8)}`,
          subjectId: input.subjectId,
          parentId: null,
          name: input.name.trim(),
          slug,
          description: (input.description ?? "").trim(),
          order: input.order ?? state.topics.length + 1,
        }
        state.topics.push(top)
        return top
      }

      const sub = await prisma.subject.findFirst({
        where: { id: input.subjectId, deletedAt: null },
      })
      if (!sub) return null

      const count = await prisma.topic.count({
        where: { subjectId: input.subjectId, deletedAt: null },
      })
      const created = await prisma.topic.create({
        data: {
          subjectId: input.subjectId,
          name: input.name.trim(),
          slug,
          description: (input.description ?? "").trim() || null,
          order: input.order ?? count + 1,
        },
      })
      return {
        id: created.id,
        subjectId: created.subjectId,
        parentId: created.parentId,
        name: created.name,
        slug: created.slug,
        description: created.description ?? "",
        order: created.order,
      }
    },

    async deleteTopic(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const idx = state.topics.findIndex((t) => t.id === id)
        if (idx === -1) return false
        state.topics.splice(idx, 1)
        return true
      }

      const existing = await prisma.topic.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      const now = new Date()
      await prisma.$transaction([
        prisma.topic.update({
          where: { id },
          data: { deletedAt: now, activeMarker: null },
        }),
        prisma.question.updateMany({
          where: { topicId: id, deletedAt: null },
          data: { deletedAt: now },
        }),
      ])
      return true
    },

    async createVideo(input: {
      youtubeUrl: string
      title: string
      durationSec?: number
      topicId?: string | null
    }): Promise<
      | { ok: true; video: VideoLesson }
      | { ok: false; status: number; code: string; message: string }
    > {
      const resolved = await resolveOrUpsertVideoLesson({
        youtubeUrlOrId: input.youtubeUrl,
        title: input.title,
        durationSec: input.durationSec,
        topicId: input.topicId ?? null,
      })
      if (!resolved.ok) return resolved
      if (!resolved.videoLesson) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_YOUTUBE_URL",
          message: "A valid YouTube video URL is required.",
        }
      }
      return { ok: true, video: resolved.videoLesson }
    },

    async deleteVideo(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const idx = state.videos.findIndex((v) => v.id === id)
        if (idx === -1) return false
        state.videos.splice(idx, 1)
        for (const exam of state.exams) {
          if (exam.videoLessonId === id) {
            exam.videoLessonId = null
            exam.videoLesson = null
            exam.requireVideoBeforeExam = false
          }
        }
        return true
      }

      const existing = await prisma.videoLesson.findUnique({ where: { id } })
      if (!existing) return false

      await prisma.videoLesson.delete({ where: { id } })
      void invalidateCacheByPrefix("exams:")
      return true
    },
  },

  /* ======================================================================== */
  /* 3. Questions Management (Prisma MySQL + Immutable Revisions)             */
  /* ======================================================================== */
  questions: {
    async listCursor(options?: {
      cursor?: string | null
      limit?: number
    }): Promise<{ questions: Question[]; nextCursor: string | null }> {
      const takeLimit = Math.min(Math.max(Math.trunc(options?.limit ?? 50), 1), 100)
      if (isMemoryTestMode()) {
        const all = getPlatformState().questions
        const startIdx = options?.cursor
          ? Math.max(0, all.findIndex((q) => q.id === options.cursor) + 1)
          : 0
        const slice = all.slice(startIdx, startIdx + takeLimit)
        const nextCursor =
          startIdx + takeLimit < all.length
            ? (slice[slice.length - 1]?.id ?? null)
            : null
        return { questions: slice, nextCursor }
      }

      const rows = await prisma.question.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          topicId: true,
          videoId: true,
          videoStartSec: true,
          videoEndSec: true,
          isVideoCheckpoint: true,
          confusionGroupId: true,
          statement: true,
          explanation: true,
          difficulty: true,
          contentHash: true,
          status: true,
          latestVersion: true,
          createdById: true,
          reviewedById: true,
          options: {
            select: {
              optionKey: true,
              label: true,
              explanation: true,
              isCorrect: true,
              order: true,
            },
            orderBy: { order: "asc" },
          },
          examSources: {
            select: {
              examSource: { select: { name: true } },
            },
          },
          stats: {
            select: {
              totalAttempts: true,
              totalCorrect: true,
              totalTimeSec: true,
            },
          },
        },
        ...(options?.cursor
          ? { cursor: { id: options.cursor }, skip: 1 }
          : {}),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: takeLimit + 1,
      })

      const hasMore = rows.length > takeLimit
      const pageRows = hasMore ? rows.slice(0, takeLimit) : rows
      const nextCursor = hasMore
        ? (pageRows[pageRows.length - 1]?.id ?? null)
        : null

      return {
        questions: pageRows.map((q) => ({
          id: q.id,
          topicId: q.topicId,
          videoId: q.videoId,
          videoStartSec: q.videoStartSec,
          videoEndSec: q.videoEndSec,
          isVideoCheckpoint: q.isVideoCheckpoint,
          confusionGroupId: q.confusionGroupId,
          statement: q.statement,
          explanation: q.explanation ?? "",
          difficulty: q.difficulty,
          contentHash: q.contentHash ?? "",
          status: q.status,
          latestVersion: q.latestVersion,
          createdById: q.createdById ?? "usr_author",
          reviewedById: q.reviewedById,
          examSourceNames: q.examSources.map((es) => es.examSource.name),
          options: q.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            explanation: o.explanation ?? undefined,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
          revisions: [],
          stats: {
            totalAttempts: q.stats?.totalAttempts ?? 0,
            totalCorrect: q.stats?.totalCorrect ?? 0,
            avgTimeSec:
              q.stats && q.stats.totalAttempts > 0
                ? Math.round(
                    Number(q.stats.totalTimeSec) / q.stats.totalAttempts
                  )
                : 0,
          },
        })),
        nextCursor,
      }
    },

    async list(): Promise<Question[]> {
      const { questions } = await this.listCursor({ limit: 100 })
      return questions
    },

    async create(
      actorId: string,
      input: {
        topicId: string
        statement: string
        explanation: string
        difficulty: number
        examSourceNames: string[]
        options: Array<{
          optionKey: OptionKey
          label: string
          isCorrect: boolean
        }>
        publishImmediately?: boolean
      }
    ): Promise<
      | { ok: true; question: Question }
      | { ok: false; status: number; code: string; message: string }
    > {
      const contentHash = computeContentHash(
        input.statement,
        input.options.map((o) => o.label)
      )

      if (isMemoryTestMode()) {
        const state = getPlatformState()
        if (!state.topics.some((t) => t.id === input.topicId)) {
          return {
            ok: false,
            status: 404,
            code: "TOPIC_NOT_FOUND",
            message: "Topic not found.",
          }
        }
        const status: ContentStatus = input.publishImmediately
          ? "PUBLISHED"
          : "IN_REVIEW"
        const question: Question = {
          id: `q_${randomUUID().slice(0, 12)}`,
          topicId: input.topicId,
          statement: input.statement,
          explanation: input.explanation,
          difficulty: input.difficulty,
          isVideoCheckpoint: false,
          contentHash,
          status,
          latestVersion: input.publishImmediately ? 1 : 0,
          createdById: actorId,
          reviewedById: input.publishImmediately ? actorId : null,
          examSourceNames: input.examSourceNames,
          options: input.options.map((o, idx) => ({
            optionKey: o.optionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            order: idx + 1,
          })),
          revisions: [],
          stats: { totalAttempts: 0, totalCorrect: 0, avgTimeSec: 0 },
        }
        state.questions.unshift(question)
        return { ok: true, question }
      }

      const topic = await prisma.topic.findFirst({
        where: { id: input.topicId, deletedAt: null },
      })
      if (!topic) {
        return {
          ok: false,
          status: 404,
          code: "TOPIC_NOT_FOUND",
          message: "Topic not found.",
        }
      }

      const duplicate = await prisma.question.findFirst({
        where: { contentHash, deletedAt: null },
        select: { id: true },
      })
      if (duplicate) {
        return {
          ok: false,
          status: 409,
          code: "DUPLICATE_QUESTION",
          message: "An identical question already exists in the bank.",
        }
      }

      const publishNow = Boolean(input.publishImmediately)
      const created = await prisma.question.create({
        data: {
          topicId: input.topicId,
          statement: input.statement,
          explanation: input.explanation,
          difficulty: input.difficulty,
          contentHash,
          status: publishNow ? "PUBLISHED" : "IN_REVIEW",
          latestVersion: publishNow ? 1 : 0,
          createdById: actorId,
          reviewedById: publishNow ? actorId : null,
          reviewedAt: publishNow ? new Date() : null,
          options: {
            create: input.options.map((o, idx) => ({
              optionKey: o.optionKey,
              label: o.label,
              isCorrect: o.isCorrect,
              order: idx + 1,
            })),
          },
          stats: { create: {} },
        },
        include: { options: { orderBy: { order: "asc" } } },
      })

      for (const sourceName of input.examSourceNames) {
        const clean = sourceName.trim()
        if (!clean) continue
        const src = await prisma.examSource.upsert({
          where: { name: clean },
          update: {},
          create: { name: clean, track: "GENERAL" },
        })
        await prisma.questionExamSource.upsert({
          where: {
            questionId_examSourceId: {
              questionId: created.id,
              examSourceId: src.id,
            },
          },
          update: {},
          create: { questionId: created.id, examSourceId: src.id },
        })
      }

      if (publishNow) {
        await prisma.questionRevision.create({
          data: {
            questionId: created.id,
            version: 1,
            statement: created.statement,
            explanation: created.explanation,
            options: created.options as unknown as object,
            metadata: { difficulty: created.difficulty, topicId: created.topicId },
          },
        })
      }

      return {
        ok: true,
        question: {
          id: created.id,
          topicId: created.topicId,
          statement: created.statement,
          explanation: created.explanation ?? "",
          difficulty: created.difficulty,
          isVideoCheckpoint: false,
          contentHash: created.contentHash ?? "",
          status: created.status,
          latestVersion: created.latestVersion,
          createdById: created.createdById ?? actorId,
          reviewedById: created.reviewedById,
          examSourceNames: input.examSourceNames,
          options: created.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
          revisions: [],
          stats: { totalAttempts: 0, totalCorrect: 0, avgTimeSec: 0 },
        },
      }
    },

    async publish(
      id: string,
      reviewerId: string
    ): Promise<
      | { ok: true; question: Question; revision: { version: number } }
      | { ok: false; status: number; code: string; message: string }
    > {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const idx = state.questions.findIndex((q) => q.id === id)
        if (idx === -1) {
          return {
            ok: false,
            status: 404,
            code: "QUESTION_NOT_FOUND",
            message: "Question not found.",
          }
        }
        const question = state.questions[idx]!
        const check = validateQuestionPublish({
          question,
          reviewerId,
          allQuestions: state.questions,
        })
        if (!check.ok) {
          return {
            ok: false,
            status: check.errorCode === "SELF_APPROVAL_FORBIDDEN" ? 403 : 400,
            code: check.errorCode ?? "PUBLISH_FAILED",
            message: check.message ?? "Question publish validation failed.",
          }
        }
        const published = publishQuestionImmutable(
          question,
          reviewerId,
          new Date().toISOString()
        )
        state.questions[idx] = published
        return {
          ok: true,
          question: published,
          revision: published.revisions[published.revisions.length - 1]!,
        }
      }

      const dbQ = await prisma.question.findFirst({
        where: { id, deletedAt: null },
        include: {
          options: { orderBy: { order: "asc" } },
          examSources: { include: { examSource: true } },
        },
      })
      if (!dbQ) {
        return {
          ok: false,
          status: 404,
          code: "QUESTION_NOT_FOUND",
          message: "Question not found.",
        }
      }

      if (dbQ.createdById && dbQ.createdById === reviewerId) {
        return {
          ok: false,
          status: 403,
          code: "SELF_APPROVAL_FORBIDDEN",
          message: "Authors cannot self-approve their own draft questions.",
        }
      }

      const correctCount = dbQ.options.filter((o) => o.isCorrect).length
      if (dbQ.options.length < 2 || correctCount !== 1) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_OPTIONS",
          message: "Question must have at least 2 options and exactly 1 correct option.",
        }
      }

      const nextVersion = dbQ.latestVersion + 1
      const [updated, revision] = await prisma.$transaction([
        prisma.question.update({
          where: { id: dbQ.id },
          data: {
            status: "PUBLISHED",
            latestVersion: nextVersion,
            reviewedById: reviewerId,
            reviewedAt: new Date(),
          },
          include: { options: { orderBy: { order: "asc" } } },
        }),
        prisma.questionRevision.create({
          data: {
            questionId: dbQ.id,
            version: nextVersion,
            statement: dbQ.statement,
            explanation: dbQ.explanation,
            options: dbQ.options as unknown as object,
            metadata: { difficulty: dbQ.difficulty, topicId: dbQ.topicId },
          },
        }),
      ])

      return {
        ok: true,
        question: {
          id: updated.id,
          topicId: updated.topicId,
          statement: updated.statement,
          explanation: updated.explanation ?? "",
          difficulty: updated.difficulty,
          isVideoCheckpoint: updated.isVideoCheckpoint,
          contentHash: updated.contentHash ?? "",
          status: updated.status,
          latestVersion: updated.latestVersion,
          createdById: updated.createdById ?? "usr_author",
          reviewedById: updated.reviewedById,
          examSourceNames: dbQ.examSources.map((es) => es.examSource.name),
          options: updated.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
          revisions: [],
          stats: { totalAttempts: 0, totalCorrect: 0, avgTimeSec: 0 },
        },
        revision: { version: revision.version },
      }
    },

    async archive(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const q = state.questions.find((item) => item.id === id)
        if (!q) return false
        q.status = "ARCHIVED"
        return true
      }

      const existing = await prisma.question.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      await prisma.question.update({
        where: { id },
        data: { status: "ARCHIVED", deletedAt: new Date(), activeMarker: null },
      })
      return true
    },
  },

  /* ======================================================================== */
  /* 4. Dynamic Hierarchical Question Bank (Folders + Reusable Test Sets)     */
  /* ======================================================================== */
  questionBank: {
    async listTree(): Promise<{
      folders: Array<
        QuestionBankFolder & {
          parentName: string | null
        }
      >
    }> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const byId = new Map(hub.questionBankFolders.map((f) => [f.id, f.name]))
        return {
          folders: hub.questionBankFolders.map((f) => ({
            ...f,
            parentName: f.parentId ? (byId.get(f.parentId) ?? null) : null,
          })),
        }
      }

      const rows = await prisma.questionBankFolder.findMany({
        where: { deletedAt: null },
        include: {
          parent: { select: { name: true } },
          categoryRef: { select: { id: true, name: true, code: true } },
          papers: {
            where: { deletedAt: null },
            orderBy: { order: "asc" },
            include: {
              exam: {
                select: {
                  id: true,
                  _count: { select: { draftQuestions: true } },
                },
              },
            },
          },
          _count: {
            select: {
              children: { where: { deletedAt: null } },
              papers: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ path: "asc" }, { order: "asc" }],
        take: 300,
      })

      return {
        folders: rows.map((f) => ({
          id: f.id,
          parentId: f.parentId,
          parentName: f.parent?.name ?? null,
          categoryId: f.categoryId,
          categoryName: f.categoryRef?.name ?? f.category,
          slug: f.slug ?? undefined,
          name: f.name,
          shortCode: f.shortCode,
          category: f.categoryRef?.code ?? f.category,
          subtitle: f.subtitle,
          path: f.path,
          depth: f.depth,
          childFolderCount: f._count.children,
          paperCount: f._count.papers,
          totalQuestions: f.totalQuestions,
          papers: f.papers.map((p) => ({
            id: p.id,
            folderId: p.folderId,
            examId: p.examId,
            title: p.title,
            subtitle: p.subtitle,
            unitCode: p.unitCode,
            year: p.year,
            questionCount:
              p.exam && p.exam._count.draftQuestions > 0
                ? p.exam._count.draftQuestions
                : p.questionCount,
            durationMin: p.durationMin,
            sourceTag: p.sourceTag,
            subjectIds: Array.isArray(p.subjectIds)
              ? p.subjectIds.filter((s): s is string => typeof s === "string")
              : [],
            isPracticeExam: p.isPracticeExam,
          })),
        })),
      }
    },

    async createFolder(input: {
      name: string
      shortCode: string
      subtitle: string
      categoryId: string
      parentId?: string | null
    }): Promise<
      | { ok: true; folder: QuestionBankFolder }
      | { ok: false; status: number; code: string; message: string }
    > {
      const shortCode = normalizeCode(input.shortCode).slice(0, 20)
      const slug = `${slugify(input.name)}-${randomUUID().slice(0, 4)}`

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const cat = hub.categories.find(
          (c) => c.id === input.categoryId || c.code === input.categoryId
        )
        if (!cat) {
          return {
            ok: false,
            status: 404,
            code: "CATEGORY_NOT_FOUND",
            message: "Category not found.",
          }
        }
        const parent = input.parentId
          ? hub.questionBankFolders.find((f) => f.id === input.parentId)
          : null
        const id = `qb_${randomUUID().slice(0, 8)}`
        const folder: QuestionBankFolder = {
          id,
          parentId: parent?.id ?? null,
          categoryId: cat.id,
          categoryName: cat.name,
          slug,
          name: input.name.trim(),
          shortCode,
          category: cat.code,
          subtitle: input.subtitle.trim(),
          path: parent ? `${parent.path ?? `/${parent.id}/`}${id}/` : `/${id}/`,
          depth: parent ? (parent.depth ?? 0) + 1 : 0,
          childFolderCount: 0,
          paperCount: 0,
          totalQuestions: 0,
          papers: [],
        }
        hub.questionBankFolders.push(folder)
        if (parent) {
          parent.childFolderCount = (parent.childFolderCount ?? 0) + 1
        }
        return { ok: true, folder }
      }

      const category = await prisma.examCategory.findFirst({
        where: {
          deletedAt: null,
          OR: [{ id: input.categoryId }, { code: input.categoryId }],
        },
      })
      if (!category) {
        return {
          ok: false,
          status: 404,
          code: "CATEGORY_NOT_FOUND",
          message: "Category not found.",
        }
      }

      const parent = input.parentId
        ? await prisma.questionBankFolder.findFirst({
            where: { id: input.parentId, deletedAt: null },
          })
        : null
      if (input.parentId && !parent) {
        return {
          ok: false,
          status: 404,
          code: "PARENT_NOT_FOUND",
          message: "Parent folder not found.",
        }
      }

      const id = `qb_${randomUUID().slice(0, 10)}`
      const path = parent ? `${parent.path}${id}/` : `/${id}/`
      const depth = parent ? parent.depth + 1 : 0
      const siblingCount = await prisma.questionBankFolder.count({
        where: { parentId: parent?.id ?? null, deletedAt: null },
      })

      const created = await prisma.questionBankFolder.create({
        data: {
          id,
          parentId: parent?.id ?? null,
          categoryId: category.id,
          name: input.name.trim(),
          slug,
          shortCode,
          category: category.code,
          subtitle: input.subtitle.trim(),
          path,
          depth,
          order: siblingCount + 1,
        },
      })

      if (parent) {
        await prisma.questionBankFolder.update({
          where: { id: parent.id },
          data: { childFolderCount: { increment: 1 } },
        })
      }

      return {
        ok: true,
        folder: {
          id: created.id,
          parentId: created.parentId,
          categoryId: created.categoryId,
          categoryName: category.name,
          slug: created.slug ?? undefined,
          name: created.name,
          shortCode: created.shortCode,
          category: category.code,
          subtitle: created.subtitle,
          path: created.path,
          depth: created.depth,
          childFolderCount: 0,
          paperCount: 0,
          totalQuestions: 0,
          papers: [],
        },
      }
    },

    async deleteFolder(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const idx = hub.questionBankFolders.findIndex((f) => f.id === id)
        if (idx === -1) return false
        hub.questionBankFolders.splice(idx, 1)
        return true
      }

      const existing = await prisma.questionBankFolder.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      const now = new Date()
      await prisma.$transaction(async (tx) => {
        const descendants = await tx.questionBankFolder.findMany({
          where: {
            deletedAt: null,
            OR: [
              { id },
              ...(existing.path
                ? [{ path: { startsWith: existing.path } }]
                : []),
            ],
          },
          select: { id: true },
        })
        const folderIds = descendants.map((d) => d.id)
        if (folderIds.length > 0) {
          await tx.questionBankPaper.updateMany({
            where: { folderId: { in: folderIds }, deletedAt: null },
            data: { deletedAt: now },
          })
          await tx.questionBankFolder.updateMany({
            where: { id: { in: folderIds }, deletedAt: null },
            data: { deletedAt: now },
          })
        }
        if (existing.parentId) {
          await tx.questionBankFolder.updateMany({
            where: { id: existing.parentId, childFolderCount: { gt: 0 } },
            data: { childFolderCount: { decrement: 1 } },
          })
        }
      })
      void invalidateCacheByPrefix("admin:overview")
      return true
    },

    async createPaper(
      actorId: string,
      input: {
        folderId: string
        title: string
        subtitle: string
        unitCode: string
        year: string
        durationMin: number
        negativeMarkCenti: number
        questionIds: string[]
      }
    ): Promise<
      | { ok: true; paperId: string; examId: string; questionCount: number }
      | { ok: false; status: number; code: string; message: string }
    > {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const folder = hub.questionBankFolders.find(
          (f) => f.id === input.folderId
        )
        if (!folder) {
          return {
            ok: false,
            status: 404,
            code: "FOLDER_NOT_FOUND",
            message: "Folder not found.",
          }
        }
        const paperId = `paper_${randomUUID().slice(0, 8)}`
        const examId = `exam_qb_${paperId}`
        const qIds =
          input.questionIds.length > 0
            ? input.questionIds
            : getPlatformState().questions.slice(0, 5).map((q) => q.id)
        getPlatformState().exams.unshift({
          id: examId,
          title: input.title.trim(),
          slug: `qb-${paperId}`,
          type: "PRACTICE",
          targetTrack: mapCategoryCodeToTrack(folder.category),
          categoryId: folder.categoryId,
          visibility: "PUBLIC",
          ownerId: actorId,
          status: "PUBLISHED",
          latestVersion: 1,
          questionCount: qIds.length,
          durationMin: input.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: input.negativeMarkCenti,
          shuffleQuestions: true,
          shuffleOptions: true,
          questionIds: qIds,
        })
        folder.papers.unshift({
          id: paperId,
          folderId: folder.id,
          examId,
          title: input.title.trim(),
          subtitle: input.subtitle.trim(),
          unitCode: input.unitCode.trim(),
          year: input.year.trim(),
          questionCount: qIds.length,
          durationMin: input.durationMin,
          sourceTag: input.title.trim(),
          subjectIds: [],
          isPracticeExam: true,
        })
        folder.paperCount = folder.papers.length
        return { ok: true, paperId, examId, questionCount: qIds.length }
      }

      const folder = await prisma.questionBankFolder.findFirst({
        where: { id: input.folderId, deletedAt: null },
      })
      if (!folder) {
        return {
          ok: false,
          status: 404,
          code: "FOLDER_NOT_FOUND",
          message: "Folder not found.",
        }
      }

      // Resolve reusable published questions
      let selectedQuestions =
        input.questionIds.length > 0
          ? await prisma.question.findMany({
              where: {
                id: { in: input.questionIds },
                status: "PUBLISHED",
                deletedAt: null,
              },
              include: { options: { orderBy: { order: "asc" } } },
            })
          : []

      if (selectedQuestions.length === 0) {
        selectedQuestions = await prisma.question.findMany({
          where: { status: "PUBLISHED", deletedAt: null },
          include: { options: { orderBy: { order: "asc" } } },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      }

      if (selectedQuestions.length === 0) {
        return {
          ok: false,
          status: 400,
          code: "NO_PUBLISHED_QUESTIONS",
          message: "Publish at least one question before creating a test set.",
        }
      }

      const paperId = `paper_${randomUUID().slice(0, 10)}`
      const examSlug = `qb-${paperId}`

      // Create ONE reusable canonical PUBLIC Exam shared by all users
      const canonicalExam = await prisma.exam.create({
        data: {
          title: input.title.trim(),
          slug: examSlug,
          type: "PRACTICE",
          visibility: "PUBLIC",
          targetTrack: mapCategoryCodeToTrack(folder.category),
          categoryId: folder.categoryId,
          status: "PUBLISHED",
          latestVersion: 1,
          questionCount: selectedQuestions.length,
          durationMin: input.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: input.negativeMarkCenti,
          shuffleQuestions: true,
          shuffleOptions: true,
          createdById: actorId,
          draftQuestions: {
            create: selectedQuestions.map((q, idx) => ({
              questionId: q.id,
              order: idx + 1,
            })),
          },
        },
      })

      const rev = await prisma.examRevision.create({
        data: {
          examId: canonicalExam.id,
          version: 1,
          title: canonicalExam.title,
          durationMin: canonicalExam.durationMin,
          marksPerCorrectCenti: canonicalExam.marksPerCorrectCenti,
          negativeMarkCenti: canonicalExam.negativeMarkCenti,
          shuffleQuestions: true,
          shuffleOptions: true,
        },
      })

      // Ensure QuestionRevisions & link ExamRevisionQuestion rows
      const qRevs = await prisma.questionRevision.findMany({
        where: { questionId: { in: selectedQuestions.map((q) => q.id) } },
        orderBy: { version: "desc" },
      })
      const qRevMap = new Map<string, string>()
      for (const qr of qRevs) {
        if (!qRevMap.has(qr.questionId)) qRevMap.set(qr.questionId, qr.id)
      }
      for (let i = 0; i < selectedQuestions.length; i++) {
        const q = selectedQuestions[i]!
        let qrId = qRevMap.get(q.id)
        if (!qrId) {
          const createdQr = await prisma.questionRevision.create({
            data: {
              questionId: q.id,
              version: Math.max(1, q.latestVersion || 1),
              statement: q.statement,
              explanation: q.explanation,
              options: q.options as unknown as object,
              metadata: { difficulty: q.difficulty, topicId: q.topicId },
            },
          })
          qrId = createdQr.id
        }
        await prisma.examRevisionQuestion.create({
          data: {
            examRevisionId: rev.id,
            questionRevisionId: qrId,
            position: i + 1,
          },
        })
      }

      const paperCount = await prisma.questionBankPaper.count({
        where: { folderId: folder.id, deletedAt: null },
      })
      await prisma.questionBankPaper.create({
        data: {
          id: paperId,
          folderId: folder.id,
          examId: canonicalExam.id,
          title: input.title.trim(),
          subtitle: input.subtitle.trim() || `${input.unitCode} · ${input.year}`,
          unitCode: input.unitCode.trim(),
          year: input.year.trim(),
          questionCount: selectedQuestions.length,
          durationMin: input.durationMin,
          sourceTag: input.title.trim(),
          subjectIds: [],
          isPracticeExam: true,
          order: paperCount + 1,
        },
      })

      await prisma.questionBankFolder.update({
        where: { id: folder.id },
        data: {
          paperCount: { increment: 1 },
          totalQuestions: { increment: selectedQuestions.length },
        },
      })

      return {
        ok: true,
        paperId,
        examId: canonicalExam.id,
        questionCount: selectedQuestions.length,
      }
    },

    async deletePaper(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        for (const f of hub.questionBankFolders) {
          const idx = f.papers.findIndex((p) => p.id === id)
          if (idx !== -1) {
            f.papers.splice(idx, 1)
            f.paperCount = f.papers.length
            return true
          }
        }
        return false
      }

      const paper = await prisma.questionBankPaper.findFirst({
        where: { id, deletedAt: null },
      })
      if (!paper) return false

      await prisma.$transaction(async (tx) => {
        await tx.questionBankPaper.update({
          where: { id },
          data: { deletedAt: new Date() },
        })
        await tx.$executeRaw`
          UPDATE question_bank_folders
          SET
            paperCount = GREATEST(0, paperCount - 1),
            totalQuestions = GREATEST(0, totalQuestions - ${paper.questionCount})
          WHERE id = ${paper.folderId}
        `
      })
      return true
    },
  },

  /* ======================================================================== */
  /* 5. Live & Practice Exams Management                                      */
  /* ======================================================================== */
  exams: {
    async listAll(): Promise<
      Array<Exam & { attemptCount: number; isArchivePaper: boolean }>
    > {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const subjectMap = new Map(state.subjects.map((s) => [s.id, s.name]))
        return state.exams.map((e) => ({
          ...e,
          subjectId: e.subjectId ?? null,
          subjectName: e.subjectId
            ? (e.subjectName ?? subjectMap.get(e.subjectId) ?? null)
            : null,
          attemptCount: state.attempts.filter((a) => a.examId === e.id).length,
          isArchivePaper: false,
        }))
      }

      const rows = await prisma.exam.findMany({
        where: { deletedAt: null },
        include: {
          categoryRef: { select: { id: true, code: true, name: true } },
          subjectRef: { select: { id: true, name: true } },
          videoLesson: {
            select: {
              id: true,
              youtubeVideoId: true,
              title: true,
              durationSec: true,
              topicId: true,
            },
          },
          draftQuestions: { orderBy: { order: "asc" }, select: { questionId: true } },
          _count: {
            select: { attempts: true, questionBankPapers: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })

      return rows.map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        type: e.type,
        targetTrack: e.targetTrack,
        categoryId: e.categoryId,
        categoryCode: e.categoryRef?.code ?? e.targetTrack,
        categoryName: e.categoryRef?.name ?? e.targetTrack,
        subjectId: e.subjectId ?? null,
        subjectName: e.subjectRef?.name ?? null,
        visibility: e.visibility,
        ownerId: e.createdById,
        status: e.status,
        latestVersion: e.latestVersion,
        durationMin: e.durationMin,
        marksPerCorrectCenti: e.marksPerCorrectCenti,
        negativeMarkCenti: e.negativeMarkCenti,
        shuffleQuestions: e.shuffleQuestions,
        shuffleOptions: e.shuffleOptions,
        startsAtMs: e.startsAt ? e.startsAt.getTime() : null,
        endsAtMs: e.endsAt ? e.endsAt.getTime() : null,
        videoLessonId: e.videoLessonId ?? null,
        videoLesson: e.videoLesson
          ? {
              id: e.videoLesson.id,
              youtubeVideoId: e.videoLesson.youtubeVideoId,
              title: e.videoLesson.title,
              durationSec: e.videoLesson.durationSec,
              topicId: e.videoLesson.topicId,
            }
          : null,
        requireVideoBeforeExam: e.requireVideoBeforeExam,
        minVideoWatchPercent: e.minVideoWatchPercent,
        questionIds: e.draftQuestions.map((dq) => dq.questionId),
        attemptCount: e._count.attempts,
        isArchivePaper: e._count.questionBankPapers > 0,
      }))
    },

    async create(
      actorId: string,
      input: {
        title: string
        type: "LIVE_MODEL_TEST" | "PRACTICE"
        categoryId: string
        subjectId?: string | null
        durationMin: number
        marksPerCorrectCenti: number
        negativeMarkCenti: number
        startsAtIso?: string | null
        endsAtIso?: string | null
        questionIds: string[]
        youtubeUrl?: string | null
        videoLessonId?: string | null
        videoTitle?: string | null
        videoDurationSec?: number | null
        requireVideoBeforeExam?: boolean
        minVideoWatchPercent?: number
      }
    ): Promise<
      | { ok: true; exam: Exam }
      | { ok: false; status: number; code: string; message: string }
    > {
      const startsAt = input.startsAtIso ? new Date(input.startsAtIso) : null
      const validStartsAt =
        startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt : null
      const endsAt = input.endsAtIso ? new Date(input.endsAtIso) : null
      const validEndsAt =
        endsAt && !Number.isNaN(endsAt.getTime()) ? endsAt : null
      if (
        validStartsAt &&
        validEndsAt &&
        validEndsAt.getTime() <= validStartsAt.getTime()
      ) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_SCHEDULE",
          message: "Result publish / closing time must be after the start time.",
        }
      }

      const resolvedVideo = await resolveOrUpsertVideoLesson({
        youtubeUrlOrId: input.youtubeUrl,
        videoLessonId: input.videoLessonId,
        title: input.videoTitle?.trim() || `${input.title.trim()} — Video Lesson`,
        durationSec: input.videoDurationSec ?? 0,
      })
      if (!resolvedVideo.ok) {
        return resolvedVideo
      }
      const attachedVideo = resolvedVideo.videoLesson
      const requireVideoBeforeExam = Boolean(
        attachedVideo && (input.requireVideoBeforeExam ?? true)
      )
      const minVideoWatchPercent = Math.max(
        0,
        Math.min(100, Math.round(input.minVideoWatchPercent ?? 80))
      )

      const trimmedSubjectId = input.subjectId?.trim() || null

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const state = getPlatformState()
        const cat = hub.categories.find(
          (c) => c.id === input.categoryId || c.code === input.categoryId
        )
        const subject = trimmedSubjectId
          ? state.subjects.find((s) => s.id === trimmedSubjectId) ?? null
          : null
        if (trimmedSubjectId && !subject) {
          return {
            ok: false,
            status: 404,
            code: "SUBJECT_NOT_FOUND",
            message: "Selected study material subject not found.",
          }
        }
        const qIds =
          input.questionIds.length > 0
            ? input.questionIds
            : state.questions.slice(0, 6).map((q) => q.id)
        const exam: Exam = {
          id: `exam_${randomUUID().slice(0, 10)}`,
          title: input.title.trim(),
          slug: `${slugify(input.title)}-${randomUUID().slice(0, 4)}`,
          type: input.type,
          targetTrack: mapCategoryCodeToTrack(cat?.code ?? "GENERAL"),
          categoryId: cat?.id ?? null,
          categoryCode: cat?.code ?? "GENERAL",
          categoryName: cat?.name ?? "General",
          subjectId: subject?.id ?? null,
          subjectName: subject?.name ?? null,
          visibility: "PUBLIC",
          ownerId: actorId,
          status: "PUBLISHED",
          latestVersion: 1,
          questionCount: qIds.length,
          durationMin: input.durationMin,
          marksPerCorrectCenti: input.marksPerCorrectCenti,
          negativeMarkCenti: input.negativeMarkCenti,
          shuffleQuestions: true,
          shuffleOptions: true,
          startsAtMs: validStartsAt ? validStartsAt.getTime() : null,
          endsAtMs: validEndsAt ? validEndsAt.getTime() : null,
          videoLessonId: attachedVideo?.id ?? null,
          videoLesson: attachedVideo,
          requireVideoBeforeExam,
          minVideoWatchPercent,
          questionIds: qIds,
        }
        getPlatformState().exams.unshift(exam)
        return { ok: true, exam }
      }

      const category = await prisma.examCategory.findFirst({
        where: {
          deletedAt: null,
          OR: [{ id: input.categoryId }, { code: input.categoryId }],
        },
      })
      if (!category) {
        return {
          ok: false,
          status: 404,
          code: "CATEGORY_NOT_FOUND",
          message: "Category not found.",
        }
      }

      const subject = trimmedSubjectId
        ? await prisma.subject.findFirst({
            where: { id: trimmedSubjectId, deletedAt: null },
            select: { id: true, name: true },
          })
        : null
      if (trimmedSubjectId && !subject) {
        return {
          ok: false,
          status: 404,
          code: "SUBJECT_NOT_FOUND",
          message: "Selected study material subject not found.",
        }
      }

      let selectedQuestions =
        input.questionIds.length > 0
          ? await prisma.question.findMany({
              where: {
                id: { in: input.questionIds },
                status: "PUBLISHED",
                deletedAt: null,
              },
              include: { options: { orderBy: { order: "asc" } } },
            })
          : []
      if (selectedQuestions.length === 0) {
        selectedQuestions = await prisma.question.findMany({
          where: { status: "PUBLISHED", deletedAt: null },
          include: { options: { orderBy: { order: "asc" } } },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      }
      if (selectedQuestions.length === 0) {
        return {
          ok: false,
          status: 400,
          code: "NO_PUBLISHED_QUESTIONS",
          message: "Publish at least one question before creating an exam.",
        }
      }

      const created = await prisma.exam.create({
        data: {
          title: input.title.trim(),
          slug: `${slugify(input.title)}-${randomUUID().slice(0, 6)}`,
          type: input.type,
          visibility: "PUBLIC",
          targetTrack: mapCategoryCodeToTrack(category.code),
          categoryId: category.id,
          subjectId: subject?.id ?? null,
          status: "PUBLISHED",
          latestVersion: 1,
          questionCount: selectedQuestions.length,
          durationMin: input.durationMin,
          marksPerCorrectCenti: input.marksPerCorrectCenti,
          negativeMarkCenti: input.negativeMarkCenti,
          startsAt: validStartsAt,
          endsAt: validEndsAt,
          shuffleQuestions: true,
          shuffleOptions: true,
          videoLessonId: attachedVideo?.id ?? null,
          requireVideoBeforeExam,
          minVideoWatchPercent,
          createdById: actorId,
          draftQuestions: {
            create: selectedQuestions.map((q, idx) => ({
              questionId: q.id,
              order: idx + 1,
            })),
          },
        },
        include: { draftQuestions: { orderBy: { order: "asc" } } },
      })

      const rev = await prisma.examRevision.create({
        data: {
          examId: created.id,
          version: 1,
          title: created.title,
          durationMin: created.durationMin,
          marksPerCorrectCenti: created.marksPerCorrectCenti,
          negativeMarkCenti: created.negativeMarkCenti,
          startsAt: created.startsAt,
          endsAt: created.endsAt,
          shuffleQuestions: true,
          shuffleOptions: true,
        },
      })

      const qRevs = await prisma.questionRevision.findMany({
        where: { questionId: { in: selectedQuestions.map((q) => q.id) } },
        orderBy: { version: "desc" },
      })
      const qRevMap = new Map<string, string>()
      for (const qr of qRevs) {
        if (!qRevMap.has(qr.questionId)) qRevMap.set(qr.questionId, qr.id)
      }
      for (let i = 0; i < selectedQuestions.length; i++) {
        const q = selectedQuestions[i]!
        let qrId = qRevMap.get(q.id)
        if (!qrId) {
          const createdQr = await prisma.questionRevision.create({
            data: {
              questionId: q.id,
              version: Math.max(1, q.latestVersion || 1),
              statement: q.statement,
              explanation: q.explanation,
              options: q.options as unknown as object,
              metadata: { difficulty: q.difficulty, topicId: q.topicId },
            },
          })
          qrId = createdQr.id
        }
        await prisma.examRevisionQuestion.create({
          data: {
            examRevisionId: rev.id,
            questionRevisionId: qrId,
            position: i + 1,
          },
        })
      }

      void invalidateCacheByPrefix("exams:")
      return {
        ok: true,
        exam: {
          id: created.id,
          title: created.title,
          slug: created.slug,
          type: created.type,
          targetTrack: created.targetTrack,
          categoryId: created.categoryId,
          categoryCode: category.code,
          categoryName: category.name,
          subjectId: subject?.id ?? null,
          subjectName: subject?.name ?? null,
          visibility: created.visibility,
          ownerId: created.createdById,
          status: created.status,
          latestVersion: created.latestVersion,
          durationMin: created.durationMin,
          marksPerCorrectCenti: created.marksPerCorrectCenti,
          negativeMarkCenti: created.negativeMarkCenti,
          shuffleQuestions: created.shuffleQuestions,
          shuffleOptions: created.shuffleOptions,
          startsAtMs: created.startsAt ? created.startsAt.getTime() : null,
          endsAtMs: created.endsAt ? created.endsAt.getTime() : null,
          videoLessonId: created.videoLessonId ?? null,
          videoLesson: attachedVideo,
          requireVideoBeforeExam: created.requireVideoBeforeExam,
          minVideoWatchPercent: created.minVideoWatchPercent,
          questionIds: created.draftQuestions.map((dq) => dq.questionId),
        },
      }
    },

    async updateStatus(id: string, status: ContentStatus): Promise<boolean> {
      if (isMemoryTestMode()) {
        const exam = getPlatformState().exams.find((e) => e.id === id)
        if (!exam) return false
        exam.status = status
        return true
      }

      const existing = await prisma.exam.findFirst({
        where: { id, deletedAt: null },
      })
      if (!existing) return false

      await prisma.exam.update({ where: { id }, data: { status } })
      void invalidateCacheByPrefix("exams:")
      return true
    },

    async updateResultSchedule(
      examId: string,
      input: { endsAtIso?: string | null; publishResultsNow?: boolean }
    ): Promise<
      | { ok: true; endsAtMs: number | null }
      | { ok: false; status: number; code: string; message: string }
    > {
      const targetDate = input.publishResultsNow
        ? new Date()
        : input.endsAtIso
          ? new Date(input.endsAtIso)
          : null

      if (targetDate && Number.isNaN(targetDate.getTime())) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_DATE",
          message: "Invalid closing / result publish time.",
        }
      }

      if (isMemoryTestMode()) {
        const exam = getPlatformState().exams.find((e) => e.id === examId)
        if (!exam) {
          return {
            ok: false,
            status: 404,
            code: "EXAM_NOT_FOUND",
            message: "Exam not found.",
          }
        }
        exam.endsAtMs = targetDate ? targetDate.getTime() : null
        return { ok: true, endsAtMs: exam.endsAtMs }
      }

      const existing = await prisma.exam.findFirst({
        where: { id: examId, deletedAt: null },
        select: { id: true },
      })
      if (!existing) {
        return {
          ok: false,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Exam not found.",
        }
      }

      await prisma.exam.update({
        where: { id: examId },
        data: { endsAt: targetDate },
      })
      void invalidateCacheByPrefix("exams:")
      void invalidateCacheByPrefix(`merit:v2:${examId}`)
      void invalidateCacheByPrefix(`exam:participants:${examId}`)
      return { ok: true, endsAtMs: targetDate ? targetDate.getTime() : null }
    },

    async updateVideoGate(
      examId: string,
      input: {
        subjectId?: string | null
        youtubeUrl?: string | null
        videoLessonId?: string | null
        videoTitle?: string | null
        videoDurationSec?: number | null
        requireVideoBeforeExam?: boolean
        minVideoWatchPercent?: number
        removeVideo?: boolean
      }
    ): Promise<
      | {
          ok: true
          subjectId: string | null
          subjectName: string | null
          videoLesson: VideoLesson | null
          requireVideoBeforeExam: boolean
          minVideoWatchPercent: number
        }
      | { ok: false; status: number; code: string; message: string }
    > {
      let attachedVideo: VideoLesson | null = null
      if (!input.removeVideo) {
        const resolved = await resolveOrUpsertVideoLesson({
          youtubeUrlOrId: input.youtubeUrl,
          videoLessonId: input.videoLessonId,
          title: input.videoTitle,
          durationSec: input.videoDurationSec ?? 0,
        })
        if (!resolved.ok) return resolved
        attachedVideo = resolved.videoLesson
      }

      const hasSubjectChange = input.subjectId !== undefined
      const trimmedSubjectId = input.subjectId?.trim() || null

      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const exam = state.exams.find((e) => e.id === examId)
        if (!exam) {
          return {
            ok: false,
            status: 404,
            code: "EXAM_NOT_FOUND",
            message: "Exam not found.",
          }
        }
        if (hasSubjectChange) {
          if (trimmedSubjectId) {
            const subject = state.subjects.find((s) => s.id === trimmedSubjectId)
            if (!subject) {
              return {
                ok: false,
                status: 404,
                code: "SUBJECT_NOT_FOUND",
                message: "Selected study material subject not found.",
              }
            }
            exam.subjectId = subject.id
            exam.subjectName = subject.name
          } else {
            exam.subjectId = null
            exam.subjectName = null
          }
        }
        const minVideoWatchPercent =
          input.minVideoWatchPercent !== undefined
            ? Math.max(0, Math.min(100, Math.round(input.minVideoWatchPercent)))
            : (exam.minVideoWatchPercent ?? 80)
        exam.videoLessonId = input.removeVideo
          ? null
          : (attachedVideo?.id ?? exam.videoLessonId ?? null)
        exam.videoLesson = input.removeVideo
          ? null
          : (attachedVideo ?? exam.videoLesson ?? null)
        exam.requireVideoBeforeExam = input.removeVideo
          ? false
          : Boolean(
              exam.videoLessonId &&
                (input.requireVideoBeforeExam ?? exam.requireVideoBeforeExam ?? true)
            )
        exam.minVideoWatchPercent = minVideoWatchPercent
        return {
          ok: true,
          subjectId: exam.subjectId ?? null,
          subjectName: exam.subjectName ?? null,
          videoLesson: exam.videoLesson ?? null,
          requireVideoBeforeExam: exam.requireVideoBeforeExam,
          minVideoWatchPercent: exam.minVideoWatchPercent,
        }
      }

      const existing = await prisma.exam.findFirst({
        where: { id: examId, deletedAt: null },
        include: {
          subjectRef: { select: { id: true, name: true } },
          videoLesson: {
            select: {
              id: true,
              youtubeVideoId: true,
              title: true,
              durationSec: true,
              topicId: true,
            },
          },
        },
      })
      if (!existing) {
        return {
          ok: false,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Exam not found.",
        }
      }

      let nextSubjectId = existing.subjectId ?? null
      let nextSubjectName = existing.subjectRef?.name ?? null
      if (hasSubjectChange) {
        if (trimmedSubjectId) {
          const subject = await prisma.subject.findFirst({
            where: { id: trimmedSubjectId, deletedAt: null },
            select: { id: true, name: true },
          })
          if (!subject) {
            return {
              ok: false,
              status: 404,
              code: "SUBJECT_NOT_FOUND",
              message: "Selected study material subject not found.",
            }
          }
          nextSubjectId = subject.id
          nextSubjectName = subject.name
        } else {
          nextSubjectId = null
          nextSubjectName = null
        }
      }

      const minVideoWatchPercent =
        input.minVideoWatchPercent !== undefined
          ? Math.max(0, Math.min(100, Math.round(input.minVideoWatchPercent)))
          : existing.minVideoWatchPercent
      const nextVideoId = input.removeVideo
        ? null
        : (attachedVideo?.id ?? existing.videoLessonId ?? null)
      const nextRequire = input.removeVideo
        ? false
        : Boolean(
            nextVideoId &&
              (input.requireVideoBeforeExam ?? existing.requireVideoBeforeExam)
          )

      await prisma.exam.update({
        where: { id: examId },
        data: {
          subjectId: nextSubjectId,
          videoLessonId: nextVideoId,
          requireVideoBeforeExam: nextRequire,
          minVideoWatchPercent,
        },
      })
      void invalidateCacheByPrefix("exams:")

      const finalVideo: VideoLesson | null = input.removeVideo
        ? null
        : (attachedVideo ??
            (existing.videoLesson
              ? {
                  id: existing.videoLesson.id,
                  youtubeVideoId: existing.videoLesson.youtubeVideoId,
                  title: existing.videoLesson.title,
                  durationSec: existing.videoLesson.durationSec,
                  topicId: existing.videoLesson.topicId,
                }
              : null))

      return {
        ok: true,
        subjectId: nextSubjectId,
        subjectName: nextSubjectName,
        videoLesson: finalVideo,
        requireVideoBeforeExam: nextRequire,
        minVideoWatchPercent,
      }
    },
  },

  /* ======================================================================== */
  /* 6. Users & RBAC Management                                               */
  /* ======================================================================== */
  users: {
    async listPaginated(
      q?: string,
      page = 1,
      pageSize = 20
    ): Promise<{ users: AdminUserSummary[]; total: number }> {
      if (isMemoryTestMode()) {
        return { users: [], total: 0 }
      }

      const where = {
        deletedAt: null,
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { email: { contains: q } },
                { phone: { contains: q } },
              ],
            }
          : {}),
      }

      const safePage = Math.max(1, page)
      const safePageSize = Math.min(Math.max(1, pageSize), 100)
      const [total, rows] = await Promise.all([
        prisma.user.count({ where }),
        prisma.user.findMany({
          where,
          include: {
            categoryRef: { select: { name: true } },
            _count: { select: { attempts: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (safePage - 1) * safePageSize,
          take: safePageSize,
        }),
      ])

      return {
        total,
        users: rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          isActive: u.isActive,
          targetTrack: u.targetTrack,
          categoryId: u.categoryId,
          categoryName: u.categoryRef?.name ?? u.targetTrack,
          contributorPoints: u.contributorPoints,
          streakDays: u.streakDays,
          attemptCount: u._count.attempts,
          createdAtMs: u.createdAt.getTime(),
        })),
      }
    },

    async list(q?: string): Promise<AdminUserSummary[]> {
      const { users } = await this.listPaginated(q, 1, 100)
      return users
    },

    async update(
      id: string,
      input: { role?: UserRole; isActive?: boolean; actorRole?: UserRole }
    ): Promise<
      | { ok: true; user: AdminUserSummary }
      | { ok: false; status: number; code: string; message: string }
    > {
      if (isMemoryTestMode()) {
        const existingMem = await db.users.findById(id)
        if (!existingMem) {
          return {
            ok: false,
            status: 404,
            code: "USER_NOT_FOUND",
            message: "User not found.",
          }
        }
        if (
          (existingMem.role === "SUPER_ADMIN" ||
            existingMem.role === "ADMIN" ||
            input.role === "ADMIN" ||
            input.role === "SUPER_ADMIN") &&
          input.actorRole &&
          input.actorRole !== "SUPER_ADMIN"
        ) {
          return {
            ok: false,
            status: 403,
            code: "SUPER_ADMIN_PROTECTED",
            message:
              "Only a Super Admin can assign or modify Admin or Super Admin accounts.",
          }
        }
        const shouldRevoke =
          (input.role !== undefined && input.role !== existingMem.role) ||
          input.isActive === false
        const updatedMem = await db.users.update(id, {
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        })
        if (!updatedMem) {
          return {
            ok: false,
            status: 404,
            code: "USER_NOT_FOUND",
            message: "User not found.",
          }
        }
        if (shouldRevoke) {
          await db.users.incrementTokenVersion(id)
          await db.refreshTokens.revokeAllForUser(id)
        }
        return {
          ok: true,
          user: {
            id: updatedMem.id,
            name: updatedMem.name,
            email: updatedMem.email,
            phone: updatedMem.phone ?? null,
            role: updatedMem.role,
            isActive: updatedMem.isActive,
            targetTrack: updatedMem.targetTrack,
            categoryId: updatedMem.categoryId ?? null,
            categoryName: null,
            contributorPoints: 0,
            streakDays: 0,
            attemptCount: 0,
            createdAtMs: Date.parse(updatedMem.createdAt) || Date.now(),
          },
        }
      }

      const existing = await prisma.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, role: true, isActive: true },
      })
      if (!existing) {
        return {
          ok: false,
          status: 404,
          code: "USER_NOT_FOUND",
          message: "User not found.",
        }
      }

      if (
        (existing.role === "SUPER_ADMIN" ||
          existing.role === "ADMIN" ||
          input.role === "ADMIN" ||
          input.role === "SUPER_ADMIN") &&
        input.actorRole &&
        input.actorRole !== "SUPER_ADMIN"
      ) {
        return {
          ok: false,
          status: 403,
          code: "SUPER_ADMIN_PROTECTED",
          message:
            "Only a Super Admin can assign or modify Admin or Super Admin accounts.",
        }
      }

      const shouldRevokeSessions =
        (input.role !== undefined && input.role !== existing.role) ||
        input.isActive === false

      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.user.update({
          where: { id },
          data: {
            ...(input.role !== undefined ? { role: input.role } : {}),
            ...(input.isActive !== undefined
              ? {
                  isActive: input.isActive,
                  disabledAt: input.isActive ? null : new Date(),
                }
              : {}),
            ...(shouldRevokeSessions
              ? { tokenVersion: { increment: 1 } }
              : {}),
          },
          include: {
            categoryRef: { select: { name: true } },
            _count: { select: { attempts: true } },
          },
        })

        if (shouldRevokeSessions) {
          await tx.refreshToken.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          })
        }

        return u
      })

      return {
        ok: true,
        user: {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          phone: updated.phone,
          role: updated.role,
          isActive: updated.isActive,
          targetTrack: updated.targetTrack,
          categoryId: updated.categoryId,
          categoryName: updated.categoryRef?.name ?? updated.targetTrack,
          contributorPoints: updated.contributorPoints,
          streakDays: updated.streakDays,
          attemptCount: updated._count.attempts,
          createdAtMs: updated.createdAt.getTime(),
        },
      }
    },
  },

  /* ======================================================================== */
  /* 7. Student Reports (Upgraded to Prisma MySQL)                            */
  /* ======================================================================== */
  reports: {
    async list(userId: string, isStaff: boolean): Promise<QuestionReport[]> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        return isStaff
          ? state.reports
          : state.reports.filter((r) => r.reportedById === userId)
      }

      const rows = await prisma.questionReport.findMany({
        where: isStaff ? undefined : { reportedById: userId },
        include: {
          reportedBy: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })

      return rows.map((r) => ({
        id: r.id,
        questionId: r.questionId,
        reportedById: r.reportedById,
        reportedByName: r.reportedBy.name || r.reportedBy.email,
        resolvedById: r.resolvedById,
        reason: r.reason,
        details: r.details ?? "",
        status: r.status,
        resolutionNote: r.resolutionNote ?? "",
        createdAtMs: r.createdAt.getTime(),
        resolvedAtMs: r.resolvedAt ? r.resolvedAt.getTime() : null,
      }))
    },

    async create(
      userId: string,
      userName: string,
      input: {
        questionId: string
        reason: QuestionReport["reason"]
        details: string
      }
    ): Promise<QuestionReport | null> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const q = state.questions.find((item) => item.id === input.questionId)
        if (!q) return null
        const report: QuestionReport = {
          id: `rep_${randomUUID().slice(0, 12)}`,
          questionId: q.id,
          reportedById: userId,
          reportedByName: userName,
          resolvedById: null,
          reason: input.reason,
          details: input.details,
          status: "PENDING",
          resolutionNote: "",
          createdAtMs: Date.now(),
          resolvedAtMs: null,
        }
        state.reports.unshift(report)
        return report
      }

      const q = await prisma.question.findFirst({
        where: { id: input.questionId, deletedAt: null },
        select: { id: true },
      })
      if (!q) return null

      const created = await prisma.questionReport.create({
        data: {
          questionId: q.id,
          reportedById: userId,
          reason: input.reason,
          details: input.details,
          status: "PENDING",
        },
      })

      return {
        id: created.id,
        questionId: created.questionId,
        reportedById: created.reportedById,
        reportedByName: userName,
        resolvedById: null,
        reason: created.reason,
        details: created.details ?? "",
        status: created.status,
        resolutionNote: "",
        createdAtMs: created.createdAt.getTime(),
        resolvedAtMs: null,
      }
    },

    async resolve(
      id: string,
      actorId: string,
      input: { status: "RESOLVED" | "REJECTED"; resolutionNote: string }
    ): Promise<
      | { ok: true; report: QuestionReport }
      | { ok: false; status: number; code: string; message: string }
    > {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const report = state.reports.find((r) => r.id === id)
        if (!report) {
          return {
            ok: false,
            status: 404,
            code: "REPORT_NOT_FOUND",
            message: "Report not found.",
          }
        }
        if (report.status !== "PENDING") {
          return {
            ok: false,
            status: 409,
            code: "REPORT_ALREADY_RESOLVED",
            message: "This report is already in a terminal state.",
          }
        }
        report.status = input.status
        report.resolutionNote = input.resolutionNote
        report.resolvedById = actorId
        report.resolvedAtMs = Date.now()
        return { ok: true, report }
      }

      const existing = await prisma.questionReport.findUnique({
        where: { id },
        include: { reportedBy: { select: { name: true, email: true } } },
      })
      if (!existing) {
        return {
          ok: false,
          status: 404,
          code: "REPORT_NOT_FOUND",
          message: "Report not found.",
        }
      }
      if (existing.status !== "PENDING") {
        return {
          ok: false,
          status: 409,
          code: "REPORT_ALREADY_RESOLVED",
          message: "This report is already in a terminal state.",
        }
      }

      const updated = await prisma.questionReport.update({
        where: { id },
        data: {
          status: input.status,
          resolutionNote: input.resolutionNote,
          resolvedById: actorId,
          resolvedAt: new Date(),
        },
      })

      return {
        ok: true,
        report: {
          id: updated.id,
          questionId: updated.questionId,
          reportedById: updated.reportedById,
          reportedByName: existing.reportedBy.name || existing.reportedBy.email,
          resolvedById: updated.resolvedById,
          reason: updated.reason,
          details: updated.details ?? "",
          status: updated.status,
          resolutionNote: updated.resolutionNote ?? "",
          createdAtMs: updated.createdAt.getTime(),
          resolvedAtMs: updated.resolvedAt ? updated.resolvedAt.getTime() : null,
        },
      }
    },
  },

  /* ======================================================================== */
  /* 8. Real-Time Admin Studio Overview KPIs                                  */
  /* ======================================================================== */
  async getOverview(): Promise<AdminOverviewStats> {
    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const hub = getHubState()
      return {
        totalUsers: 10,
        activeCategories: hub.categories.filter((c) => c.isActive).length,
        totalSubjects: state.subjects.length,
        totalTopics: state.topics.length,
        publishedQuestions: state.questions.filter(
          (q) => q.status === "PUBLISHED"
        ).length,
        draftQuestions: state.questions.filter((q) => q.status !== "PUBLISHED")
          .length,
        totalFolders: hub.questionBankFolders.length,
        totalTestSets: hub.questionBankFolders.reduce(
          (sum, f) => sum + f.papers.length,
          0
        ),
        liveExams: state.exams.filter((e) => e.status === "PUBLISHED").length,
        totalAttempts: state.attempts.length,
        pendingReports: state.reports.filter((r) => r.status === "PENDING")
          .length,
      }
    }

    return getOrSetCache("admin:overview", 30, async () => {
      const [row] = await prisma.$queryRaw<
        Array<{
          totalUsers: bigint | number
          activeCategories: bigint | number
          totalSubjects: bigint | number
          totalTopics: bigint | number
          publishedQuestions: bigint | number
          draftQuestions: bigint | number
          totalFolders: bigint | number
          totalTestSets: bigint | number
          liveExams: bigint | number
          totalAttempts: bigint | number
          pendingReports: bigint | number
        }>
      >`
        SELECT
          (SELECT COUNT(*) FROM users WHERE deletedAt IS NULL) AS totalUsers,
          (SELECT COUNT(*) FROM exam_categories WHERE isActive = 1 AND deletedAt IS NULL) AS activeCategories,
          (SELECT COUNT(*) FROM subjects WHERE deletedAt IS NULL) AS totalSubjects,
          (SELECT COUNT(*) FROM topics WHERE deletedAt IS NULL) AS totalTopics,
          (SELECT COUNT(*) FROM questions WHERE status = 'PUBLISHED' AND deletedAt IS NULL) AS publishedQuestions,
          (SELECT COUNT(*) FROM questions WHERE status <> 'PUBLISHED' AND deletedAt IS NULL) AS draftQuestions,
          (SELECT COUNT(*) FROM question_bank_folders WHERE deletedAt IS NULL) AS totalFolders,
          (SELECT COUNT(*) FROM question_bank_papers WHERE deletedAt IS NULL) AS totalTestSets,
          (SELECT COUNT(*) FROM exams e WHERE e.status = 'PUBLISHED' AND e.deletedAt IS NULL AND NOT EXISTS (SELECT 1 FROM question_bank_papers p WHERE p.examId = e.id)) AS liveExams,
          (SELECT COUNT(*) FROM exam_attempts) AS totalAttempts,
          (SELECT COUNT(*) FROM question_reports WHERE status = 'PENDING') AS pendingReports
      `

      return {
        totalUsers: Number(row?.totalUsers ?? 0),
        activeCategories: Number(row?.activeCategories ?? 0),
        totalSubjects: Number(row?.totalSubjects ?? 0),
        totalTopics: Number(row?.totalTopics ?? 0),
        publishedQuestions: Number(row?.publishedQuestions ?? 0),
        draftQuestions: Number(row?.draftQuestions ?? 0),
        totalFolders: Number(row?.totalFolders ?? 0),
        totalTestSets: Number(row?.totalTestSets ?? 0),
        liveExams: Number(row?.liveExams ?? 0),
        totalAttempts: Number(row?.totalAttempts ?? 0),
        pendingReports: Number(row?.pendingReports ?? 0),
      }
    })
  },
}
