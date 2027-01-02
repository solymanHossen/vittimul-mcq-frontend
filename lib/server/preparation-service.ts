import "server-only"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState, getUserProgressMap } from "@/lib/server/platform-store"
import { getHubState } from "@/lib/server/hub-store"
import { listMemoryDecks } from "@/lib/server/deck-memory-store"
import { getVideoProgressMapForUser } from "@/lib/server/video-gate-service"
import { computeTopicMastery } from "@/lib/engine/fsrs"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import { buildPaginationMeta } from "@/lib/pagination"
import {
  buildPreparationConfigKey,
  type PreparationCreateInput,
  type PreparationItem,
  type PreparationKeysResponse,
  type PreparationKind,
  type PreparationListResponse,
  type PreparationLiveMeta,
  type PreparationUpdateInput,
} from "@/types/preparation"

const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/)
const dateIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
const plannerOptionalFields = {
  pinned: z.boolean().optional(),
  targetDate: dateIsoSchema.nullable().optional(),
  note: z.string().trim().max(280).nullable().optional(),
}
const subjectFields = { subjectId: idSchema, topicId: idSchema.optional() }

export const preparationCreateSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("STUDY"),
    ...subjectFields,
    ...plannerOptionalFields,
  }),
  z.strictObject({
    kind: z.literal("EXAM"),
    examId: idSchema,
    ...plannerOptionalFields,
  }),
  z.strictObject({
    kind: z.literal("PRACTICE"),
    ...subjectFields,
    questionCount: z.number().int().min(1).max(100),
    difficulty: z.number().int().min(1).max(5).optional(),
    ...plannerOptionalFields,
  }),
  z.strictObject({
    kind: z.literal("REVIEW"),
    deckId: idSchema,
    ...plannerOptionalFields,
  }),
  z.strictObject({
    kind: z.literal("PAPER"),
    paperId: idSchema,
    ...plannerOptionalFields,
  }),
  z.strictObject({
    kind: z.literal("MISTAKES"),
    subjectId: idSchema.optional(),
    questionCount: z.number().int().min(1).max(100),
    ...plannerOptionalFields,
  }),
])

export const preparationUpdateSchema = z
  .strictObject({
    completed: z.boolean().optional(),
    pinned: z.boolean().optional(),
    targetDate: dateIsoSchema.nullable().optional(),
    note: z.string().trim().max(280).nullable().optional(),
    questionCount: z.number().int().min(1).max(100).optional(),
    difficulty: z.number().int().min(1).max(5).nullable().optional(),
  })
  .refine(
    (v) =>
      v.completed !== undefined ||
      v.pinned !== undefined ||
      v.targetDate !== undefined ||
      v.note !== undefined ||
      v.questionCount !== undefined ||
      v.difficulty !== undefined,
    { message: "At least one field must be updated." }
  )

export const preparationKindSchema = z.enum([
  "ALL",
  "STUDY",
  "EXAM",
  "PRACTICE",
  "REVIEW",
  "PAPER",
  "MISTAKES",
])
export const preparationStatusSchema = z.enum(["ALL", "ACTIVE", "COMPLETED"])

const ALLOWED_EXAM_STATUSES = [
  "PUBLISHED",
  "LIVE",
  "SCHEDULED",
  "ARCHIVED",
] as const

export class PreparationNotFoundError extends Error {
  constructor() {
    super("Selected item is unavailable.")
  }
}

export class PreparationConflictError extends Error {
  constructor() {
    super("এই কনফিগারেশনটি আগে থেকেই আপনার প্রস্তুতিতে আছে।")
  }
}

interface PreparationRow {
  id: string
  userId: string
  kind: string
  configKey: string
  subjectId: string | null
  topicId: string | null
  examId: string | null
  deckId: string | null
  paperId: string | null
  questionCount: number | null
  difficulty: number | null
  pinned: boolean
  targetDate: Date | null
  note: string | null
  completed: boolean
  createdAt: Date
  updatedAt: Date
}

interface ResolvedReference {
  title: string
  subtitle: string
  href: string
  live?: PreparationLiveMeta
}

const globals = globalThis as unknown as {
  __vittimulPreparation?: PreparationRow[]
}
function memoryRows() {
  return (globals.__vittimulPreparation ??= [])
}
export function resetPreparationMemoryStore() {
  globals.__vittimulPreparation = []
}

function parseDateIso(value: string | null | undefined): Date | null {
  if (!value) return null
  const [y, m, d] = value.split("-").map(Number)
  if (!y || !m || !d) return null
  const parsed = new Date(Date.UTC(y, m - 1, d))
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatDateIso(date: Date | null | undefined): string | null {
  if (!date) return null
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function normalizeNote(note: string | null | undefined): string | null {
  if (note === null || note === undefined) return null
  const trimmed = note.trim()
  return trimmed.length > 0 ? trimmed.slice(0, 280) : null
}

function buildStudyHref(
  subjectId: string,
  topic?: { id: string; name: string } | null
): string {
  const params = new URLSearchParams({
    subjectId,
    view: "subjects",
  })
  if (topic) {
    params.set("topicId", topic.id)
    params.set("q", topic.name)
  }
  return `/study-materials?${params.toString()}`
}

function buildPracticeHref(
  subjectId: string,
  topicId?: string | null,
  questionCount?: number | null,
  difficulty?: number | null
): string {
  const params = new URLSearchParams({ subjectId })
  if (topicId) params.set("topicId", topicId)
  if (typeof questionCount === "number" && questionCount > 0) {
    params.set("count", String(questionCount))
  }
  if (typeof difficulty === "number" && difficulty > 0) {
    params.set("difficulty", String(difficulty))
  }
  return `/quick-practice?${params.toString()}`
}

function sortPreparationRows(rows: PreparationRow[]): PreparationRow[] {
  return [...rows].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    const aTime = a.targetDate ? a.targetDate.getTime() : Number.POSITIVE_INFINITY
    const bTime = b.targetDate ? b.targetDate.getTime() : Number.POSITIVE_INFINITY
    if (aTime !== bTime) return aTime - bTime
    const createdDiff = b.createdAt.getTime() - a.createdAt.getTime()
    if (createdDiff !== 0) return createdDiff
    return b.id.localeCompare(a.id)
  })
}

async function verifyReferenceExists(
  userId: string,
  input: PreparationCreateInput
): Promise<void> {
  const memory = isMemoryTestMode()
  if (input.kind === "EXAM") {
    const exam = memory
      ? getPlatformState().exams.find(
          (e) =>
            e.id === input.examId &&
            (ALLOWED_EXAM_STATUSES as readonly string[]).includes(e.status) &&
            (e.visibility === "PUBLIC" || e.ownerId === userId)
        )
      : await prisma.exam.findFirst({
          where: {
            id: input.examId,
            deletedAt: null,
            status: { in: [...ALLOWED_EXAM_STATUSES] },
            OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
          },
          select: { id: true },
        })
    if (!exam) throw new PreparationNotFoundError()
    return
  }

  if (input.kind === "REVIEW") {
    const deck = memory
      ? listMemoryDecks(userId).find((d) => d.id === input.deckId)
      : await prisma.studyDeck.findFirst({
          where: { id: input.deckId, userId },
          select: { id: true },
        })
    if (!deck) throw new PreparationNotFoundError()
    return
  }

  if (input.kind === "PAPER") {
    const paper = memory
      ? getHubState().questionBankFolders.some((f) =>
          f.papers.some((p) => p.id === input.paperId)
        )
      : await prisma.questionBankPaper.findFirst({
          where: { id: input.paperId, deletedAt: null },
          select: { id: true },
        })
    if (!paper) throw new PreparationNotFoundError()
    return
  }

  if (input.kind === "MISTAKES") {
    if (!input.subjectId) return
    const subject = memory
      ? getPlatformState().subjects.find((s) => s.id === input.subjectId)
      : await prisma.subject.findFirst({
          where: { id: input.subjectId, deletedAt: null },
          select: { id: true },
        })
    if (!subject) throw new PreparationNotFoundError()
    return
  }

  const subject = memory
    ? getPlatformState().subjects.find((s) => s.id === input.subjectId)
    : await prisma.subject.findFirst({
        where: { id: input.subjectId, deletedAt: null },
        select: { id: true },
      })
  if (!subject) throw new PreparationNotFoundError()

  if (input.topicId) {
    const topic = memory
      ? getPlatformState().topics.find(
          (t) => t.id === input.topicId && t.subjectId === input.subjectId
        )
      : await prisma.topic.findFirst({
          where: {
            id: input.topicId,
            subjectId: input.subjectId,
            deletedAt: null,
          },
          select: { id: true },
        })
    if (!topic) throw new PreparationNotFoundError()
  }
}

function formatPreparationItem(
  row: PreparationRow,
  resolved: ResolvedReference | null
): PreparationItem {
  const available = resolved !== null
  const finalMeta: ResolvedReference = resolved ?? {
    title: "Unavailable item",
    subtitle: "This item is no longer available.",
    href: "/preparation",
  }
  return {
    id: row.id,
    kind: row.kind as PreparationKind,
    configKey: row.configKey,
    title: finalMeta.title,
    subtitle: finalMeta.subtitle,
    href: finalMeta.href,
    completed: row.completed,
    pinned: row.pinned,
    targetDateIso: formatDateIso(row.targetDate),
    note: row.note,
    available,
    ...(finalMeta.live ? { live: finalMeta.live } : {}),
    createdAtMs: row.createdAt.getTime(),
    updatedAtMs: row.updatedAt.getTime(),
    ...(row.subjectId ? { subjectId: row.subjectId } : {}),
    ...(row.topicId ? { topicId: row.topicId } : {}),
    ...(row.examId ? { examId: row.examId } : {}),
    ...(row.deckId ? { deckId: row.deckId } : {}),
    ...(row.paperId ? { paperId: row.paperId } : {}),
    ...(row.questionCount !== null ? { questionCount: row.questionCount } : {}),
    ...(row.difficulty !== null ? { difficulty: row.difficulty } : {}),
  }
}

/**
 * Resolves all referenced exams, decks, papers, subjects, topics AND real live
 * student progress (attempts, best score, due cards, mastery, videos watched,
 * paper read state, mistake count) in batched parallel queries — zero N+1.
 */
async function resolveRowsBatch(
  userId: string,
  rows: PreparationRow[]
): Promise<PreparationItem[]> {
  if (rows.length === 0) return []

  const examIds = Array.from(
    new Set(
      rows
        .filter((r) => r.kind === "EXAM" && r.examId)
        .map((r) => r.examId as string)
    )
  )
  const deckIds = Array.from(
    new Set(
      rows
        .filter((r) => r.kind === "REVIEW" && r.deckId)
        .map((r) => r.deckId as string)
    )
  )
  const paperIds = Array.from(
    new Set(
      rows
        .filter((r) => r.kind === "PAPER" && r.paperId)
        .map((r) => r.paperId as string)
    )
  )
  const subjectIds = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            (r.kind === "STUDY" ||
              r.kind === "PRACTICE" ||
              r.kind === "MISTAKES") &&
            r.subjectId
        )
        .map((r) => r.subjectId as string)
    )
  )
  const topicIds = Array.from(
    new Set(
      rows
        .filter((r) => (r.kind === "STUDY" || r.kind === "PRACTICE") && r.topicId)
        .map((r) => r.topicId as string)
    )
  )
  const hasMistakesRows = rows.some((r) => r.kind === "MISTAKES")

  const examMap = new Map<
    string,
    {
      title: string
      durationMin: number
      type: "PRACTICE" | "LIVE_MODEL_TEST" | "FIX_IT_CUSTOM" | "FRIEND_CHALLENGE" | "MICRO_DRILL"
      status: "DRAFT" | "IN_REVIEW" | "SCHEDULED" | "LIVE" | "PUBLISHED" | "REJECTED" | "ARCHIVED"
      startsAtMs: number | null
      endsAtMs: number | null
    }
  >()
  const examLiveMap = new Map<
    string,
    {
      attemptCount: number
      inProgressAttemptId: string | null
      bestScoreCenti: number | null
      hasSealedResult: boolean
    }
  >()
  const deckMap = new Map<
    string,
    { name: string; totalCards: number; dueCards: number; newCards: number }
  >()
  const paperMap = new Map<
    string,
    {
      id: string
      folderId: string
      examId: string | null
      title: string
      questionCount: number
      durationMin: number
      year: string
      isRead: boolean
    }
  >()
  const subjectMap = new Map<string, { name: string }>()
  const topicMap = new Map<
    string,
    { id: string; subjectId: string; name: string }
  >()
  const topicMasteryMap = new Map<
    string,
    { masteryScore: number; totalAnswered: number }
  >()
  const topicsBySubjectMap = new Map<string, string[]>()
  const videosByTopicMap = new Map<string, string[]>()
  let videoProgressMap: Record<
    string,
    { watchPercent: number; completedAtMs: number | null }
  > = {}
  let totalMistakeCount = 0
  const mistakeCountBySubject = new Map<string, number>()

  const nowMs = Date.now()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const hub = getHubState()
    const userProgress = getUserProgressMap(userId)

    if (examIds.length > 0) {
      const idSet = new Set(examIds)
      for (const e of state.exams) {
        if (
          idSet.has(e.id) &&
          (ALLOWED_EXAM_STATUSES as readonly string[]).includes(e.status) &&
          (e.visibility === "PUBLIC" || e.ownerId === userId)
        ) {
          examMap.set(e.id, {
            title: e.title,
            durationMin: e.durationMin,
            type: e.type,
            status: e.status,
            startsAtMs: e.startsAtMs ?? null,
            endsAtMs: e.endsAtMs ?? null,
          })
        }
      }
      for (const a of state.attempts) {
        if (a.userId !== userId || !examMap.has(a.examId)) continue
        const ex = examMap.get(a.examId)!
        const curr = examLiveMap.get(a.examId) ?? {
          attemptCount: 0,
          inProgressAttemptId: null,
          bestScoreCenti: null,
          hasSealedResult: false,
        }
        if (a.status === "IN_PROGRESS") {
          curr.inProgressAttemptId = a.id
        } else if (a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED") {
          curr.attemptCount += 1
          const sealed = isLiveExamResultSealed(
            { type: ex.type, status: ex.status, endsAtMs: ex.endsAtMs },
            nowMs
          )
          if (sealed) {
            curr.hasSealedResult = true
          } else if (
            curr.bestScoreCenti === null ||
            a.finalScoreCenti > curr.bestScoreCenti
          ) {
            curr.bestScoreCenti = a.finalScoreCenti
          }
        }
        examLiveMap.set(a.examId, curr)
      }
    }

    if (deckIds.length > 0) {
      const idSet = new Set(deckIds)
      for (const d of listMemoryDecks(userId)) {
        if (idSet.has(d.id)) {
          deckMap.set(d.id, {
            name: d.name,
            totalCards: d.totalCards,
            dueCards: d.dueCount + d.learningCount,
            newCards: d.newCount,
          })
        }
      }
    }

    if (paperIds.length > 0) {
      const idSet = new Set(paperIds)
      for (const f of hub.questionBankFolders) {
        for (const p of f.papers) {
          if (idSet.has(p.id)) {
            paperMap.set(p.id, {
              id: p.id,
              folderId: f.id,
              examId: p.examId ?? null,
              title: p.title,
              questionCount: p.questionCount,
              durationMin: p.durationMin,
              year: p.year,
              isRead: false,
            })
          }
        }
      }
    }

    if (subjectIds.length > 0 || topicIds.length > 0) {
      const subSet = new Set(subjectIds)
      for (const s of state.subjects) {
        if (subSet.has(s.id)) subjectMap.set(s.id, { name: s.name })
      }
      for (const t of state.topics) {
        if (subSet.has(t.subjectId) || topicIds.includes(t.id)) {
          topicMap.set(t.id, {
            id: t.id,
            subjectId: t.subjectId,
            name: t.name,
          })
          const arr = topicsBySubjectMap.get(t.subjectId) ?? []
          arr.push(t.id)
          topicsBySubjectMap.set(t.subjectId, arr)
        }
      }
      const masteryList = computeTopicMastery({
        subjects: state.subjects,
        topics: state.topics,
        questions: state.questions,
        progressMap: userProgress,
      })
      for (const m of masteryList) {
        topicMasteryMap.set(m.topicId, {
          masteryScore: m.masteryScore,
          totalAnswered: m.totalAnswered,
        })
      }
      const relevantTopicSet = new Set(topicMap.keys())
      const relevantVideoIds: string[] = []
      for (const v of state.videos) {
        if (v.topicId && relevantTopicSet.has(v.topicId)) {
          const list = videosByTopicMap.get(v.topicId) ?? []
          list.push(v.id)
          videosByTopicMap.set(v.topicId, list)
          relevantVideoIds.push(v.id)
        }
      }
      if (relevantVideoIds.length > 0) {
        videoProgressMap = await getVideoProgressMapForUser(
          userId,
          relevantVideoIds
        )
      }
    }

    if (hasMistakesRows) {
      const qTopicMap = new Map(state.questions.map((q) => [q.id, q.topicId]))
      const tSubMap = new Map(state.topics.map((t) => [t.id, t.subjectId]))
      for (const p of Object.values(userProgress)) {
        if (p.mistakeCount > 0) {
          totalMistakeCount += 1
          const tid = qTopicMap.get(p.questionId)
          const sid = tid ? tSubMap.get(tid) : undefined
          if (sid) {
            mistakeCountBySubject.set(
              sid,
              (mistakeCountBySubject.get(sid) ?? 0) + 1
            )
          }
        }
      }
    }
  } else {
    const nowDate = new Date(nowMs)
    const [
      examRows,
      attemptRows,
      deckRows,
      deckCards,
      paperRows,
      paperReadRows,
      subjectRows,
      topicRows,
      mistakeRows,
    ] = await Promise.all([
      examIds.length > 0
        ? prisma.exam.findMany({
            where: {
              id: { in: examIds },
              deletedAt: null,
              status: { in: [...ALLOWED_EXAM_STATUSES] },
              OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
            },
            select: {
              id: true,
              title: true,
              durationMin: true,
              type: true,
              status: true,
              startsAt: true,
              endsAt: true,
            },
          })
        : Promise.resolve([]),
      examIds.length > 0
        ? prisma.examAttempt.findMany({
            where: { userId, examId: { in: examIds } },
            select: {
              id: true,
              examId: true,
              status: true,
              finalScoreCenti: true,
            },
          })
        : Promise.resolve([]),
      deckIds.length > 0
        ? prisma.studyDeck.findMany({
            where: { id: { in: deckIds }, userId },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      deckIds.length > 0
        ? prisma.studyDeckCard.findMany({
            where: { userId, deckId: { in: deckIds } },
            select: { deckId: true, repetitions: true, nextReviewAt: true },
          })
        : Promise.resolve([]),
      paperIds.length > 0
        ? prisma.questionBankPaper.findMany({
            where: { id: { in: paperIds }, deletedAt: null },
            select: {
              id: true,
              folderId: true,
              examId: true,
              title: true,
              questionCount: true,
              durationMin: true,
              year: true,
            },
          })
        : Promise.resolve([]),
      paperIds.length > 0
        ? prisma.userPaperReadState.findMany({
            where: {
              userId,
              entityType: "PAPER",
              entityId: { in: paperIds },
              isChecked: true,
            },
            select: { entityId: true },
          })
        : Promise.resolve([]),
      subjectIds.length > 0
        ? prisma.subject.findMany({
            where: { id: { in: subjectIds }, deletedAt: null },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      subjectIds.length > 0 || topicIds.length > 0
        ? prisma.topic.findMany({
            where: {
              deletedAt: null,
              OR: [
                ...(subjectIds.length > 0
                  ? [{ subjectId: { in: subjectIds } }]
                  : []),
                ...(topicIds.length > 0 ? [{ id: { in: topicIds } }] : []),
              ],
            },
            select: { id: true, subjectId: true, name: true },
          })
        : Promise.resolve([]),
      hasMistakesRows
        ? prisma.userQuestionProgress.findMany({
            where: { userId, mistakeCount: { gt: 0 } },
            select: {
              question: {
                select: { topic: { select: { subjectId: true } } },
              },
            },
            take: 500,
          })
        : Promise.resolve([]),
    ])

    for (const e of examRows) {
      examMap.set(e.id, {
        title: e.title,
        durationMin: e.durationMin,
        type: e.type,
        status: e.status,
        startsAtMs: e.startsAt ? e.startsAt.getTime() : null,
        endsAtMs: e.endsAt ? e.endsAt.getTime() : null,
      })
    }

    for (const a of attemptRows) {
      const ex = examMap.get(a.examId)
      if (!ex) continue
      const curr = examLiveMap.get(a.examId) ?? {
        attemptCount: 0,
        inProgressAttemptId: null,
        bestScoreCenti: null,
        hasSealedResult: false,
      }
      if (a.status === "IN_PROGRESS") {
        curr.inProgressAttemptId = a.id
      } else if (a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED") {
        curr.attemptCount += 1
        const sealed = isLiveExamResultSealed(
          { type: ex.type, status: ex.status, endsAtMs: ex.endsAtMs },
          nowMs
        )
        if (sealed) {
          curr.hasSealedResult = true
        } else if (
          curr.bestScoreCenti === null ||
          a.finalScoreCenti > curr.bestScoreCenti
        ) {
          curr.bestScoreCenti = a.finalScoreCenti
        }
      }
      examLiveMap.set(a.examId, curr)
    }

    const deckStats = new Map<
      string,
      { totalCards: number; dueCards: number; newCards: number }
    >()
    for (const c of deckCards) {
      const stat = deckStats.get(c.deckId) ?? {
        totalCards: 0,
        dueCards: 0,
        newCards: 0,
      }
      stat.totalCards += 1
      if (c.repetitions === 0) {
        stat.newCards += 1
      } else if (c.nextReviewAt <= nowDate) {
        stat.dueCards += 1
      }
      deckStats.set(c.deckId, stat)
    }
    for (const d of deckRows) {
      const stat = deckStats.get(d.id) ?? {
        totalCards: 0,
        dueCards: 0,
        newCards: 0,
      }
      deckMap.set(d.id, { name: d.name, ...stat })
    }

    const readPaperSet = new Set(paperReadRows.map((r) => r.entityId))
    for (const p of paperRows) {
      paperMap.set(p.id, {
        id: p.id,
        folderId: p.folderId,
        examId: p.examId,
        title: p.title,
        questionCount: p.questionCount,
        durationMin: p.durationMin,
        year: p.year,
        isRead: readPaperSet.has(p.id),
      })
    }

    for (const s of subjectRows) {
      subjectMap.set(s.id, { name: s.name })
    }
    const allFetchedTopicIds: string[] = []
    for (const t of topicRows) {
      topicMap.set(t.id, { id: t.id, subjectId: t.subjectId, name: t.name })
      allFetchedTopicIds.push(t.id)
      const arr = topicsBySubjectMap.get(t.subjectId) ?? []
      arr.push(t.id)
      topicsBySubjectMap.set(t.subjectId, arr)
    }

    if (allFetchedTopicIds.length > 0) {
      const [masteryRows, videoRows] = await Promise.all([
        prisma.userTopicMastery.findMany({
          where: { userId, topicId: { in: allFetchedTopicIds } },
          select: { topicId: true, masteryScore: true, totalAnswered: true },
        }),
        prisma.videoLesson.findMany({
          where: { topicId: { in: allFetchedTopicIds } },
          select: { id: true, topicId: true },
        }),
      ])
      for (const m of masteryRows) {
        topicMasteryMap.set(m.topicId, {
          masteryScore: Math.round(m.masteryScore),
          totalAnswered: m.totalAnswered,
        })
      }
      const allVideoIds: string[] = []
      for (const v of videoRows) {
        if (!v.topicId) continue
        const list = videosByTopicMap.get(v.topicId) ?? []
        list.push(v.id)
        videosByTopicMap.set(v.topicId, list)
        allVideoIds.push(v.id)
      }
      if (allVideoIds.length > 0) {
        videoProgressMap = await getVideoProgressMapForUser(userId, allVideoIds)
      }
    }

    if (hasMistakesRows) {
      totalMistakeCount = mistakeRows.length
      for (const m of mistakeRows) {
        const sid = m.question.topic?.subjectId
        if (sid) {
          mistakeCountBySubject.set(
            sid,
            (mistakeCountBySubject.get(sid) ?? 0) + 1
          )
        }
      }
    }
  }

  return rows.map((row) => {
    if (row.kind === "EXAM") {
      const exam = row.examId ? examMap.get(row.examId) : undefined
      if (!exam) return formatPreparationItem(row, null)
      const stats = examLiveMap.get(row.examId!) ?? {
        attemptCount: 0,
        inProgressAttemptId: null,
        bestScoreCenti: null,
        hasSealedResult: false,
      }
      return formatPreparationItem(row, {
        title: exam.title,
        subtitle: `${exam.durationMin} min`,
        href: `/exams/${encodeURIComponent(row.examId!)}`,
        live: {
          ...stats,
          startsAtMs: exam.startsAtMs,
          readyToComplete: stats.attemptCount > 0 && !row.completed,
        },
      })
    }

    if (row.kind === "REVIEW") {
      const deck = row.deckId ? deckMap.get(row.deckId) : undefined
      if (!deck) return formatPreparationItem(row, null)
      return formatPreparationItem(row, {
        title: deck.name,
        subtitle: "Saved question review",
        href: `/practice?deck=${encodeURIComponent(row.deckId!)}&view=review`,
        live: {
          totalCards: deck.totalCards,
          dueCards: deck.dueCards,
          newCards: deck.newCards,
          readyToComplete:
            deck.totalCards > 0 &&
            deck.dueCards === 0 &&
            deck.newCards === 0 &&
            !row.completed,
        },
      })
    }

    if (row.kind === "PAPER") {
      const paper = row.paperId ? paperMap.get(row.paperId) : undefined
      if (!paper) return formatPreparationItem(row, null)
      return formatPreparationItem(row, {
        title: paper.title,
        subtitle: `${paper.questionCount} MCQs · ${paper.durationMin} min${paper.year ? ` · ${paper.year}` : ""}`,
        href: `/question-bank/${encodeURIComponent(paper.folderId)}?paper=${encodeURIComponent(paper.id)}`,
        live: {
          isRead: paper.isRead,
          paperExamId: paper.examId,
          readyToComplete: paper.isRead && !row.completed,
        },
      })
    }

    if (row.kind === "MISTAKES") {
      if (row.subjectId && !subjectMap.has(row.subjectId)) {
        return formatPreparationItem(row, null)
      }
      const subject = row.subjectId ? subjectMap.get(row.subjectId) : undefined
      const count = row.subjectId
        ? (mistakeCountBySubject.get(row.subjectId) ?? 0)
        : totalMistakeCount
      return formatPreparationItem(row, {
        title: subject
          ? `${subject.name} — ভুল প্রশ্ন সংশোধন`
          : "ভুল প্রশ্ন সংশোধন ড্রিল",
        subtitle: `${row.questionCount ?? 15} questions · Mistakes drill`,
        href: "/practice?view=wrong",
        live: {
          mistakeCount: count,
          readyToComplete: count === 0 && !row.completed,
        },
      })
    }

    const subject = row.subjectId ? subjectMap.get(row.subjectId) : undefined
    if (!subject) return formatPreparationItem(row, null)

    const topic = row.topicId ? topicMap.get(row.topicId) : undefined
    if (row.topicId && (!topic || topic.subjectId !== row.subjectId)) {
      return formatPreparationItem(row, null)
    }

    const scopedTopicIds = topic
      ? [topic.id]
      : (topicsBySubjectMap.get(row.subjectId!) ?? [])
    const masteryValues = scopedTopicIds
      .map((tid) => topicMasteryMap.get(tid))
      .filter((m): m is { masteryScore: number; totalAnswered: number } =>
        Boolean(m && m.totalAnswered > 0)
      )
    const masteryPercent =
      masteryValues.length > 0
        ? Math.round(
            masteryValues.reduce((sum, m) => sum + m.masteryScore, 0) /
              masteryValues.length
          )
        : null

    let videosTotal = 0
    let videosWatched = 0
    for (const tid of scopedTopicIds) {
      const vids = videosByTopicMap.get(tid) ?? []
      videosTotal += vids.length
      for (const vid of vids) {
        const vp = videoProgressMap[vid]
        if (vp && (vp.completedAtMs !== null || vp.watchPercent >= 80)) {
          videosWatched += 1
        }
      }
    }

    if (row.kind === "STUDY") {
      return formatPreparationItem(row, {
        title: topic?.name ?? subject.name,
        subtitle: topic ? subject.name : "Study materials",
        href: buildStudyHref(
          row.subjectId!,
          topic ? { id: topic.id, name: topic.name } : null
        ),
        live: {
          masteryPercent,
          videosTotal,
          videosWatched,
          readyToComplete:
            !row.completed &&
            ((videosTotal > 0 && videosWatched >= videosTotal) ||
              (masteryPercent !== null && masteryPercent >= 80)),
        },
      })
    }

    return formatPreparationItem(row, {
      title: topic?.name ?? subject.name,
      subtitle: `${row.questionCount ?? 10} questions${row.difficulty ? ` · Difficulty ${row.difficulty}` : ""}`,
      href: buildPracticeHref(
        row.subjectId!,
        row.topicId,
        row.questionCount,
        row.difficulty
      ),
      live: {
        masteryPercent,
        readyToComplete:
          !row.completed && masteryPercent !== null && masteryPercent >= 80,
      },
    })
  })
}

export async function addPreparationItem(
  userId: string,
  input: PreparationCreateInput
): Promise<PreparationItem> {
  await verifyReferenceExists(userId, input)
  const configKey = buildPreparationConfigKey(input)
  const targetDate = parseDateIso(input.targetDate)
  const note = normalizeNote(input.note)
  const pinned = Boolean(input.pinned)

  const data = {
    userId,
    kind: input.kind,
    configKey,
    subjectId: "subjectId" in input ? (input.subjectId ?? null) : null,
    topicId: "topicId" in input ? (input.topicId ?? null) : null,
    examId: input.kind === "EXAM" ? input.examId : null,
    deckId: input.kind === "REVIEW" ? input.deckId : null,
    paperId: input.kind === "PAPER" ? input.paperId : null,
    questionCount:
      input.kind === "PRACTICE" || input.kind === "MISTAKES"
        ? input.questionCount
        : null,
    difficulty: input.kind === "PRACTICE" ? (input.difficulty ?? null) : null,
    pinned,
    targetDate,
    note,
  }

  if (isMemoryTestMode()) {
    const rows = memoryRows()
    let row = rows.find((r) => r.userId === userId && r.configKey === configKey)
    if (!row) {
      row = {
        ...data,
        id: randomUUID().replaceAll("-", "").slice(0, 30),
        completed: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      rows.push(row)
    } else {
      row.completed = false
      if (input.pinned !== undefined) row.pinned = pinned
      if (input.targetDate !== undefined) row.targetDate = targetDate
      if (input.note !== undefined) row.note = note
      row.updatedAt = new Date()
    }
    const [item] = await resolveRowsBatch(userId, [row])
    return item!
  }

  const row = await prisma.preparationItem.upsert({
    where: { userId_configKey: { userId, configKey } },
    create: data,
    update: {
      completed: false,
      ...(input.pinned !== undefined ? { pinned } : {}),
      ...(input.targetDate !== undefined ? { targetDate } : {}),
      ...(input.note !== undefined ? { note } : {}),
    },
  })
  const [item] = await resolveRowsBatch(userId, [row])
  return item!
}

export async function listPreparationItems(
  userId: string,
  options: {
    kind: string
    status: string
    pinnedOnly?: boolean
    q?: string
    page: number
    pageSize: number
  }
): Promise<PreparationListResponse> {
  const kind = options.kind === "ALL" ? undefined : options.kind
  const completed =
    options.status === "ALL" ? undefined : options.status === "COMPLETED"
  const pinnedOnly = Boolean(options.pinnedOnly)
  const needle = (options.q ?? "").trim().slice(0, 80).toLowerCase()

  let rows: PreparationRow[]
  let counts: PreparationListResponse["counts"]
  let pagination: PreparationListResponse["pagination"]

  if (isMemoryTestMode()) {
    const own = memoryRows().filter((r) => r.userId === userId)
    counts = {
      all: own.length,
      study: own.filter((r) => r.kind === "STUDY").length,
      exam: own.filter((r) => r.kind === "EXAM").length,
      practice: own.filter((r) => r.kind === "PRACTICE").length,
      review: own.filter((r) => r.kind === "REVIEW").length,
      paper: own.filter((r) => r.kind === "PAPER").length,
      mistakes: own.filter((r) => r.kind === "MISTAKES").length,
      completed: own.filter((r) => r.completed).length,
      pinned: own.filter((r) => r.pinned && !r.completed).length,
    }
    const matched = sortPreparationRows(
      own.filter(
        (r) =>
          (!kind || r.kind === kind) &&
          (completed === undefined || r.completed === completed) &&
          (!pinnedOnly || r.pinned)
      )
    )
    if (needle) {
      const resolvedAll = await resolveRowsBatch(userId, matched)
      const searched = resolvedAll.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          (item.subtitle ?? "").toLowerCase().includes(needle) ||
          (item.note ?? "").toLowerCase().includes(needle)
      )
      pagination = buildPaginationMeta(
        searched.length,
        options.page,
        options.pageSize
      )
      const skip = (pagination.page - 1) * options.pageSize
      return {
        items: searched.slice(skip, skip + options.pageSize),
        counts,
        pagination,
      }
    }
    pagination = buildPaginationMeta(
      matched.length,
      options.page,
      options.pageSize
    )
    const skip = (pagination.page - 1) * options.pageSize
    rows = matched.slice(skip, skip + options.pageSize)
    return {
      items: await resolveRowsBatch(userId, rows),
      counts,
      pagination,
    }
  }

  const where = {
    userId,
    ...(kind ? { kind } : {}),
    ...(completed === undefined ? {} : { completed }),
    ...(pinnedOnly ? { pinned: true } : {}),
  }

  const [matchedTotal, groups, completedTotal, pinnedTotal] = await Promise.all([
    prisma.preparationItem.count({ where }),
    prisma.preparationItem.groupBy({
      by: ["kind"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.preparationItem.count({ where: { userId, completed: true } }),
    prisma.preparationItem.count({
      where: { userId, completed: false, pinned: true },
    }),
  ])

  counts = {
    all: 0,
    study: 0,
    exam: 0,
    practice: 0,
    review: 0,
    paper: 0,
    mistakes: 0,
    completed: completedTotal,
    pinned: pinnedTotal,
  }
  for (const group of groups) {
    counts.all += group._count._all
    const key = group.kind.toLowerCase()
    if (
      key === "study" ||
      key === "exam" ||
      key === "practice" ||
      key === "review" ||
      key === "paper" ||
      key === "mistakes"
    ) {
      counts[key] = group._count._all
    }
  }

  const allCandidates = await prisma.preparationItem.findMany({
    where,
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: needle ? 200 : Math.min(200, Math.max(matchedTotal, options.pageSize)),
  })
  const orderedCandidates = sortPreparationRows(allCandidates)

  if (needle) {
    const resolvedAll = await resolveRowsBatch(userId, orderedCandidates)
    const searched = resolvedAll.filter(
      (item) =>
        item.title.toLowerCase().includes(needle) ||
        (item.subtitle ?? "").toLowerCase().includes(needle) ||
        (item.note ?? "").toLowerCase().includes(needle)
    )
    pagination = buildPaginationMeta(
      searched.length,
      options.page,
      options.pageSize
    )
    const skip = (pagination.page - 1) * options.pageSize
    return {
      items: searched.slice(skip, skip + options.pageSize),
      counts,
      pagination,
    }
  }

  pagination = buildPaginationMeta(matchedTotal, options.page, options.pageSize)
  const skip = (pagination.page - 1) * options.pageSize
  rows = orderedCandidates.slice(skip, skip + options.pageSize)
  return {
    items: await resolveRowsBatch(userId, rows),
    counts,
    pagination,
  }
}

export async function listPreparationKeys(
  userId: string
): Promise<PreparationKeysResponse> {
  if (isMemoryTestMode()) {
    const own = memoryRows().filter((r) => r.userId === userId)
    const keys: PreparationKeysResponse["keys"] = {}
    let activeCount = 0
    for (const r of own) {
      keys[r.configKey] = { id: r.id, completed: r.completed }
      if (!r.completed) activeCount += 1
    }
    return { keys, activeCount }
  }

  const rows = await prisma.preparationItem.findMany({
    where: { userId },
    select: { id: true, configKey: true, completed: true },
    take: 500,
  })
  const keys: PreparationKeysResponse["keys"] = {}
  let activeCount = 0
  for (const r of rows) {
    keys[r.configKey] = { id: r.id, completed: r.completed }
    if (!r.completed) activeCount += 1
  }
  return { keys, activeCount }
}

export async function countActivePreparationItems(
  userId: string
): Promise<number> {
  if (isMemoryTestMode()) {
    return memoryRows().filter((r) => r.userId === userId && !r.completed)
      .length
  }
  return prisma.preparationItem.count({
    where: { userId, completed: false },
  })
}

function recomputeConfigKeyForRow(
  row: PreparationRow,
  nextQuestionCount: number | null,
  nextDifficulty: number | null
): string {
  if (row.kind === "PRACTICE" && row.subjectId && nextQuestionCount) {
    return buildPreparationConfigKey({
      kind: "PRACTICE",
      subjectId: row.subjectId,
      ...(row.topicId ? { topicId: row.topicId } : {}),
      questionCount: nextQuestionCount,
      ...(nextDifficulty ? { difficulty: nextDifficulty } : {}),
    })
  }
  if (row.kind === "MISTAKES" && nextQuestionCount) {
    return buildPreparationConfigKey({
      kind: "MISTAKES",
      ...(row.subjectId ? { subjectId: row.subjectId } : {}),
      questionCount: nextQuestionCount,
    })
  }
  return row.configKey
}

export async function updatePreparationItem(
  userId: string,
  id: string,
  patch: PreparationUpdateInput
): Promise<PreparationItem> {
  if (isMemoryTestMode()) {
    const rows = memoryRows()
    const row = rows.find((r) => r.id === id && r.userId === userId)
    if (!row) throw new PreparationNotFoundError()

    const nextQuestionCount =
      patch.questionCount !== undefined &&
      (row.kind === "PRACTICE" || row.kind === "MISTAKES")
        ? patch.questionCount
        : row.questionCount
    const nextDifficulty =
      patch.difficulty !== undefined && row.kind === "PRACTICE"
        ? patch.difficulty
        : row.difficulty
    const nextConfigKey = recomputeConfigKeyForRow(
      row,
      nextQuestionCount,
      nextDifficulty
    )
    if (
      nextConfigKey !== row.configKey &&
      rows.some(
        (other) =>
          other.id !== row.id &&
          other.userId === userId &&
          other.configKey === nextConfigKey
      )
    ) {
      throw new PreparationConflictError()
    }

    if (patch.completed !== undefined) row.completed = patch.completed
    if (patch.pinned !== undefined) row.pinned = patch.pinned
    if (patch.targetDate !== undefined) {
      row.targetDate = parseDateIso(patch.targetDate)
    }
    if (patch.note !== undefined) row.note = normalizeNote(patch.note)
    row.questionCount = nextQuestionCount
    row.difficulty = nextDifficulty
    row.configKey = nextConfigKey
    row.updatedAt = new Date()

    const [item] = await resolveRowsBatch(userId, [row])
    return item!
  }

  const existing = await prisma.preparationItem.findFirst({
    where: { id, userId },
  })
  if (!existing) throw new PreparationNotFoundError()

  const nextQuestionCount =
    patch.questionCount !== undefined &&
    (existing.kind === "PRACTICE" || existing.kind === "MISTAKES")
      ? patch.questionCount
      : existing.questionCount
  const nextDifficulty =
    patch.difficulty !== undefined && existing.kind === "PRACTICE"
      ? patch.difficulty
      : existing.difficulty
  const nextConfigKey = recomputeConfigKeyForRow(
    existing,
    nextQuestionCount,
    nextDifficulty
  )

  if (nextConfigKey !== existing.configKey) {
    const duplicate = await prisma.preparationItem.findFirst({
      where: {
        userId,
        configKey: nextConfigKey,
        NOT: { id: existing.id },
      },
      select: { id: true },
    })
    if (duplicate) throw new PreparationConflictError()
  }

  const updated = await prisma.preparationItem.update({
    where: { id: existing.id },
    data: {
      ...(patch.completed !== undefined ? { completed: patch.completed } : {}),
      ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
      ...(patch.targetDate !== undefined
        ? { targetDate: parseDateIso(patch.targetDate) }
        : {}),
      ...(patch.note !== undefined ? { note: normalizeNote(patch.note) } : {}),
      questionCount: nextQuestionCount,
      difficulty: nextDifficulty,
      configKey: nextConfigKey,
    },
  })
  const [item] = await resolveRowsBatch(userId, [updated])
  return item!
}

export async function deletePreparationItem(
  userId: string,
  id: string
): Promise<void> {
  if (isMemoryTestMode()) {
    const index = memoryRows().findIndex(
      (r) => r.id === id && r.userId === userId
    )
    if (index < 0) throw new PreparationNotFoundError()
    memoryRows().splice(index, 1)
    return
  }
  const deleted = await prisma.preparationItem.deleteMany({
    where: { id, userId },
  })
  if (deleted.count === 0) throw new PreparationNotFoundError()
}

export async function clearCompletedPreparationItems(
  userId: string
): Promise<number> {
  if (isMemoryTestMode()) {
    const rows = memoryRows()
    const before = rows.length
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (rows[i]!.userId === userId && rows[i]!.completed) {
        rows.splice(i, 1)
      }
    }
    return before - rows.length
  }
  const result = await prisma.preparationItem.deleteMany({
    where: { userId, completed: true },
  })
  return result.count
}

export async function listQuestionBankPapersForPicker(options: {
  q?: string
  page: number
  pageSize: number
}) {
  const trimmedQ = (options.q ?? "").trim().slice(0, 80)
  const lower = trimmedQ.toLowerCase()

  if (isMemoryTestMode()) {
    const hub = getHubState()
    const allPapers = hub.questionBankFolders.flatMap((f) =>
      f.papers.map((p) => ({
        id: p.id,
        folderId: f.id,
        folderName: f.name,
        title: p.title,
        subtitle: p.subtitle,
        year: p.year,
        questionCount: p.questionCount,
        durationMin: p.durationMin,
      }))
    )
    const filtered = lower
      ? allPapers.filter(
          (p) =>
            p.title.toLowerCase().includes(lower) ||
            p.subtitle.toLowerCase().includes(lower) ||
            p.folderName.toLowerCase().includes(lower)
        )
      : allPapers
    const pagination = buildPaginationMeta(
      filtered.length,
      options.page,
      options.pageSize
    )
    const skip = (pagination.page - 1) * options.pageSize
    return {
      papers: filtered.slice(skip, skip + options.pageSize),
      pagination,
    }
  }

  const where = {
    deletedAt: null,
    ...(trimmedQ
      ? {
          OR: [
            { title: { contains: trimmedQ } },
            { subtitle: { contains: trimmedQ } },
            { year: { contains: trimmedQ } },
            { folder: { name: { contains: trimmedQ } } },
          ],
        }
      : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.questionBankPaper.count({ where }),
    prisma.questionBankPaper.findMany({
      where,
      select: {
        id: true,
        folderId: true,
        title: true,
        subtitle: true,
        year: true,
        questionCount: true,
        durationMin: true,
        folder: { select: { name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { order: "asc" }],
      skip: (Math.max(1, options.page) - 1) * options.pageSize,
      take: options.pageSize,
    }),
  ])

  const pagination = buildPaginationMeta(total, options.page, options.pageSize)
  return {
    papers: rows.map((p) => ({
      id: p.id,
      folderId: p.folderId,
      folderName: p.folder.name,
      title: p.title,
      subtitle: p.subtitle,
      year: p.year,
      questionCount: p.questionCount,
      durationMin: p.durationMin,
    })),
    pagination,
  }
}
