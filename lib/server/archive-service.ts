import "server-only"
import { randomUUID } from "node:crypto"
import type { Prisma } from "@/lib/generated/prisma/client"
import { prisma } from "./prisma"
import { getPlatformState } from "./platform-store"
import { getHubState } from "./hub-store"
import { hubDb } from "./hub-db"
import { getOrSetCache, invalidateCacheByPrefix } from "./cache"
import type {
  ArchiveFacets,
  ArchiveSortOption,
  ArchivedExamItem,
  ContentStatus,
  Exam,
  ExamArchiveAction,
  ExamArchiveEventDto,
  ExamType,
  QuestionOption,
} from "@/types/domain"
import type {
  ArchiveExamActionInput,
  ArchiveListQuery,
  BulkArchiveActionInput,
  RestoreExamActionInput,
} from "@/lib/validators/archive"

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

interface ArchiveCursorPayload {
  sort: ArchiveSortOption
  v: number | string
  v2?: number
  id: string
}

export function encodeArchiveCursor(payload: ArchiveCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

export function decodeArchiveCursor(
  raw?: string | null
): ArchiveCursorPayload | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as Partial<ArchiveCursorPayload>
    if (
      typeof parsed.id === "string" &&
      parsed.id.length > 0 &&
      (typeof parsed.v === "number" || typeof parsed.v === "string") &&
      typeof parsed.sort === "string"
    ) {
      return parsed as ArchiveCursorPayload
    }
    return null
  } catch {
    return null
  }
}

interface MemoryArchiveStore {
  bookmarks: Map<string, Set<string>> // userId -> Set<examId>
  events: ExamArchiveEventDto[]
}

const globalForArchive = globalThis as unknown as {
  __vittimulArchiveMem?: MemoryArchiveStore
}

function getMemoryArchiveStore(): MemoryArchiveStore {
  if (!globalForArchive.__vittimulArchiveMem) {
    globalForArchive.__vittimulArchiveMem = {
      bookmarks: new Map(),
      events: [],
    }
  }
  return globalForArchive.__vittimulArchiveMem
}

export function resetArchiveMemoryStore(): void {
  globalForArchive.__vittimulArchiveMem = {
    bookmarks: new Map(),
    events: [],
  }
}

export interface ArchiveListResult {
  items: ArchivedExamItem[]
  nextCursor: string | null
  hasMore: boolean
  facets: ArchiveFacets
}

export interface ArchiveExamDetailResult {
  exam: ArchivedExamItem
  userAttempts: Array<{
    id: string
    attemptNumber: number
    status: string
    isRanked: boolean
    isArchivePractice: boolean
    finalScoreCenti: number
    totalCorrect: number
    totalWrong: number
    totalSkipped: number
    durationSec: number
    submittedAtMs: number | null
    startedAtMs: number
  }>
  solutionsLocked: boolean
  solutionsLockReason?: string
  questions: Array<{
    position: number
    questionId: string
    statement: string
    explanation: string
    difficulty: number
    options: QuestionOption[]
  }>
  archiveHistory: ExamArchiveEventDto[]
}

export interface AdminArchiveItem {
  id: string
  title: string
  slug: string
  type: ExamType
  status: ContentStatus
  categoryId: string | null
  categoryCode: string
  categoryName: string
  subjectId: string | null
  subjectName: string | null
  difficulty: number
  durationMin: number
  questionCount: number
  totalAttempts: number
  rankedAttempts: number
  avgScoreCenti: number
  topScoreCenti: number
  bookmarkCount: number
  archiveYear: number | null
  archiveSession: string | null
  archivedAtMs: number | null
  archivedById: string | null
  archivedByName: string | null
  archiveReason: string | null
  startsAtMs: number | null
  endsAtMs: number | null
  createdAtMs: number
  activeInProgressCount: number
  isConcludedLive: boolean
}

export interface AdminArchiveListResult {
  items: AdminArchiveItem[]
  summary: {
    totalActive: number
    totalArchived: number
    concludedReadyCount: number
    totalBookmarks: number
  }
}

function getBookmarkSet(userId: string): Set<string> {
  const store = getMemoryArchiveStore()
  let set = store.bookmarks.get(userId)
  if (!set) {
    set = new Set<string>()
    store.bookmarks.set(userId, set)
  }
  return set
}

function countBookmarksForExamMem(examId: string): number {
  const store = getMemoryArchiveStore()
  let total = 0
  for (const set of store.bookmarks.values()) {
    if (set.has(examId)) total += 1
  }
  return total
}

function toCursorValue(item: ArchivedExamItem, sort: ArchiveSortOption): number {
  switch (sort) {
    case "oldest":
    case "newest":
      return item.archivedAtMs
    case "most_attempted":
      return item.totalAttempts
    case "popular":
      return item.bookmarkCount * 10000 + item.totalAttempts
    case "highest_score":
      return item.userState.bestScoreCenti ?? item.avgScoreCenti
  }
}

function compareArchiveItems(
  a: ArchivedExamItem,
  b: ArchivedExamItem,
  sort: ArchiveSortOption
): number {
  if (sort === "oldest") {
    return a.archivedAtMs - b.archivedAtMs || a.id.localeCompare(b.id)
  }
  if (sort === "most_attempted") {
    return b.totalAttempts - a.totalAttempts || b.id.localeCompare(a.id)
  }
  if (sort === "popular") {
    const scoreA = a.bookmarkCount * 10000 + a.totalAttempts
    const scoreB = b.bookmarkCount * 10000 + b.totalAttempts
    return scoreB - scoreA || b.id.localeCompare(a.id)
  }
  if (sort === "highest_score") {
    const scoreA = a.userState.bestScoreCenti ?? a.avgScoreCenti
    const scoreB = b.userState.bestScoreCenti ?? b.avgScoreCenti
    return scoreB - scoreA || b.id.localeCompare(a.id)
  }
  return b.archivedAtMs - a.archivedAtMs || b.id.localeCompare(a.id)
}

function mapMemoryExamToArchivedItem(
  e: Exam,
  userId: string | null
): ArchivedExamItem {
  const state = getPlatformState()
  const hub = getHubState()
  const cat = hub.categories.find(
    (c) => c.id === e.categoryId || c.code === (e.categoryCode ?? e.targetTrack)
  )
  const subj = e.subjectId
    ? state.subjects.find((s) => s.id === e.subjectId)
    : null
  const examAttempts = state.attempts.filter(
    (a) => a.examId === e.id && a.status !== "IN_PROGRESS"
  )
  const userAttempts = userId
    ? state.attempts.filter((a) => a.examId === e.id && a.userId === userId)
    : []
  const submittedUserAttempts = userAttempts.filter(
    (a) => a.status !== "IN_PROGRESS"
  )
  const inProgress = userAttempts.find(
    (a) => a.status === "IN_PROGRESS" && a.expiresAtMs > Date.now()
  )
  const bestScore =
    submittedUserAttempts.length > 0
      ? Math.max(...submittedUserAttempts.map((a) => a.finalScoreCenti))
      : null
  const lastAttempted =
    submittedUserAttempts.length > 0
      ? Math.max(
          ...submittedUserAttempts.map((a) => a.submittedAtMs ?? a.startedAtMs)
        )
      : null
  const totalAttempts = Math.max(e.totalAttempts ?? 0, examAttempts.length)
  const avgScore =
    e.avgScoreCenti ??
    (examAttempts.length > 0
      ? Math.round(
          examAttempts.reduce((acc, a) => acc + a.finalScoreCenti, 0) /
            examAttempts.length
        )
      : 0)
  const topScore =
    e.topScoreCenti ??
    (examAttempts.length > 0
      ? Math.max(...examAttempts.map((a) => a.finalScoreCenti))
      : 0)
  const isBookmarked = userId ? getBookmarkSet(userId).has(e.id) : false
  const bookmarkCount = Math.max(
    e.bookmarkCount ?? 0,
    countBookmarksForExamMem(e.id)
  )

  return {
    id: e.id,
    title: e.title,
    slug: e.slug ?? e.id,
    type: e.type,
    targetTrack: e.targetTrack,
    categoryId: e.categoryId ?? cat?.id ?? null,
    categoryCode: e.categoryCode ?? cat?.code ?? e.targetTrack,
    categoryName: e.categoryName ?? cat?.name ?? e.targetTrack,
    categoryColor: cat?.brandColor ?? "#2563eb",
    subjectId: e.subjectId ?? null,
    subjectName: e.subjectName ?? subj?.name ?? null,
    status: e.status,
    difficulty: e.difficulty ?? 2,
    archiveYear: e.archiveYear ?? null,
    archiveSession: e.archiveSession ?? null,
    archivedAtMs: e.archivedAtMs ?? Date.now(),
    archiveReason: e.archiveReason ?? null,
    durationMin: e.durationMin,
    supportsOmr: e.supportsOmr ?? true,
    marksPerCorrectCenti: e.marksPerCorrectCenti,
    negativeMarkCenti: e.negativeMarkCenti,
    questionCount: e.questionCount ?? e.questionIds.length,
    totalAttempts,
    rankedAttempts: e.rankedAttempts ?? 0,
    avgScoreCenti: avgScore,
    topScoreCenti: topScore,
    bookmarkCount,
    hasSolutions: e.hasSolutions ?? true,
    startsAtMs: e.startsAtMs ?? null,
    endsAtMs: e.endsAtMs ?? null,
    userState: {
      attempted: submittedUserAttempts.length > 0,
      attemptCount: submittedUserAttempts.length,
      bestScoreCenti: bestScore,
      lastAttemptedAtMs: lastAttempted,
      inProgressAttemptId: inProgress?.id ?? null,
      isBookmarked,
    },
  }
}

export const archiveService = {
  /**
   * High-speed cursor-paginated Archive Explorer for learners.
   * Uses composite MySQL indexes and batched user hydration (zero N+1 queries).
   */
  async listArchivedExams(
    userId: string | null,
    filters: Partial<ArchiveListQuery>
  ): Promise<ArchiveListResult> {
    const limit = Math.min(Math.max(filters.limit ?? 12, 1), 36)
    const sort: ArchiveSortOption = filters.sort ?? "newest"
    const attemptStatus = filters.attemptStatus ?? "ALL"
    const bookmarkedOnly = Boolean(filters.bookmarked)
    const decodedCursor = decodeArchiveCursor(filters.cursor)
    const searchTerm = filters.q?.trim() || ""

    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const allArchived = state.exams
        .filter(
          (e) =>
            e.status === "ARCHIVED" &&
            (e.visibility === "PUBLIC" || e.ownerId === userId)
        )
        .map((e) => mapMemoryExamToArchivedItem(e, userId))

      const facets = buildFacetsFromItems(allArchived)

      let scoped = allArchived
      if (filters.category && filters.category.toUpperCase() !== "ALL") {
        const needle = filters.category.trim().toLowerCase()
        scoped = scoped.filter(
          (item) =>
            item.categoryCode.toLowerCase() === needle ||
            item.categoryId === filters.category ||
            item.targetTrack.toLowerCase() === needle
        )
      }
      if (filters.subjectId) {
        scoped = scoped.filter((item) => item.subjectId === filters.subjectId)
      }
      if (filters.topicId) {
        const topicQIds = new Set(
          state.questions
            .filter((q) => q.topicId === filters.topicId)
            .map((q) => q.id)
        )
        scoped = scoped.filter((item) => {
          const raw = state.exams.find((e) => e.id === item.id)
          return raw?.questionIds.some((qid) => topicQIds.has(qid))
        })
      }
      if (filters.year) {
        scoped = scoped.filter((item) => item.archiveYear === filters.year)
      }
      if (filters.session) {
        const sNeedle = filters.session.trim().toLowerCase()
        scoped = scoped.filter((item) =>
          (item.archiveSession ?? "").toLowerCase().includes(sNeedle)
        )
      }
      if (filters.type) {
        scoped = scoped.filter((item) => item.type === filters.type)
      }
      if (filters.difficulty) {
        scoped = scoped.filter((item) => item.difficulty === filters.difficulty)
      }
      if (attemptStatus === "ATTEMPTED") {
        scoped = scoped.filter((item) => item.userState.attempted)
      } else if (attemptStatus === "UNATTEMPTED") {
        scoped = scoped.filter((item) => !item.userState.attempted)
      }
      if (bookmarkedOnly) {
        scoped = scoped.filter((item) => item.userState.isBookmarked)
      }
      if (searchTerm) {
        const q = searchTerm.toLowerCase()
        scoped = scoped.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            (item.archiveSession ?? "").toLowerCase().includes(q) ||
            item.categoryName.toLowerCase().includes(q) ||
            (item.subjectName ?? "").toLowerCase().includes(q)
        )
      }

      scoped.sort((a, b) => compareArchiveItems(a, b, sort))

      if (decodedCursor && decodedCursor.sort === sort) {
        const cursorVal = Number(decodedCursor.v)
        scoped = scoped.filter((item) => {
          const val = toCursorValue(item, sort)
          if (sort === "oldest") {
            return (
              val > cursorVal ||
              (val === cursorVal && item.id > decodedCursor.id)
            )
          }
          return (
            val < cursorVal ||
            (val === cursorVal && item.id < decodedCursor.id)
          )
        })
      }

      const hasMore = scoped.length > limit
      const pageItems = scoped.slice(0, limit)
      const last = pageItems[pageItems.length - 1]
      const nextCursor =
        hasMore && last
          ? encodeArchiveCursor({
              sort,
              v: toCursorValue(last, sort),
              id: last.id,
            })
          : null

      return { items: pageItems, nextCursor, hasMore, facets }
    }

    // Build indexed Prisma WHERE conditions
    const andConditions: Prisma.ExamWhereInput[] = [
      {
        OR: [
          { visibility: "PUBLIC" },
          ...(userId ? [{ createdById: userId }] : []),
        ],
      },
    ]

    if (filters.category && filters.category.toUpperCase() !== "ALL") {
      const catFilter = filters.category.trim()
      const upper = catFilter.toUpperCase()
      const validTracks = new Set(["BCS", "NTRCA", "BANK", "PRIMARY", "GENERAL"])
      andConditions.push({
        OR: [
          { categoryId: catFilter },
          { categoryRef: { code: upper } },
          ...(validTracks.has(upper)
            ? [
                {
                  targetTrack: upper as
                    | "BCS"
                    | "NTRCA"
                    | "BANK"
                    | "PRIMARY"
                    | "GENERAL",
                },
              ]
            : []),
        ],
      })
    }

    if (filters.subjectId) {
      andConditions.push({ subjectId: filters.subjectId })
    }

    if (filters.topicId) {
      andConditions.push({
        draftQuestions: {
          some: { question: { topicId: filters.topicId } },
        },
      })
    }

    if (filters.year) {
      andConditions.push({ archiveYear: filters.year })
    }

    if (filters.session) {
      andConditions.push({
        archiveSession: { contains: filters.session.trim() },
      })
    }

    if (filters.type) {
      andConditions.push({ type: filters.type })
    }

    if (filters.difficulty) {
      andConditions.push({ difficulty: filters.difficulty })
    }

    if (searchTerm) {
      andConditions.push({
        OR: [
          { title: { contains: searchTerm } },
          { archiveSession: { contains: searchTerm } },
          { categoryRef: { name: { contains: searchTerm } } },
          { subjectRef: { name: { contains: searchTerm } } },
        ],
      })
    }

    // User-scoped filters pushed directly into SQL via indexed subqueries
    if (userId && attemptStatus === "ATTEMPTED") {
      andConditions.push({
        attempts: {
          some: {
            userId,
            status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          },
        },
      })
    } else if (userId && attemptStatus === "UNATTEMPTED") {
      andConditions.push({
        attempts: {
          none: {
            userId,
            status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          },
        },
      })
    }

    if (userId && bookmarkedOnly) {
      andConditions.push({
        bookmarks: {
          some: { userId },
        },
      })
    }

    // Cursor predicate pushed directly onto composite indexes (zero OFFSET scan!)
    if (decodedCursor && decodedCursor.sort === sort) {
      if (sort === "newest") {
        const dt = new Date(Number(decodedCursor.v))
        andConditions.push({
          OR: [
            { archivedAt: { lt: dt } },
            { AND: [{ archivedAt: dt }, { id: { lt: decodedCursor.id } }] },
          ],
        })
      } else if (sort === "oldest") {
        const dt = new Date(Number(decodedCursor.v))
        andConditions.push({
          OR: [
            { archivedAt: { gt: dt } },
            { AND: [{ archivedAt: dt }, { id: { gt: decodedCursor.id } }] },
          ],
        })
      } else if (sort === "most_attempted") {
        const val = Number(decodedCursor.v)
        andConditions.push({
          OR: [
            { totalAttempts: { lt: val } },
            { AND: [{ totalAttempts: val }, { id: { lt: decodedCursor.id } }] },
          ],
        })
      } else if (sort === "popular") {
        const val = Number(decodedCursor.v)
        const val2 =
          typeof decodedCursor.v2 === "number" ? decodedCursor.v2 : null
        andConditions.push(
          val2 !== null
            ? {
                OR: [
                  { bookmarkCount: { lt: val } },
                  {
                    AND: [
                      { bookmarkCount: val },
                      { totalAttempts: { lt: val2 } },
                    ],
                  },
                  {
                    AND: [
                      { bookmarkCount: val },
                      { totalAttempts: val2 },
                      { id: { lt: decodedCursor.id } },
                    ],
                  },
                ],
              }
            : {
                OR: [
                  { bookmarkCount: { lt: val } },
                  {
                    AND: [
                      { bookmarkCount: val },
                      { id: { lt: decodedCursor.id } },
                    ],
                  },
                ],
              }
        )
      } else if (sort === "highest_score") {
        const val = Number(decodedCursor.v)
        andConditions.push({
          OR: [
            { avgScoreCenti: { lt: val } },
            { AND: [{ avgScoreCenti: val }, { id: { lt: decodedCursor.id } }] },
          ],
        })
      }
    }

    const orderBy: Prisma.ExamOrderByWithRelationInput[] =
      sort === "oldest"
        ? [{ archivedAt: "asc" }, { id: "asc" }]
        : sort === "most_attempted"
          ? [{ totalAttempts: "desc" }, { id: "desc" }]
          : sort === "popular"
            ? [{ bookmarkCount: "desc" }, { totalAttempts: "desc" }, { id: "desc" }]
            : sort === "highest_score"
              ? [{ avgScoreCenti: "desc" }, { id: "desc" }]
              : [{ archivedAt: "desc" }, { id: "desc" }]

    const basePublicWhere: Prisma.ExamWhereInput = {
      status: "ARCHIVED",
      deletedAt: null,
      OR: [
        { visibility: "PUBLIC" },
        ...(userId ? [{ createdById: userId }] : []),
      ],
    }

    const [rows, cachedFacets, userAttemptedTotal, userBookmarkedTotal] =
      await Promise.all([
        prisma.exam.findMany({
          where: {
            status: "ARCHIVED",
            deletedAt: null,
            AND: andConditions,
          },
          select: {
            id: true,
            title: true,
            slug: true,
            type: true,
            targetTrack: true,
            categoryId: true,
            subjectId: true,
            status: true,
            difficulty: true,
            archiveYear: true,
            archiveSession: true,
            archivedAt: true,
            archiveReason: true,
            durationMin: true,
            supportsOmr: true,
            marksPerCorrectCenti: true,
            negativeMarkCenti: true,
            questionCount: true,
            totalAttempts: true,
            rankedAttempts: true,
            avgScoreCenti: true,
            topScoreCenti: true,
            bookmarkCount: true,
            hasSolutions: true,
            startsAt: true,
            endsAt: true,
            updatedAt: true,
            categoryRef: {
              select: { id: true, code: true, name: true, brandColor: true },
            },
            subjectRef: { select: { id: true, name: true } },
          },
          orderBy,
          take: limit + 1,
        }),
        // Cached SQL-grouped facet counts (avoids scanning 500 uncached rows per request)
        getOrSetCache("archive:facets:public", 60, async () => {
          const publicOnlyWhere: Prisma.ExamWhereInput = {
            status: "ARCHIVED",
            deletedAt: null,
            visibility: "PUBLIC",
          }
          const [
            totalArchived,
            catGroups,
            subjGroups,
            yearGroups,
            sessionGroups,
          ] = await Promise.all([
            prisma.exam.count({ where: publicOnlyWhere }),
            prisma.exam.groupBy({
              by: ["categoryId", "targetTrack"],
              where: publicOnlyWhere,
              _count: { _all: true },
            }),
            prisma.exam.groupBy({
              by: ["subjectId"],
              where: { ...publicOnlyWhere, subjectId: { not: null } },
              _count: { _all: true },
            }),
            prisma.exam.groupBy({
              by: ["archiveYear"],
              where: { ...publicOnlyWhere, archiveYear: { not: null } },
              _count: { _all: true },
            }),
            prisma.exam.groupBy({
              by: ["archiveSession"],
              where: { ...publicOnlyWhere, archiveSession: { not: null } },
              _count: { _all: true },
            }),
          ])

          const catIds = Array.from(
            new Set(
              catGroups
                .map((g) => g.categoryId)
                .filter((id): id is string => Boolean(id))
            )
          )
          const subjIds = Array.from(
            new Set(
              subjGroups
                .map((g) => g.subjectId)
                .filter((id): id is string => Boolean(id))
            )
          )
          const [cats, subjs] = await Promise.all([
            catIds.length > 0
              ? prisma.examCategory.findMany({
                  where: { id: { in: catIds } },
                  select: { id: true, code: true, name: true },
                })
              : Promise.resolve([]),
            subjIds.length > 0
              ? prisma.subject.findMany({
                  where: { id: { in: subjIds }, deletedAt: null },
                  select: { id: true, name: true },
                })
              : Promise.resolve([]),
          ])
          const catById = new Map(cats.map((c) => [c.id, c]))
          const subjById = new Map(subjs.map((s) => [s.id, s]))

          const catMap = new Map<
            string,
            { code: string; name: string; count: number }
          >()
          for (const g of catGroups) {
            const cat = g.categoryId ? catById.get(g.categoryId) : undefined
            const code = cat?.code ?? g.targetTrack
            const name = cat?.name ?? g.targetTrack
            const prev = catMap.get(code)
            catMap.set(code, {
              code,
              name,
              count: (prev?.count ?? 0) + g._count._all,
            })
          }

          const subjects = subjGroups
            .map((g) => {
              const s = g.subjectId ? subjById.get(g.subjectId) : undefined
              if (!s) return null
              return { id: s.id, name: s.name, count: g._count._all }
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .sort((a, b) => b.count - a.count)

          const years = yearGroups
            .filter((g): g is typeof g & { archiveYear: number } =>
              typeof g.archiveYear === "number"
            )
            .map((g) => ({ year: g.archiveYear, count: g._count._all }))
            .sort((a, b) => b.year - a.year)

          const sessions = sessionGroups
            .filter((g): g is typeof g & { archiveSession: string } =>
              Boolean(g.archiveSession)
            )
            .map((g) => ({ session: g.archiveSession, count: g._count._all }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 20)

          return {
            categories: Array.from(catMap.values()).sort(
              (a, b) => b.count - a.count
            ),
            subjects,
            years,
            sessions,
            totalArchived,
          }
        }),
        userId
          ? prisma.exam.count({
              where: {
                ...basePublicWhere,
                attempts: {
                  some: {
                    userId,
                    status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
                  },
                },
              },
            })
          : Promise.resolve(0),
        userId
          ? prisma.examBookmark.count({
              where: {
                userId,
                exam: { status: "ARCHIVED", deletedAt: null },
              },
            })
          : Promise.resolve(0),
      ])

    const hasMore = rows.length > limit
    const pageRows = rows.slice(0, limit)
    const examIds = pageRows.map((r) => r.id)

    // Batched zero-N+1 hydration of caller's attempt progress & bookmarks for ONLY this page
    const [userAttempts, userBookmarks] =
      userId && examIds.length > 0
        ? await Promise.all([
            prisma.examAttempt.findMany({
              where: { userId, examId: { in: examIds } },
              select: {
                id: true,
                examId: true,
                status: true,
                finalScoreCenti: true,
                submittedAt: true,
                startedAt: true,
                expiresAt: true,
              },
              orderBy: { startedAt: "desc" },
            }),
            prisma.examBookmark.findMany({
              where: { userId, examId: { in: examIds } },
              select: { examId: true },
            }),
          ])
        : [[], []]

    const bookmarkedSet = new Set(userBookmarks.map((b) => b.examId))
    const attemptStatsByExam = new Map<
      string,
      {
        attemptCount: number
        bestScoreCenti: number | null
        lastAttemptedAtMs: number | null
        inProgressAttemptId: string | null
      }
    >()
    const nowMs = Date.now()
    for (const att of userAttempts) {
      const curr = attemptStatsByExam.get(att.examId) ?? {
        attemptCount: 0,
        bestScoreCenti: null,
        lastAttemptedAtMs: null,
        inProgressAttemptId: null,
      }
      if (att.status === "IN_PROGRESS") {
        if (att.expiresAt.getTime() > nowMs && !curr.inProgressAttemptId) {
          curr.inProgressAttemptId = att.id
        }
      } else {
        curr.attemptCount += 1
        if (
          curr.bestScoreCenti === null ||
          att.finalScoreCenti > curr.bestScoreCenti
        ) {
          curr.bestScoreCenti = att.finalScoreCenti
        }
        const ts = (att.submittedAt ?? att.startedAt).getTime()
        if (curr.lastAttemptedAtMs === null || ts > curr.lastAttemptedAtMs) {
          curr.lastAttemptedAtMs = ts
        }
      }
      attemptStatsByExam.set(att.examId, curr)
    }

    const items: ArchivedExamItem[] = pageRows.map((row) => {
      const userStat = attemptStatsByExam.get(row.id)
      const archivedAtMs = (row.archivedAt ?? row.updatedAt).getTime()
      return {
        id: row.id,
        title: row.title,
        slug: row.slug,
        type: row.type,
        targetTrack: row.targetTrack,
        categoryId: row.categoryId,
        categoryCode: row.categoryRef?.code ?? row.targetTrack,
        categoryName: row.categoryRef?.name ?? row.targetTrack,
        categoryColor: row.categoryRef?.brandColor ?? "#2563eb",
        subjectId: row.subjectId,
        subjectName: row.subjectRef?.name ?? null,
        status: row.status,
        difficulty: row.difficulty,
        archiveYear: row.archiveYear,
        archiveSession: row.archiveSession,
        archivedAtMs,
        archiveReason: row.archiveReason,
        durationMin: row.durationMin,
        supportsOmr: row.supportsOmr,
        marksPerCorrectCenti: row.marksPerCorrectCenti,
        negativeMarkCenti: row.negativeMarkCenti,
        questionCount: row.questionCount,
        totalAttempts: row.totalAttempts,
        rankedAttempts: row.rankedAttempts,
        avgScoreCenti: row.avgScoreCenti,
        topScoreCenti: row.topScoreCenti,
        bookmarkCount: row.bookmarkCount,
        hasSolutions: row.hasSolutions,
        startsAtMs: row.startsAt ? row.startsAt.getTime() : null,
        endsAtMs: row.endsAt ? row.endsAt.getTime() : null,
        userState: {
          attempted: (userStat?.attemptCount ?? 0) > 0,
          attemptCount: userStat?.attemptCount ?? 0,
          bestScoreCenti: userStat?.bestScoreCenti ?? null,
          lastAttemptedAtMs: userStat?.lastAttemptedAtMs ?? null,
          inProgressAttemptId: userStat?.inProgressAttemptId ?? null,
          isBookmarked: bookmarkedSet.has(row.id),
        },
      }
    })

    const last = items[items.length - 1]
    let nextCursor: string | null = null
    if (hasMore && last) {
      const cursorVal =
        sort === "oldest" || sort === "newest"
          ? last.archivedAtMs
          : sort === "most_attempted"
            ? last.totalAttempts
            : sort === "popular"
              ? last.bookmarkCount
              : last.avgScoreCenti
      nextCursor = encodeArchiveCursor({
        sort,
        v: cursorVal,
        ...(sort === "popular" ? { v2: last.totalAttempts } : {}),
        id: last.id,
      })
    }

    const facets: ArchiveFacets = {
      ...cachedFacets,
      attemptedByUser: userAttemptedTotal,
      bookmarkedByUser: userBookmarkedTotal,
    }

    return { items, nextCursor, hasMore, facets }
  },

  /**
   * Returns full archived exam details, personal attempt history, and immutable
   * QuestionRevision solutions (guarded against active live-exam cheating).
   */
  async getArchivedExamDetail(
    userId: string | null,
    examId: string
  ): Promise<ArchiveExamDetailResult | null> {
    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const raw = state.exams.find(
        (e) =>
          e.id === examId &&
          e.status === "ARCHIVED" &&
          (e.visibility === "PUBLIC" || e.ownerId === userId)
      )
      if (!raw) return null

      const exam = mapMemoryExamToArchivedItem(raw, userId)
      const hasLiveInProgress = userId
        ? state.attempts.some(
            (a) =>
              a.userId === userId &&
              a.status === "IN_PROGRESS" &&
              a.examType === "LIVE_MODEL_TEST" &&
              !a.isArchivePractice &&
              a.expiresAtMs > Date.now()
          )
        : false

      const solutionsLockedMem = !userId || hasLiveInProgress
      const qMap = new Map(state.questions.map((q) => [q.id, q]))
      const questions = solutionsLockedMem
        ? []
        : raw.questionIds
            .map((qid, idx) => {
              const q = qMap.get(qid)
              if (!q) return null
              return {
                position: idx + 1,
                questionId: q.id,
                statement: q.statement,
                explanation: q.explanation,
                difficulty: q.difficulty,
                options: q.options,
              }
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)

      const userAttempts = userId
        ? state.attempts
            .filter((a) => a.examId === examId && a.userId === userId)
            .map((a, idx) => ({
              id: a.id,
              attemptNumber: idx + 1,
              status: a.status,
              isRanked: a.isRanked ?? false,
              isArchivePractice: a.isArchivePractice ?? true,
              finalScoreCenti: a.finalScoreCenti,
              totalCorrect: a.totalCorrect,
              totalWrong: a.totalWrong,
              totalSkipped: a.totalSkipped,
              durationSec: a.durationSec,
              submittedAtMs: a.submittedAtMs,
              startedAtMs: a.startedAtMs,
            }))
        : []

      const archiveHistory = getMemoryArchiveStore().events.filter(
        (ev) => ev.examId === examId
      )

      return {
        exam,
        userAttempts,
        solutionsLocked: solutionsLockedMem,
        ...(solutionsLockedMem
          ? {
              solutionsLockReason: !userId
                ? "Sign in to view full archived exam solutions."
                : "Solutions are locked while you have an active Live Model Test in progress.",
            }
          : {}),
        questions,
        archiveHistory,
      }
    }

    const dbExam = await prisma.exam.findFirst({
      where: {
        id: examId,
        status: "ARCHIVED",
        deletedAt: null,
        OR: [
          { visibility: "PUBLIC" },
          ...(userId ? [{ createdById: userId }] : []),
        ],
      },
      include: {
        categoryRef: {
          select: { id: true, code: true, name: true, brandColor: true },
        },
        subjectRef: { select: { id: true, name: true } },
        revisions: {
          orderBy: { version: "desc" },
          take: 1,
          include: {
            questions: {
              orderBy: { position: "asc" },
              include: { questionRevision: true },
            },
          },
        },
        draftQuestions: {
          where: { question: { deletedAt: null } },
          orderBy: { order: "asc" },
          include: {
            question: { include: { options: { orderBy: { order: "asc" } } } },
          },
        },
        archiveEvents: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: { actor: { select: { name: true, email: true } } },
        },
      },
    })

    if (!dbExam) return null

    const [userAttempts, bookmark, activeLiveAttempt] = userId
      ? await Promise.all([
          prisma.examAttempt.findMany({
            where: { userId, examId: dbExam.id },
            orderBy: { startedAt: "desc" },
            take: 20,
          }),
          prisma.examBookmark.findUnique({
            where: { userId_examId: { userId, examId: dbExam.id } },
            select: { examId: true },
          }),
          prisma.examAttempt.findFirst({
            where: {
              userId,
              status: "IN_PROGRESS",
              isArchivePractice: false,
              expiresAt: { gt: new Date() },
              exam: {
                type: { in: ["LIVE_MODEL_TEST", "FRIEND_CHALLENGE"] },
                status: { in: ["PUBLISHED", "LIVE"] },
              },
            },
            select: { id: true },
          }),
        ])
      : [[], null, null]

    const solutionsLocked = !userId || Boolean(activeLiveAttempt)

    const latestRev = dbExam.revisions[0]
    const questions = solutionsLocked
      ? []
      : latestRev && latestRev.questions.length > 0
        ? latestRev.questions.map((erq) => {
            const qr = erq.questionRevision
            const meta = (qr.metadata ?? {}) as { difficulty?: number }
            const opts = Array.isArray(qr.options)
              ? (qr.options as unknown as QuestionOption[])
              : []
            return {
              position: erq.position,
              questionId: qr.questionId,
              statement: qr.statement,
              explanation: qr.explanation ?? "",
              difficulty: meta.difficulty ?? 2,
              options: opts,
            }
          })
        : dbExam.draftQuestions.map((dq, idx) => ({
            position: idx + 1,
            questionId: dq.question.id,
            statement: dq.question.statement,
            explanation: dq.question.explanation ?? "",
            difficulty: dq.question.difficulty,
            options: dq.question.options.map((o) => ({
              optionKey: o.optionKey as QuestionOption["optionKey"],
              label: o.label,
              explanation: o.explanation ?? undefined,
              isCorrect: o.isCorrect,
              order: o.order,
            })),
          }))

    const submitted = userAttempts.filter((a) => a.status !== "IN_PROGRESS")
    const inProg = userAttempts.find(
      (a) => a.status === "IN_PROGRESS" && a.expiresAt.getTime() > Date.now()
    )

    const exam: ArchivedExamItem = {
      id: dbExam.id,
      title: dbExam.title,
      slug: dbExam.slug,
      type: dbExam.type,
      targetTrack: dbExam.targetTrack,
      categoryId: dbExam.categoryId,
      categoryCode: dbExam.categoryRef?.code ?? dbExam.targetTrack,
      categoryName: dbExam.categoryRef?.name ?? dbExam.targetTrack,
      categoryColor: dbExam.categoryRef?.brandColor ?? "#2563eb",
      subjectId: dbExam.subjectId,
      subjectName: dbExam.subjectRef?.name ?? null,
      status: dbExam.status,
      difficulty: dbExam.difficulty,
      archiveYear: dbExam.archiveYear,
      archiveSession: dbExam.archiveSession,
      archivedAtMs: (dbExam.archivedAt ?? dbExam.updatedAt).getTime(),
      archiveReason: dbExam.archiveReason,
      durationMin: dbExam.durationMin,
      marksPerCorrectCenti: dbExam.marksPerCorrectCenti,
      negativeMarkCenti: dbExam.negativeMarkCenti,
      questionCount: dbExam.questionCount || questions.length,
      totalAttempts: dbExam.totalAttempts,
      rankedAttempts: dbExam.rankedAttempts,
      avgScoreCenti: dbExam.avgScoreCenti,
      topScoreCenti: dbExam.topScoreCenti,
      bookmarkCount: dbExam.bookmarkCount,
      hasSolutions: dbExam.hasSolutions,
      startsAtMs: dbExam.startsAt ? dbExam.startsAt.getTime() : null,
      endsAtMs: dbExam.endsAt ? dbExam.endsAt.getTime() : null,
      userState: {
        attempted: submitted.length > 0,
        attemptCount: submitted.length,
        bestScoreCenti:
          submitted.length > 0
            ? Math.max(...submitted.map((a) => a.finalScoreCenti))
            : null,
        lastAttemptedAtMs:
          submitted.length > 0
            ? Math.max(
                ...submitted.map((a) =>
                  (a.submittedAt ?? a.startedAt).getTime()
                )
              )
            : null,
        inProgressAttemptId: inProg?.id ?? null,
        isBookmarked: Boolean(bookmark),
      },
    }

    return {
      exam,
      userAttempts: userAttempts.map((a) => ({
        id: a.id,
        attemptNumber: a.attemptNumber,
        status: a.status,
        isRanked: a.isRanked,
        isArchivePractice: a.isArchivePractice,
        finalScoreCenti: a.finalScoreCenti,
        totalCorrect: a.totalCorrect,
        totalWrong: a.totalWrong,
        totalSkipped: a.totalSkipped,
        durationSec: a.durationSec,
        submittedAtMs: a.submittedAt ? a.submittedAt.getTime() : null,
        startedAtMs: a.startedAt.getTime(),
      })),
      solutionsLocked,
      ...(solutionsLocked
        ? {
            solutionsLockReason: !userId
              ? "Sign in to view full archived exam solutions."
              : "Solutions are locked while you have an active Live Model Test or Friend Challenge in progress.",
          }
        : {}),
      questions,
      archiveHistory: dbExam.archiveEvents.map((ev) => ({
        id: ev.id,
        examId: ev.examId,
        action: ev.action,
        fromStatus: ev.fromStatus,
        toStatus: ev.toStatus,
        reason: ev.reason,
        actorId: ev.actorId,
        actorName:
          ev.actor?.name?.trim() || (ev.actorId ? "Administrator" : null),
        snapshotStats: (ev.snapshotStats as Record<string, unknown> | null) ?? null,
        createdAtMs: ev.createdAt.getTime(),
      })),
    }
  },

  /**
   * Starts or resumes an isolated Archive Practice attempt (`isRanked: false`, `isArchivePractice: true`).
   */
  async startArchivePractice(userId: string, examId: string) {
    return hubDb.attempts.startForExam(userId, examId, null, {
      allowArchivePractice: true,
      requireArchivedOnly: true,
    })
  },

  /**
   * Atomically toggles an exam bookmark and keeps `Exam.bookmarkCount` in sync.
   */
  async toggleBookmark(
    userId: string,
    examId: string
  ): Promise<
    | { ok: true; isBookmarked: boolean; bookmarkCount: number }
    | { ok: false; status: number; code: string; message: string }
  > {
    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const exam = state.exams.find((e) => e.id === examId)
      if (!exam) {
        return {
          ok: false,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Archived exam not found.",
        }
      }
      const set = getBookmarkSet(userId)
      let isBookmarked: boolean
      if (set.has(examId)) {
        set.delete(examId)
        isBookmarked = false
      } else {
        set.add(examId)
        isBookmarked = true
      }
      const bookmarkCount = countBookmarksForExamMem(examId)
      exam.bookmarkCount = bookmarkCount
      return { ok: true, isBookmarked, bookmarkCount }
    }

    const exists = await prisma.exam.findFirst({
      where: {
        id: examId,
        status: "ARCHIVED",
        deletedAt: null,
        OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
      },
      select: { id: true, bookmarkCount: true },
    })
    if (!exists) {
      return {
        ok: false,
        status: 404,
        code: "EXAM_NOT_FOUND",
        message: "Exam not found.",
      }
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const existing = await tx.examBookmark.findUnique({
          where: { userId_examId: { userId, examId } },
        })

        let isBookmarked: boolean
        if (existing) {
          const deleted = await tx.examBookmark.deleteMany({
            where: { userId, examId },
          })
          isBookmarked = false
          if (deleted.count > 0) {
            await tx.$executeRaw`
              UPDATE exams
              SET bookmarkCount = GREATEST(0, bookmarkCount - 1)
              WHERE id = ${examId}
            `
          }
        } else {
          await tx.examBookmark.create({
            data: { userId, examId },
          })
          isBookmarked = true
          await tx.exam.update({
            where: { id: examId },
            data: { bookmarkCount: { increment: 1 } },
          })
        }

        const updatedExam = await tx.exam.findUnique({
          where: { id: examId },
          select: { bookmarkCount: true },
        })

        return {
          ok: true as const,
          isBookmarked,
          bookmarkCount: updatedExam?.bookmarkCount ?? 0,
        }
      })
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "P2002"
      ) {
        const updatedExam = await prisma.exam.findUnique({
          where: { id: examId },
          select: { bookmarkCount: true },
        })
        return {
          ok: true as const,
          isBookmarked: true,
          bookmarkCount: updatedExam?.bookmarkCount ?? 0,
        }
      }
      throw err
    }
  },

  /**
   * Archives a single exam cleanly, computing snapshot summary stats,
   * preserving active IN_PROGRESS attempts for graceful completion, and recording an ExamArchiveEvent.
   */
  async archiveExam(
    actorId: string | null,
    examId: string,
    input: ArchiveExamActionInput & { action?: ExamArchiveAction } = {}
  ): Promise<
    | {
        ok: true
        examId: string
        previousStatus: ContentStatus
        archivedAtMs: number
        activeAttemptsInGrace: number
        snapshotStats: Record<string, number>
      }
    | { ok: false; status: number; code: string; message: string }
  > {
    const action: ExamArchiveAction = input.action ?? "ARCHIVED"
    const now = new Date()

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
      if (exam.status === "ARCHIVED") {
        return {
          ok: false,
          status: 409,
          code: "ALREADY_ARCHIVED",
          message: "Exam is already archived.",
        }
      }
      const previousStatus = exam.status
      const submitted = state.attempts.filter(
        (a) => a.examId === examId && a.status !== "IN_PROGRESS"
      )
      const activeAttemptsInGrace = state.attempts.filter(
        (a) =>
          a.examId === examId &&
          a.status === "IN_PROGRESS" &&
          a.expiresAtMs > now.getTime()
      ).length
      const avgScoreCenti =
        submitted.length > 0
          ? Math.round(
              submitted.reduce((s, a) => s + a.finalScoreCenti, 0) /
                submitted.length
            )
          : 0
      const topScoreCenti =
        submitted.length > 0
          ? Math.max(...submitted.map((a) => a.finalScoreCenti))
          : 0

      exam.status = "ARCHIVED"
      exam.archivedAtMs = now.getTime()
      exam.archivedById = actorId
      exam.archiveReason = input.reason ?? null
      if (input.archiveYear !== undefined) exam.archiveYear = input.archiveYear
      if (input.archiveSession !== undefined)
        exam.archiveSession = input.archiveSession
      if (input.subjectId !== undefined) exam.subjectId = input.subjectId
      if (input.difficulty !== undefined) exam.difficulty = input.difficulty
      exam.questionCount = exam.questionIds.length
      exam.totalAttempts = submitted.length
      exam.avgScoreCenti = avgScoreCenti
      exam.topScoreCenti = topScoreCenti

      const snapshotStats = {
        questionCount: exam.questionIds.length,
        totalAttempts: submitted.length,
        avgScoreCenti,
        topScoreCenti,
        latestVersion: exam.latestVersion,
      }

      getMemoryArchiveStore().events.unshift({
        id: `aev_${randomUUID().slice(0, 12)}`,
        examId,
        action,
        fromStatus: previousStatus,
        toStatus: "ARCHIVED",
        reason: input.reason ?? null,
        actorId,
        actorName: actorId ? "Administrator" : "System Scheduler",
        snapshotStats,
        createdAtMs: now.getTime(),
      })

      return {
        ok: true,
        examId,
        previousStatus,
        archivedAtMs: now.getTime(),
        activeAttemptsInGrace,
        snapshotStats,
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.exam.findFirst({
        where: { id: examId, deletedAt: null },
        include: {
          _count: { select: { draftQuestions: true, bookmarks: true } },
        },
      })
      if (!existing) {
        return {
          ok: false as const,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Exam not found.",
        }
      }
      if (existing.status === "ARCHIVED") {
        return {
          ok: false as const,
          status: 409,
          code: "ALREADY_ARCHIVED",
          message: "Exam is already archived.",
        }
      }

      const [attemptAgg, rankedCount, activeInGrace] = await Promise.all([
        tx.examAttempt.aggregate({
          where: {
            examId,
            status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          },
          _count: { _all: true },
          _avg: { finalScoreCenti: true },
          _max: { finalScoreCenti: true },
        }),
        tx.examAttempt.count({
          where: {
            examId,
            isRanked: true,
            status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          },
        }),
        tx.examAttempt.count({
          where: {
            examId,
            status: "IN_PROGRESS",
            expiresAt: { gt: now },
          },
        }),
      ])

      const totalAttempts = attemptAgg._count._all
      const avgScoreCenti = Math.round(attemptAgg._avg.finalScoreCenti ?? 0)
      const topScoreCenti = attemptAgg._max.finalScoreCenti ?? 0
      const questionCount = existing._count.draftQuestions
      const inferredYear =
        input.archiveYear !== undefined
          ? input.archiveYear
          : (existing.archiveYear ??
            (existing.endsAt ?? existing.startsAt ?? now).getUTCFullYear())

      await tx.exam.update({
        where: { id: examId },
        data: {
          status: "ARCHIVED",
          archivedAt: now,
          archivedById: actorId,
          archiveReason: input.reason ?? existing.archiveReason ?? null,
          archiveYear: inferredYear,
          ...(input.archiveSession !== undefined
            ? { archiveSession: input.archiveSession }
            : {}),
          ...(input.subjectId !== undefined
            ? { subjectId: input.subjectId }
            : {}),
          ...(input.difficulty !== undefined
            ? { difficulty: input.difficulty }
            : {}),
          questionCount,
          totalAttempts,
          rankedAttempts: rankedCount,
          avgScoreCenti,
          topScoreCenti,
          bookmarkCount: existing._count.bookmarks,
        },
      })

      const snapshotStats = {
        questionCount,
        totalAttempts,
        rankedAttempts: rankedCount,
        avgScoreCenti,
        topScoreCenti,
        latestVersion: existing.latestVersion,
      }

      await tx.examArchiveEvent.create({
        data: {
          examId,
          action,
          fromStatus: existing.status,
          toStatus: "ARCHIVED",
          reason: input.reason ?? null,
          actorId,
          snapshotStats,
        },
      })

      return {
        ok: true as const,
        examId,
        previousStatus: existing.status as ContentStatus,
        archivedAtMs: now.getTime(),
        activeAttemptsInGrace: activeInGrace,
        snapshotStats,
      }
    })

    if (result.ok) {
      void invalidateCacheByPrefix("exams:")
      void invalidateCacheByPrefix("archive:")
    }
    return result
  },

  /**
   * Restores an ARCHIVED exam back to PUBLISHED or DRAFT, gracefully resolving
   * any unique slug conflict with newer active exams.
   */
  async restoreExam(
    actorId: string,
    examId: string,
    input: RestoreExamActionInput = { targetStatus: "PUBLISHED" }
  ): Promise<
    | {
        ok: true
        examId: string
        status: ContentStatus
        slug: string
        slugAdjusted: boolean
      }
    | { ok: false; status: number; code: string; message: string }
  > {
    const targetStatus = input.targetStatus ?? "PUBLISHED"
    const now = new Date()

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
      if (exam.status !== "ARCHIVED") {
        return {
          ok: false,
          status: 409,
          code: "NOT_ARCHIVED",
          message: "Only archived exams can be restored.",
        }
      }
      const slugConflict = state.exams.some(
        (other) => other.id !== exam.id && other.slug === exam.slug
      )
      const nextSlug = slugConflict
        ? `${exam.slug ?? exam.id}-restored-${randomUUID().slice(0, 4)}`
        : (exam.slug ?? exam.id)

      exam.status = targetStatus
      exam.slug = nextSlug
      exam.archivedAtMs = null

      getMemoryArchiveStore().events.unshift({
        id: `aev_${randomUUID().slice(0, 12)}`,
        examId,
        action: "RESTORED",
        fromStatus: "ARCHIVED",
        toStatus: targetStatus,
        reason: input.reason ?? null,
        actorId,
        actorName: "Administrator",
        snapshotStats: { slugAdjusted: slugConflict ? 1 : 0 },
        createdAtMs: now.getTime(),
      })

      return {
        ok: true,
        examId,
        status: targetStatus,
        slug: nextSlug,
        slugAdjusted: slugConflict,
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.exam.findFirst({
        where: { id: examId, deletedAt: null },
      })
      if (!existing) {
        return {
          ok: false as const,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Exam not found.",
        }
      }
      if (existing.status !== "ARCHIVED") {
        return {
          ok: false as const,
          status: 409,
          code: "NOT_ARCHIVED",
          message: "Only archived exams can be restored.",
        }
      }

      // Gracefully check & resolve unique (slug, activeMarker) conflicts
      const conflicting = await tx.exam.findFirst({
        where: {
          slug: existing.slug,
          activeMarker: true,
          id: { not: existing.id },
        },
        select: { id: true },
      })

      const slugAdjusted = Boolean(conflicting)
      const nextSlug = slugAdjusted
        ? `${existing.slug.slice(0, 170)}-restored-${randomUUID().slice(0, 6)}`
        : existing.slug

      await tx.exam.update({
        where: { id: examId },
        data: {
          status: targetStatus,
          slug: nextSlug,
          activeMarker: true,
          archivedAt: null,
        },
      })

      await tx.examArchiveEvent.create({
        data: {
          examId,
          action: "RESTORED",
          fromStatus: "ARCHIVED",
          toStatus: targetStatus,
          reason: input.reason ?? null,
          actorId,
          snapshotStats: {
            slugAdjusted,
            previousSlug: existing.slug,
            restoredSlug: nextSlug,
          },
        },
      })

      return {
        ok: true as const,
        examId,
        status: targetStatus as ContentStatus,
        slug: nextSlug,
        slugAdjusted,
      }
    })

    if (result.ok) {
      void invalidateCacheByPrefix("exams:")
      void invalidateCacheByPrefix("archive:")
    }
    return result
  },

  /**
   * Bulk archives or restores up to 50 exams cleanly with per-item outcome reporting.
   */
  async bulkAction(actorId: string, input: BulkArchiveActionInput) {
    const uniqueIds = Array.from(new Set(input.examIds))
    const results: Array<{
      examId: string
      status: "succeeded" | "skipped" | "failed"
      code?: string
      message?: string
      slugAdjusted?: boolean
    }> = []

    for (const examId of uniqueIds) {
      if (input.action === "ARCHIVE") {
        const res = await this.archiveExam(actorId, examId, {
          reason: input.reason ?? "Bulk archived by administrator",
          archiveYear: input.archiveYear,
          archiveSession: input.archiveSession,
        })
        if (res.ok) {
          results.push({ examId, status: "succeeded" })
        } else if (res.code === "ALREADY_ARCHIVED") {
          results.push({
            examId,
            status: "skipped",
            code: res.code,
            message: res.message,
          })
        } else {
          results.push({
            examId,
            status: "failed",
            code: res.code,
            message: res.message,
          })
        }
      } else {
        const res = await this.restoreExam(actorId, examId, {
          targetStatus: input.targetStatus ?? "PUBLISHED",
          reason: input.reason ?? "Bulk restored by administrator",
        })
        if (res.ok) {
          results.push({
            examId,
            status: "succeeded",
            slugAdjusted: res.slugAdjusted,
          })
        } else if (res.code === "NOT_ARCHIVED") {
          results.push({
            examId,
            status: "skipped",
            code: res.code,
            message: res.message,
          })
        } else {
          results.push({
            examId,
            status: "failed",
            code: res.code,
            message: res.message,
          })
        }
      }
    }

    return {
      processed: results.length,
      succeeded: results.filter((r) => r.status === "succeeded").length,
      skipped: results.filter((r) => r.status === "skipped").length,
      failed: results.filter((r) => r.status === "failed").length,
      results,
    }
  },

  /**
   * Safely transitions all concluded LIVE_MODEL_TEST exams (`endsAt < now`) to ARCHIVED
   * while allowing any active IN_PROGRESS attempts to complete gracefully.
   */
  async autoArchiveConcludedLiveExams(actorId: string | null = null): Promise<{
    archivedCount: number
    archivedExamIds: string[]
    activeAttemptsInGrace: number
  }> {
    const now = new Date()
    let candidates: Array<{ id: string }> = []

    if (isMemoryTestMode()) {
      candidates = getPlatformState()
        .exams.filter(
          (e) =>
            e.type === "LIVE_MODEL_TEST" &&
            (e.status === "PUBLISHED" || e.status === "LIVE") &&
            typeof e.endsAtMs === "number" &&
            e.endsAtMs < now.getTime()
        )
        .map((e) => ({ id: e.id }))
    } else {
      candidates = await prisma.exam.findMany({
        where: {
          type: "LIVE_MODEL_TEST",
          status: { in: ["PUBLISHED", "LIVE"] },
          deletedAt: null,
          endsAt: { lt: now },
        },
        select: { id: true },
        take: 100,
      })
    }

    const archivedExamIds: string[] = []
    let activeAttemptsInGrace = 0

    for (const c of candidates) {
      const res = await this.archiveExam(actorId, c.id, {
        action: "AUTO_ARCHIVED",
        reason: "Live model test window concluded — automatically archived for practice",
      })
      if (res.ok) {
        archivedExamIds.push(c.id)
        activeAttemptsInGrace += res.activeAttemptsInGrace
      }
    }

    return {
      archivedCount: archivedExamIds.length,
      archivedExamIds,
      activeAttemptsInGrace,
    }
  },

  /**
   * Admin lifecycle dashboard list covering both active and archived exams.
   */
  async listAdminArchive(filters?: {
    status?: string
    q?: string
  }): Promise<AdminArchiveListResult> {
    const now = Date.now()
    const statusFilter = filters?.status?.trim().toUpperCase()
    const searchTerm = filters?.q?.trim().toLowerCase() || ""

    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const hub = getHubState()
      const all = state.exams.map((e): AdminArchiveItem => {
        const cat = hub.categories.find(
          (c) => c.id === e.categoryId || c.code === (e.categoryCode ?? e.targetTrack)
        )
        const subj = e.subjectId
          ? state.subjects.find((s) => s.id === e.subjectId)
          : null
        const activeInProgressCount = state.attempts.filter(
          (a) =>
            a.examId === e.id &&
            a.status === "IN_PROGRESS" &&
            a.expiresAtMs > now
        ).length
        const isConcludedLive =
          e.type === "LIVE_MODEL_TEST" &&
          (e.status === "PUBLISHED" || e.status === "LIVE") &&
          typeof e.endsAtMs === "number" &&
          e.endsAtMs < now
        return {
          id: e.id,
          title: e.title,
          slug: e.slug ?? e.id,
          type: e.type,
          status: e.status,
          categoryId: e.categoryId ?? cat?.id ?? null,
          categoryCode: e.categoryCode ?? cat?.code ?? e.targetTrack,
          categoryName: e.categoryName ?? cat?.name ?? e.targetTrack,
          subjectId: e.subjectId ?? null,
          subjectName: subj?.name ?? null,
          difficulty: e.difficulty ?? 2,
          durationMin: e.durationMin,
          questionCount: e.questionCount ?? e.questionIds.length,
          totalAttempts: e.totalAttempts ?? 0,
          rankedAttempts: e.rankedAttempts ?? 0,
          avgScoreCenti: e.avgScoreCenti ?? 0,
          topScoreCenti: e.topScoreCenti ?? 0,
          bookmarkCount: countBookmarksForExamMem(e.id),
          archiveYear: e.archiveYear ?? null,
          archiveSession: e.archiveSession ?? null,
          archivedAtMs: e.archivedAtMs ?? null,
          archivedById: e.archivedById ?? null,
          archivedByName: e.archivedById ? "Administrator" : null,
          archiveReason: e.archiveReason ?? null,
          startsAtMs: e.startsAtMs ?? null,
          endsAtMs: e.endsAtMs ?? null,
          createdAtMs: now,
          activeInProgressCount,
          isConcludedLive,
        }
      })

      let scoped = all
      if (statusFilter === "ARCHIVED") {
        scoped = scoped.filter((i) => i.status === "ARCHIVED")
      } else if (statusFilter === "ACTIVE") {
        scoped = scoped.filter((i) => i.status !== "ARCHIVED")
      } else if (statusFilter === "CONCLUDED") {
        scoped = scoped.filter((i) => i.isConcludedLive)
      }
      if (searchTerm) {
        scoped = scoped.filter(
          (i) =>
            i.title.toLowerCase().includes(searchTerm) ||
            (i.archiveSession ?? "").toLowerCase().includes(searchTerm) ||
            i.categoryName.toLowerCase().includes(searchTerm)
        )
      }

      return {
        items: scoped,
        summary: {
          totalActive: all.filter((i) => i.status !== "ARCHIVED").length,
          totalArchived: all.filter((i) => i.status === "ARCHIVED").length,
          concludedReadyCount: all.filter((i) => i.isConcludedLive).length,
          totalBookmarks: all.reduce((s, i) => s + i.bookmarkCount, 0),
        },
      }
    }

    const nowDate = new Date(now)
    const where: Prisma.ExamWhereInput = {
      deletedAt: null,
      questionBankPapers: { none: {} },
      ...(statusFilter === "ARCHIVED"
        ? { status: "ARCHIVED" }
        : statusFilter === "ACTIVE"
          ? { status: { not: "ARCHIVED" } }
          : statusFilter === "CONCLUDED"
            ? {
                type: "LIVE_MODEL_TEST",
                status: { in: ["PUBLISHED", "LIVE"] },
                endsAt: { lt: nowDate },
              }
            : {}),
      ...(searchTerm
        ? {
            OR: [
              { title: { contains: searchTerm } },
              { archiveSession: { contains: searchTerm } },
              { categoryRef: { name: { contains: searchTerm } } },
            ],
          }
        : {}),
    }

    const [rows, totalActive, totalArchived, concludedReadyCount, totalBookmarks] =
      await Promise.all([
        prisma.exam.findMany({
          where,
          include: {
            categoryRef: { select: { id: true, code: true, name: true } },
            subjectRef: { select: { id: true, name: true } },
            archivedBy: { select: { name: true, email: true } },
            _count: { select: { draftQuestions: true } },
          },
          orderBy: [{ archivedAt: "desc" }, { createdAt: "desc" }],
          take: 150,
        }),
        prisma.exam.count({
          where: {
            deletedAt: null,
            questionBankPapers: { none: {} },
            status: { not: "ARCHIVED" },
          },
        }),
        prisma.exam.count({
          where: {
            deletedAt: null,
            questionBankPapers: { none: {} },
            status: "ARCHIVED",
          },
        }),
        prisma.exam.count({
          where: {
            deletedAt: null,
            type: "LIVE_MODEL_TEST",
            status: { in: ["PUBLISHED", "LIVE"] },
            endsAt: { lt: nowDate },
          },
        }),
        prisma.examBookmark.count(),
      ])

    const examIds = rows.map((r) => r.id)
    const activeAttemptsGroup =
      examIds.length > 0
        ? await prisma.examAttempt.groupBy({
            by: ["examId"],
            where: {
              examId: { in: examIds },
              status: "IN_PROGRESS",
              expiresAt: { gt: nowDate },
            },
            _count: { _all: true },
          })
        : []
    const activeCountByExam = new Map(
      activeAttemptsGroup.map((g) => [g.examId, g._count._all])
    )

    const items: AdminArchiveItem[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      slug: r.slug,
      type: r.type,
      status: r.status,
      categoryId: r.categoryId,
      categoryCode: r.categoryRef?.code ?? r.targetTrack,
      categoryName: r.categoryRef?.name ?? r.targetTrack,
      subjectId: r.subjectId,
      subjectName: r.subjectRef?.name ?? null,
      difficulty: r.difficulty,
      durationMin: r.durationMin,
      questionCount: r.questionCount || r._count.draftQuestions,
      totalAttempts: r.totalAttempts,
      rankedAttempts: r.rankedAttempts,
      avgScoreCenti: r.avgScoreCenti,
      topScoreCenti: r.topScoreCenti,
      bookmarkCount: r.bookmarkCount,
      archiveYear: r.archiveYear,
      archiveSession: r.archiveSession,
      archivedAtMs: r.archivedAt ? r.archivedAt.getTime() : null,
      archivedById: r.archivedById,
      archivedByName: r.archivedBy?.name ?? r.archivedBy?.email ?? null,
      archiveReason: r.archiveReason,
      startsAtMs: r.startsAt ? r.startsAt.getTime() : null,
      endsAtMs: r.endsAt ? r.endsAt.getTime() : null,
      createdAtMs: r.createdAt.getTime(),
      activeInProgressCount: activeCountByExam.get(r.id) ?? 0,
      isConcludedLive:
        r.type === "LIVE_MODEL_TEST" &&
        (r.status === "PUBLISHED" || r.status === "LIVE") &&
        Boolean(r.endsAt && r.endsAt.getTime() < now),
    }))

    return {
      items,
      summary: {
        totalActive,
        totalArchived,
        concludedReadyCount,
        totalBookmarks,
      },
    }
  },

  async getArchiveHistory(examId: string): Promise<ExamArchiveEventDto[]> {
    if (isMemoryTestMode()) {
      return getMemoryArchiveStore().events.filter((e) => e.examId === examId)
    }

    const rows = await prisma.examArchiveEvent.findMany({
      where: { examId },
      include: { actor: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    })

    return rows.map((ev) => ({
      id: ev.id,
      examId: ev.examId,
      action: ev.action,
      fromStatus: ev.fromStatus,
      toStatus: ev.toStatus,
      reason: ev.reason,
      actorId: ev.actorId,
      actorName: ev.actor?.name ?? ev.actor?.email ?? null,
      snapshotStats: (ev.snapshotStats as Record<string, unknown> | null) ?? null,
      createdAtMs: ev.createdAt.getTime(),
    }))
  },
}

function buildFacetsFromItems(items: ArchivedExamItem[]): ArchiveFacets {
  const catMap = new Map<string, { code: string; name: string; count: number }>()
  const subjMap = new Map<string, { id: string; name: string; count: number }>()
  const yearMap = new Map<number, number>()
  const sessionMap = new Map<string, number>()

  let attemptedByUser = 0
  let bookmarkedByUser = 0

  for (const item of items) {
    const prevCat = catMap.get(item.categoryCode)
    catMap.set(item.categoryCode, {
      code: item.categoryCode,
      name: item.categoryName,
      count: (prevCat?.count ?? 0) + 1,
    })
    if (item.subjectId && item.subjectName) {
      const prevSubj = subjMap.get(item.subjectId)
      subjMap.set(item.subjectId, {
        id: item.subjectId,
        name: item.subjectName,
        count: (prevSubj?.count ?? 0) + 1,
      })
    }
    if (item.archiveYear) {
      yearMap.set(item.archiveYear, (yearMap.get(item.archiveYear) ?? 0) + 1)
    }
    if (item.archiveSession) {
      sessionMap.set(
        item.archiveSession,
        (sessionMap.get(item.archiveSession) ?? 0) + 1
      )
    }
    if (item.userState.attempted) attemptedByUser += 1
    if (item.userState.isBookmarked) bookmarkedByUser += 1
  }

  return {
    categories: Array.from(catMap.values()).sort((a, b) => b.count - a.count),
    subjects: Array.from(subjMap.values()).sort((a, b) => b.count - a.count),
    years: Array.from(yearMap.entries())
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => b.year - a.year),
    sessions: Array.from(sessionMap.entries())
      .map(([session, count]) => ({ session, count }))
      .sort((a, b) => b.count - a.count),
    totalArchived: items.length,
    attemptedByUser,
    bookmarkedByUser,
  }
}
