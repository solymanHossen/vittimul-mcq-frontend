import "server-only"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { prisma } from "@/lib/server/prisma"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { listMemoryDecks } from "@/lib/server/deck-memory-store"
import { buildPaginationMeta } from "@/lib/pagination"
import {
  buildPreparationConfigKey,
  type PreparationCreateInput,
  type PreparationItem,
  type PreparationKeysResponse,
  type PreparationKind,
  type PreparationListResponse,
} from "@/types/preparation"

const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/)
const subjectFields = { subjectId: idSchema, topicId: idSchema.optional() }
export const preparationCreateSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("STUDY"), ...subjectFields }),
  z.strictObject({ kind: z.literal("EXAM"), examId: idSchema }),
  z.strictObject({
    kind: z.literal("PRACTICE"),
    ...subjectFields,
    questionCount: z.number().int().min(1).max(100),
    difficulty: z.number().int().min(1).max(5).optional(),
  }),
  z.strictObject({ kind: z.literal("REVIEW"), deckId: idSchema }),
])
export const preparationUpdateSchema = z.strictObject({
  completed: z.boolean(),
})
export const preparationKindSchema = z.enum([
  "ALL",
  "STUDY",
  "EXAM",
  "PRACTICE",
  "REVIEW",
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

interface PreparationRow {
  id: string
  userId: string
  kind: string
  configKey: string
  subjectId: string | null
  topicId: string | null
  examId: string | null
  deckId: string | null
  questionCount: number | null
  difficulty: number | null
  completed: boolean
  createdAt: Date
  updatedAt: Date
}

interface ResolvedReference {
  title: string
  subtitle: string
  href: string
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

async function resolveReference(
  userId: string,
  input: PreparationCreateInput
): Promise<ResolvedReference> {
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
          select: { title: true, durationMin: true },
        })
    if (!exam) throw new PreparationNotFoundError()
    return {
      title: exam.title,
      subtitle: `${exam.durationMin} min`,
      href: `/exams/${encodeURIComponent(input.examId)}`,
    }
  }
  if (input.kind === "REVIEW") {
    const deck = memory
      ? listMemoryDecks(userId).find((d) => d.id === input.deckId)
      : await prisma.studyDeck.findFirst({
          where: { id: input.deckId, userId },
          select: { name: true },
        })
    if (!deck) throw new PreparationNotFoundError()
    return {
      title: deck.name,
      subtitle: "Saved question review",
      href: `/practice?deck=${encodeURIComponent(input.deckId)}&view=review`,
    }
  }
  const subject = memory
    ? getPlatformState().subjects.find((s) => s.id === input.subjectId)
    : await prisma.subject.findFirst({
        where: { id: input.subjectId, deletedAt: null },
        select: { name: true },
      })
  if (!subject) throw new PreparationNotFoundError()
  const topic = input.topicId
    ? memory
      ? getPlatformState().topics.find(
          (t) => t.id === input.topicId && t.subjectId === input.subjectId
        )
      : await prisma.topic.findFirst({
          where: {
            id: input.topicId,
            subjectId: input.subjectId,
            deletedAt: null,
          },
          select: { id: true, name: true },
        })
    : null
  if (input.topicId && !topic) throw new PreparationNotFoundError()
  if (input.kind === "STUDY") {
    return {
      title: topic?.name ?? subject.name,
      subtitle: topic ? subject.name : "Study materials",
      href: buildStudyHref(
        input.subjectId,
        topic ? { id: input.topicId!, name: topic.name } : null
      ),
    }
  }
  return {
    title: topic?.name ?? subject.name,
    subtitle: `${input.questionCount} questions${input.difficulty ? ` · Difficulty ${input.difficulty}` : ""}`,
    href: buildPracticeHref(
      input.subjectId,
      input.topicId,
      input.questionCount,
      input.difficulty
    ),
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
    ...finalMeta,
    completed: row.completed,
    available,
    createdAtMs: row.createdAt.getTime(),
    updatedAtMs: row.updatedAt.getTime(),
    ...(row.subjectId ? { subjectId: row.subjectId } : {}),
    ...(row.topicId ? { topicId: row.topicId } : {}),
    ...(row.examId ? { examId: row.examId } : {}),
    ...(row.deckId ? { deckId: row.deckId } : {}),
    ...(row.questionCount !== null ? { questionCount: row.questionCount } : {}),
    ...(row.difficulty !== null ? { difficulty: row.difficulty } : {}),
  }
}

/**
 * Resolves all referenced exams, decks, subjects, and topics in at most 4
 * batched queries instead of N+1 per-row lookups.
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
  const subjectIds = Array.from(
    new Set(
      rows
        .filter((r) => (r.kind === "STUDY" || r.kind === "PRACTICE") && r.subjectId)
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

  const examMap = new Map<string, { title: string; durationMin: number }>()
  const deckMap = new Map<string, { name: string }>()
  const subjectMap = new Map<string, { name: string }>()
  const topicMap = new Map<string, { id: string; subjectId: string; name: string }>()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    if (examIds.length > 0) {
      const idSet = new Set(examIds)
      for (const e of state.exams) {
        if (
          idSet.has(e.id) &&
          (ALLOWED_EXAM_STATUSES as readonly string[]).includes(e.status) &&
          (e.visibility === "PUBLIC" || e.ownerId === userId)
        ) {
          examMap.set(e.id, { title: e.title, durationMin: e.durationMin })
        }
      }
    }
    if (deckIds.length > 0) {
      const idSet = new Set(deckIds)
      for (const d of listMemoryDecks(userId)) {
        if (idSet.has(d.id)) deckMap.set(d.id, { name: d.name })
      }
    }
    if (subjectIds.length > 0) {
      const idSet = new Set(subjectIds)
      for (const s of state.subjects) {
        if (idSet.has(s.id)) subjectMap.set(s.id, { name: s.name })
      }
    }
    if (topicIds.length > 0) {
      const idSet = new Set(topicIds)
      for (const t of state.topics) {
        if (idSet.has(t.id)) {
          topicMap.set(t.id, {
            id: t.id,
            subjectId: t.subjectId,
            name: t.name,
          })
        }
      }
    }
  } else {
    const [examRows, deckRows, subjectRows, topicRows] = await Promise.all([
      examIds.length > 0
        ? prisma.exam.findMany({
            where: {
              id: { in: examIds },
              deletedAt: null,
              status: { in: [...ALLOWED_EXAM_STATUSES] },
              OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
            },
            select: { id: true, title: true, durationMin: true },
          })
        : Promise.resolve([]),
      deckIds.length > 0
        ? prisma.studyDeck.findMany({
            where: { id: { in: deckIds }, userId },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      subjectIds.length > 0
        ? prisma.subject.findMany({
            where: { id: { in: subjectIds }, deletedAt: null },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      topicIds.length > 0
        ? prisma.topic.findMany({
            where: { id: { in: topicIds }, deletedAt: null },
            select: { id: true, subjectId: true, name: true },
          })
        : Promise.resolve([]),
    ])

    for (const e of examRows) {
      examMap.set(e.id, { title: e.title, durationMin: e.durationMin })
    }
    for (const d of deckRows) {
      deckMap.set(d.id, { name: d.name })
    }
    for (const s of subjectRows) {
      subjectMap.set(s.id, { name: s.name })
    }
    for (const t of topicRows) {
      topicMap.set(t.id, { id: t.id, subjectId: t.subjectId, name: t.name })
    }
  }

  return rows.map((row) => {
    if (row.kind === "EXAM") {
      const exam = row.examId ? examMap.get(row.examId) : undefined
      return formatPreparationItem(
        row,
        exam
          ? {
              title: exam.title,
              subtitle: `${exam.durationMin} min`,
              href: `/exams/${encodeURIComponent(row.examId!)}`,
            }
          : null
      )
    }

    if (row.kind === "REVIEW") {
      const deck = row.deckId ? deckMap.get(row.deckId) : undefined
      return formatPreparationItem(
        row,
        deck
          ? {
              title: deck.name,
              subtitle: "Saved question review",
              href: `/practice?deck=${encodeURIComponent(row.deckId!)}&view=review`,
            }
          : null
      )
    }

    const subject = row.subjectId ? subjectMap.get(row.subjectId) : undefined
    if (!subject) return formatPreparationItem(row, null)

    const topic = row.topicId ? topicMap.get(row.topicId) : undefined
    if (row.topicId && (!topic || topic.subjectId !== row.subjectId)) {
      return formatPreparationItem(row, null)
    }

    if (row.kind === "STUDY") {
      return formatPreparationItem(row, {
        title: topic?.name ?? subject.name,
        subtitle: topic ? subject.name : "Study materials",
        href: buildStudyHref(
          row.subjectId!,
          topic ? { id: topic.id, name: topic.name } : null
        ),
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
    })
  })
}

export async function addPreparationItem(
  userId: string,
  input: PreparationCreateInput
): Promise<PreparationItem> {
  const resolved = await resolveReference(userId, input)
  const configKey = buildPreparationConfigKey(input)
  const data = {
    userId,
    kind: input.kind,
    configKey,
    subjectId: "subjectId" in input ? input.subjectId : null,
    topicId: "topicId" in input ? (input.topicId ?? null) : null,
    examId: input.kind === "EXAM" ? input.examId : null,
    deckId: input.kind === "REVIEW" ? input.deckId : null,
    questionCount: input.kind === "PRACTICE" ? input.questionCount : null,
    difficulty: input.kind === "PRACTICE" ? (input.difficulty ?? null) : null,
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
      row.updatedAt = new Date()
    }
    return formatPreparationItem(row, resolved)
  }
  const row = await prisma.preparationItem.upsert({
    where: { userId_configKey: { userId, configKey } },
    create: data,
    update: { completed: false },
  })
  return formatPreparationItem(row, resolved)
}

export async function listPreparationItems(
  userId: string,
  options: {
    kind: string
    status: string
    q?: string
    page: number
    pageSize: number
  }
): Promise<PreparationListResponse> {
  const kind = options.kind === "ALL" ? undefined : options.kind
  const completed =
    options.status === "ALL" ? undefined : options.status === "COMPLETED"
  const needle = (options.q ?? "").trim().slice(0, 80).toLowerCase()

  let rows: PreparationRow[]
  let total: number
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
      completed: own.filter((r) => r.completed).length,
    }
    const matched = own
      .filter(
        (r) =>
          (!kind || r.kind === kind) &&
          (completed === undefined || r.completed === completed)
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.id.localeCompare(a.id)
      )
    if (needle) {
      const resolvedAll = await resolveRowsBatch(userId, matched)
      const searched = resolvedAll.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          (item.subtitle ?? "").toLowerCase().includes(needle)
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
    total = matched.length
    pagination = buildPaginationMeta(total, options.page, options.pageSize)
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
  }
  const [matchedTotal, groups, completedTotal] = await Promise.all([
    prisma.preparationItem.count({ where }),
    prisma.preparationItem.groupBy({
      by: ["kind"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.preparationItem.count({ where: { userId, completed: true } }),
  ])
  counts = {
    all: 0,
    study: 0,
    exam: 0,
    practice: 0,
    review: 0,
    completed: completedTotal,
  }
  for (const group of groups) {
    counts.all += group._count._all
    const key = group.kind.toLowerCase()
    if (
      key === "study" ||
      key === "exam" ||
      key === "practice" ||
      key === "review"
    ) {
      counts[key] = group._count._all
    }
  }

  if (needle) {
    const candidateRows = await prisma.preparationItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
    })
    const resolvedAll = await resolveRowsBatch(userId, candidateRows)
    const searched = resolvedAll.filter(
      (item) =>
        item.title.toLowerCase().includes(needle) ||
        (item.subtitle ?? "").toLowerCase().includes(needle)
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

  total = matchedTotal
  pagination = buildPaginationMeta(total, options.page, options.pageSize)
  rows = await prisma.preparationItem.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (pagination.page - 1) * options.pageSize,
    take: options.pageSize,
  })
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

export async function updatePreparationItem(
  userId: string,
  id: string,
  completed: boolean
): Promise<PreparationItem> {
  if (isMemoryTestMode()) {
    const row = memoryRows().find((r) => r.id === id && r.userId === userId)
    if (!row) throw new PreparationNotFoundError()
    row.completed = completed
    row.updatedAt = new Date()
    const [item] = await resolveRowsBatch(userId, [row])
    return item!
  }
  const changed = await prisma.preparationItem.updateMany({
    where: { id, userId },
    data: { completed },
  })
  if (changed.count === 0) throw new PreparationNotFoundError()
  const row = await prisma.preparationItem.findFirst({ where: { id, userId } })
  if (!row) throw new PreparationNotFoundError()
  const [item] = await resolveRowsBatch(userId, [row])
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
