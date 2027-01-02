import "server-only"
import { randomUUID } from "node:crypto"
import { Prisma } from "@/lib/generated/prisma/client"
import { prisma } from "@/lib/server/prisma"
import { getOrSetCache, invalidateCacheByPrefix } from "@/lib/server/cache"
import { getPlatformState, getUserProgressMap } from "@/lib/server/platform-store"
import { getVideoProgressMapForUser } from "@/lib/server/video-gate-service"
import { excludeReservedLiveExamQuestionsWhere } from "@/lib/server/review-helpers"
import {
  computeBattleOpponentCorrect,
  signBattleSession,
  verifyBattleSession,
} from "@/lib/server/battle-token"
import {
  listNotifications,
  markAllNotificationsRead,
} from "@/lib/server/notification-service"
import {
  buildDailyOutput,
  buildLeaderboard,
  generateLocalTutorReply,
  getHubState,
  getUserChatThreads,
  getUserFollows,
  getUserNotifications,
  pushUserNotification,
} from "@/lib/server/hub-store"
import {
  computeTopicMastery,
  createInitialProgress,
  scheduleFsrsReview,
  selectDueMicroDrillIds,
  selectFixItQuestionIds,
} from "@/lib/engine/fsrs"
import { buildLiveAttemptQuestions, gradeExamAttempt } from "@/lib/engine/scoring"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import type {
  AiTutorSession,
  AttemptStatus,
  BattleMatch,
  ChatThread,
  CommunityPost,
  ConfusionGroup,
  ContentStatus,
  DailyOutputPoint,
  Exam,
  ExamAttempt,
  ExamType,
  ExamUserAttemptSummary,
  ExamVisibility,
  LeaderboardEntry,
  LiveAttemptQuestion,
  OptionKey,
  Question,
  QuestionBankBreadcrumb,
  QuestionBankFolder,
  QuestionBankFolderView,
  QuestionBankPaper,
  QuestionOption,
  RisingStar,
  StudyMaterialAttemptSummary,
  StudyMaterialExamOption,
  StudyMaterialOverviewStats,
  StudyMaterialVideoItem,
  StudyReel,
  Subject,
  Topic,
  TopicMastery,
  TopicPrerequisite,
  UserQuestionProgress,
  UserVideoProgressSummary,
  VideoLesson,
  WorkspaceNotification,
} from "@/types/domain"

export function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

interface ExamAttemptSummaryTarget {
  id: string
  type: Exam["type"]
  status: Exam["status"] | string
  endsAtMs: number | null
  cutoffMarkCenti?: number | null
}

function summarizeUserAttemptsForExams(
  exams: ExamAttemptSummaryTarget[],
  rawAttempts: Array<{
    id: string
    examId: string
    status: string
    expiresAtMs: number
    submittedAtMs: number | null
    startedAtMs: number
    finalScoreCenti: number
    totalCorrect: number
    totalWrong: number
    totalSkipped: number
  }>,
  nowMs: number
): Map<string, ExamUserAttemptSummary> {
  const byExam = new Map<string, typeof rawAttempts>()
  for (const a of rawAttempts) {
    const arr = byExam.get(a.examId) ?? []
    arr.push(a)
    byExam.set(a.examId, arr)
  }

  const out = new Map<string, ExamUserAttemptSummary>()
  for (const exam of exams) {
    const rows = byExam.get(exam.id)
    if (!rows || rows.length === 0) continue

    const sealed = isLiveExamResultSealed(
      { type: exam.type, status: exam.status, endsAtMs: exam.endsAtMs },
      nowMs
    )

    let inProgressAttemptId: string | null = null
    let inProgressExpiresAtMs: number | null = null
    const completed: typeof rawAttempts = []

    for (const a of rows) {
      if (a.status === "IN_PROGRESS") {
        if (
          a.expiresAtMs > nowMs &&
          (inProgressExpiresAtMs === null ||
            a.expiresAtMs > inProgressExpiresAtMs)
        ) {
          inProgressAttemptId = a.id
          inProgressExpiresAtMs = a.expiresAtMs
        }
      } else {
        completed.push(a)
      }
    }

    if (!inProgressAttemptId && completed.length === 0) continue

    completed.sort(
      (a, b) =>
        (b.submittedAtMs ?? b.startedAtMs) - (a.submittedAtMs ?? a.startedAtMs)
    )

    const latest = completed[0] ?? null
    const attemptCount = completed.length
    const latestAttemptId = latest?.id ?? null
    const latestSubmittedAtMs = latest
      ? (latest.submittedAtMs ?? latest.startedAtMs)
      : null

    if (sealed || !latest) {
      out.set(exam.id, {
        attemptCount,
        inProgressAttemptId,
        inProgressExpiresAtMs,
        latestAttemptId,
        latestSubmittedAtMs,
        bestScoreCenti: null,
        latestScoreCenti: null,
        bestAccuracyPct: null,
        totalCorrect: null,
        totalWrong: null,
        totalSkipped: null,
        passedCutoff: null,
        resultSealed: sealed && attemptCount > 0,
      })
      continue
    }

    let best = completed[0]!
    for (const a of completed) {
      if (a.finalScoreCenti > best.finalScoreCenti) best = a
    }

    const totalQ = Math.max(
      1,
      best.totalCorrect + best.totalWrong + best.totalSkipped
    )
    const bestAccuracyPct = Math.round((best.totalCorrect / totalQ) * 100)
    const passedCutoff =
      typeof exam.cutoffMarkCenti === "number"
        ? best.finalScoreCenti >= exam.cutoffMarkCenti
        : null

    out.set(exam.id, {
      attemptCount,
      inProgressAttemptId,
      inProgressExpiresAtMs,
      latestAttemptId,
      latestSubmittedAtMs,
      bestScoreCenti: best.finalScoreCenti,
      latestScoreCenti: latest.finalScoreCenti,
      bestAccuracyPct,
      totalCorrect: best.totalCorrect,
      totalWrong: best.totalWrong,
      totalSkipped: best.totalSkipped,
      passedCutoff,
      resultSealed: false,
    })
  }
  return out
}

function makeHandle(name: string | null | undefined): string {
  const base = (name || "aspirant")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 14)
  return `@${base || "aspirant"}`
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === "string")
  }
  return []
}

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000

/**
 * Returns the Asia/Dhaka (UTC+6, no DST) calendar date as UTC midnight for Prisma `@db.Date` columns.
 */
export function getDhakaDateForDb(nowMs: number = Date.now()): Date {
  const shifted = new Date(nowMs + DHAKA_OFFSET_MS)
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
  )
}

/**
 * Returns the real UTC timestamp corresponding to 00:00:00 Asia/Dhaka today,
 * suitable for comparing against UTC `DATETIME(3)` columns like `playedAt` and `createdAt`.
 */
export function getDhakaStartOfTodayUtc(nowMs: number = Date.now()): Date {
  return new Date(getDhakaDateForDb(nowMs).getTime() - DHAKA_OFFSET_MS)
}

export function getDhakaDayKey(nowMs: number = Date.now()): string {
  return getDhakaDateForDb(nowMs).toISOString().slice(0, 10)
}

function evictMapFifo<V>(
  map: Map<string, V>,
  isExpired: (val: V) => boolean,
  maxSize = 5000
): void {
  if (map.size > maxSize) {
    for (const [k, v] of map) {
      if (isExpired(v)) map.delete(k)
    }
  }
  while (map.size >= maxSize) {
    const oldestKey = map.keys().next().value
    if (oldestKey === undefined) break
    map.delete(oldestKey)
  }
}

export async function bumpDailyActivityPrisma(
  userId: string,
  questionsAnswered: number,
  studySec: number,
  reviewsCompleted = 0
): Promise<void> {
  const today = getDhakaDateForDb()
  const safeQ = Math.max(0, Math.min(500, Math.round(questionsAnswered)))
  const safeRev = Math.max(0, Math.min(500, Math.round(reviewsCompleted)))
  const safeSec = Math.max(0, Math.min(7200, Math.round(studySec)))

  await prisma.dailyLearningActivity.upsert({
    where: { userId_day: { userId, day: today } },
    create: {
      userId,
      day: today,
      studySec: safeSec,
      questionsAnswered: safeQ,
      reviewsCompleted: safeRev,
    },
    update: {
      studySec: { increment: safeSec },
      questionsAnswered: { increment: safeQ },
      reviewsCompleted: { increment: safeRev },
    },
  })

  // Keep User.streakDays synchronized with actual consecutive DailyLearningActivity days (Asia/Dhaka)
  if (safeQ > 0 || safeRev > 0) {
    const activeDays = await prisma.dailyLearningActivity.findMany({
      where: {
        userId,
        OR: [{ questionsAnswered: { gt: 0 } }, { reviewsCompleted: { gt: 0 } }],
      },
      orderBy: { day: "desc" },
      take: 60,
      select: { day: true },
    })
    const daySet = new Set(
      activeDays.map((d) => d.day.toISOString().slice(0, 10))
    )
    let streak = 0
    const cursor = new Date(today)
    while (daySet.has(cursor.toISOString().slice(0, 10)) && streak < 365) {
      streak += 1
      cursor.setUTCDate(cursor.getUTCDate() - 1)
    }
    await prisma.user.update({
      where: { id: userId },
      data: { streakDays: Math.max(1, streak) },
    })
  }
}

async function ensureStarterNotificationsPrisma(
  userId: string
): Promise<{ notifications: WorkspaceNotification[]; unreadCount: number }> {
  const result = await listNotifications(userId, { limit: 25 })
  return {
    notifications: result.notifications,
    unreadCount: result.unreadCount,
  }
}

const ACTIVE_CATALOG_EXAM_STATUSES: Array<"PUBLISHED" | "LIVE" | "SCHEDULED"> =
  ["PUBLISHED", "LIVE", "SCHEDULED"]

function isLiveExamActiveInMemory(
  exam: Exam,
  userId: string | null,
  nowMs: number
): boolean {
  if (exam.type !== "LIVE_MODEL_TEST") return false
  if (
    exam.status !== "PUBLISHED" &&
    exam.status !== "LIVE" &&
    exam.status !== "SCHEDULED"
  ) {
    return false
  }
  if (exam.visibility !== "PUBLIC" && (!userId || exam.ownerId !== userId)) {
    return false
  }
  if (typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs) {
    return false
  }
  if (typeof exam.endsAtMs === "number" && exam.endsAtMs <= nowMs) {
    return false
  }
  return true
}

function buildActiveLiveExamsWhere(
  userId: string | null,
  now: Date
): Prisma.ExamWhereInput {
  return {
    deletedAt: null,
    status: { in: ACTIVE_CATALOG_EXAM_STATUSES },
    questionBankPapers: { none: {} },
    type: "LIVE_MODEL_TEST",
    AND: [
      {
        OR: [
          { visibility: "PUBLIC" },
          ...(userId ? [{ createdById: userId }] : []),
        ],
      },
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  }
}

async function loadPrismaQuestionsWithOptions(filter?: {
  ids?: string[]
  topicId?: string
  subjectId?: string
  difficulty?: number
  sourceTag?: string
  subjectIds?: string[]
  limit?: number
}): Promise<Question[]> {
  if (filter?.ids && filter.ids.length === 0) return []

  const rows = await prisma.question.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      ...(filter?.ids ? { id: { in: filter.ids } } : {}),
      ...(filter?.topicId ? { topicId: filter.topicId } : {}),
      ...(filter?.difficulty ? { difficulty: filter.difficulty } : {}),
      topic: {
        deletedAt: null,
        subject: { deletedAt: null },
        ...(filter?.subjectId ? { subjectId: filter.subjectId } : {}),
        ...(filter?.subjectIds && filter.subjectIds.length > 0
          ? { subjectId: { in: filter.subjectIds } }
          : {}),
      },
      ...(!filter?.ids ? excludeReservedLiveExamQuestionsWhere() : {}),
    },
    include: {
      options: { orderBy: { order: "asc" } },
      examSources: { include: { examSource: true } },
      stats: true,
    },
    orderBy: { createdAt: "asc" },
    ...(filter?.limit ? { take: filter.limit } : {}),
  })

  return rows.map((q) => ({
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
      totalSkipped: q.stats?.totalSkipped ?? 0,
      optionCounts:
        q.stats?.optionCounts &&
        typeof q.stats.optionCounts === "object" &&
        !Array.isArray(q.stats.optionCounts)
          ? (q.stats.optionCounts as Record<string, number>)
          : undefined,
      avgTimeSec:
        q.stats && q.stats.totalAttempts > 0
          ? Math.round(Number(q.stats.totalTimeSec) / q.stats.totalAttempts)
          : 30,
    },
  }))
}

async function ensureExamRevisionQuestionsPrisma(
  examRevisionId: string,
  orderedQuestions: Question[]
): Promise<Map<string, string>> {
  const existing = await prisma.examRevisionQuestion.findMany({
    where: { examRevisionId },
    select: {
      id: true,
      questionRevision: { select: { questionId: true } },
    },
    orderBy: { position: "asc" },
  })

  const revQByQuestionId = new Map<string, string>()
  for (const row of existing) {
    revQByQuestionId.set(row.questionRevision.questionId, row.id)
  }

  const missingQuestions = orderedQuestions.filter(
    (q) => !revQByQuestionId.has(q.id)
  )
  if (missingQuestions.length === 0) {
    return revQByQuestionId
  }

  const missingIds = missingQuestions.map((q) => q.id)
  const existingQRevs = await prisma.questionRevision.findMany({
    where: { questionId: { in: missingIds } },
    orderBy: { version: "desc" },
    select: { id: true, questionId: true },
  })
  const latestQRevByQ = new Map<string, string>()
  for (const qr of existingQRevs) {
    if (!latestQRevByQ.has(qr.questionId)) {
      latestQRevByQ.set(qr.questionId, qr.id)
    }
  }

  for (const q of missingQuestions) {
    if (!latestQRevByQ.has(q.id)) {
      const createdQr = await prisma.questionRevision.upsert({
        where: {
          questionId_version: {
            questionId: q.id,
            version: Math.max(1, q.latestVersion || 1),
          },
        },
        update: {},
        create: {
          questionId: q.id,
          version: Math.max(1, q.latestVersion || 1),
          statement: q.statement,
          explanation: q.explanation,
          options: q.options as unknown as object,
          metadata: { difficulty: q.difficulty, topicId: q.topicId },
        },
        select: { id: true },
      })
      latestQRevByQ.set(q.id, createdQr.id)
    }
  }

  const nextPosBase = existing.length
  let offset = 1
  for (const q of missingQuestions) {
    const qrId = latestQRevByQ.get(q.id)
    if (!qrId) continue
    try {
      const created = await prisma.examRevisionQuestion.upsert({
        where: {
          examRevisionId_questionRevisionId: {
            examRevisionId,
            questionRevisionId: qrId,
          },
        },
        update: {},
        create: {
          examRevisionId,
          questionRevisionId: qrId,
          position: nextPosBase + offset,
        },
        select: { id: true },
      })
      revQByQuestionId.set(q.id, created.id)
      offset += 1
    } catch {
      const found = await prisma.examRevisionQuestion.findFirst({
        where: { examRevisionId, questionRevisionId: qrId },
        select: { id: true },
      })
      if (found) revQByQuestionId.set(q.id, found.id)
    }
  }

  return revQByQuestionId
}

function reconstructLiveQuestionsFromRows(
  rows: Array<{
    position: number
    optionOrder: unknown
    selectedOptionKey: string | null
    firstSelectedOptionKey: string | null
    eliminatedOptionKeys: unknown
    confidence: "SURE" | "GUESSED"
    timeSpentSec: number
    changedCount: number
    revisionQuestion: {
      questionRevision: { questionId: string }
    }
  }>,
  questionsById: Map<string, Question>
): LiveAttemptQuestion[] {
  const result: LiveAttemptQuestion[] = []
  for (const row of rows) {
    const qid = row.revisionQuestion.questionRevision.questionId
    const q = questionsById.get(qid)
    if (!q) continue

    const storedKeys = asStringArray(row.optionOrder)
    const optionMap = new Map(q.options.map((o) => [o.optionKey, o]))
    const orderedOptions =
      storedKeys.length > 0
        ? storedKeys
            .map((k) => optionMap.get(k as OptionKey))
            .filter((o): o is QuestionOption => Boolean(o))
        : q.options

    result.push({
      position: row.position,
      questionId: q.id,
      statement: q.statement,
      topicId: q.topicId,
      difficulty: q.difficulty,
      examSourceNames: q.examSourceNames,
      optionOrder: orderedOptions.map((o) => ({
        optionKey: o.optionKey,
        label: o.label,
        order: o.order,
      })),
      selectedOptionKey: (row.selectedOptionKey as OptionKey | null) ?? null,
      firstSelectedOptionKey:
        (row.firstSelectedOptionKey as OptionKey | null) ?? null,
      eliminatedOptionKeys: asStringArray(
        row.eliminatedOptionKeys
      ) as OptionKey[],
      confidence: row.confidence,
      timeSpentSec: row.timeSpentSec,
      changedCount: row.changedCount,
    })
  }
  return result
}

async function buildBreadcrumbsFromPathPrisma(
  folderId: string,
  path: string
): Promise<QuestionBankBreadcrumb[]> {
  const ancestorIds = path
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
  if (!ancestorIds.includes(folderId)) {
    ancestorIds.push(folderId)
  }

  const rows = await prisma.questionBankFolder.findMany({
    where: { id: { in: ancestorIds }, deletedAt: null },
    select: { id: true, name: true, shortCode: true, slug: true },
  })
  const byId = new Map(rows.map((r) => [r.id, r]))

  return ancestorIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => ({
      id: r.id,
      name: r.name,
      shortCode: r.shortCode,
      slug: r.slug ?? undefined,
    }))
}

function buildStudyMaterialsGraph(params: {
  allSubjects: Subject[]
  allTopics: Topic[]
  allVideos: VideoLesson[]
  activeExams: StudyMaterialExamOption[]
  prerequisites: TopicPrerequisite[]
  confusionGroups: ConfusionGroup[]
  questions: Question[]
  progressMap: Record<string, UserQuestionProgress>
  options?: {
    q?: string
    examId?: string
    subjectId?: string
    skip?: number
    take?: number
  }
}): {
  subjects: Subject[]
  allSubjects: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  videoItems: StudyMaterialVideoItem[]
  linkedExams: StudyMaterialExamOption[]
  confusionGroups: ConfusionGroup[]
  topicMastery: TopicMastery[]
  totalSubjects: number
} {
  const {
    allSubjects,
    allTopics,
    allVideos,
    activeExams,
    prerequisites,
    confusionGroups,
    questions,
    progressMap,
    options,
  } = params

  const trimmedQ = options?.q?.trim().slice(0, 80) || ""
  const lowerQ = trimmedQ.toLowerCase()
  const examIdFilter = options?.examId?.trim() || ""
  const subjectIdFilter = options?.subjectId?.trim() || ""
  const hasPagination =
    typeof options?.skip === "number" ||
    typeof options?.take === "number" ||
    Boolean(trimmedQ) ||
    Boolean(examIdFilter) ||
    Boolean(subjectIdFilter)

  const subjectById = new Map(allSubjects.map((s) => [s.id, s]))
  const topicById = new Map(allTopics.map((t) => [t.id, t]))

  const directExamsByVideoId = new Map<string, StudyMaterialExamOption[]>()
  const examsBySubjectId = new Map<string, StudyMaterialExamOption[]>()
  for (const ex of activeExams) {
    if (ex.videoLessonId) {
      const list = directExamsByVideoId.get(ex.videoLessonId) ?? []
      list.push(ex)
      directExamsByVideoId.set(ex.videoLessonId, list)
    }
    if (ex.subjectId) {
      const list = examsBySubjectId.get(ex.subjectId) ?? []
      list.push(ex)
      examsBySubjectId.set(ex.subjectId, list)
    }
  }

  const allVideoItems: StudyMaterialVideoItem[] = allVideos.map((v) => {
    const topic = v.topicId ? (topicById.get(v.topicId) ?? null) : null
    const directExams = directExamsByVideoId.get(v.id) ?? []
    const fallbackSubjectId =
      topic?.subjectId ??
      directExams.find((ex) => Boolean(ex.subjectId))?.subjectId ??
      null
    const subject = fallbackSubjectId
      ? (subjectById.get(fallbackSubjectId) ?? null)
      : null
    const subjectExams = fallbackSubjectId
      ? (examsBySubjectId.get(fallbackSubjectId) ?? [])
      : []

    const linkedMap = new Map<
      string,
      {
        id: string
        title: string
        requireVideoBeforeExam: boolean
        minVideoWatchPercent: number
      }
    >()
    for (const ex of directExams) {
      linkedMap.set(ex.id, {
        id: ex.id,
        title: ex.title,
        requireVideoBeforeExam: ex.requireVideoBeforeExam,
        minVideoWatchPercent: ex.minVideoWatchPercent,
      })
    }
    for (const ex of subjectExams) {
      if (!linkedMap.has(ex.id)) {
        linkedMap.set(ex.id, {
          id: ex.id,
          title: ex.title,
          requireVideoBeforeExam: false,
          minVideoWatchPercent: ex.minVideoWatchPercent,
        })
      }
    }

    return {
      ...v,
      subjectId: subject?.id ?? fallbackSubjectId,
      subjectName: subject?.name ?? null,
      topicName: topic?.name ?? null,
      linkedExams: Array.from(linkedMap.values()),
    }
  })

  const linkedExams = activeExams.filter(
    (ex) =>
      Boolean(ex.subjectId || ex.videoLessonId) ||
      (examIdFilter && ex.id === examIdFilter)
  )

  let filteredSubjects = allSubjects
  let filteredVideoItems = allVideoItems

  if (examIdFilter) {
    const selectedExam =
      activeExams.find((ex) => ex.id === examIdFilter) ?? null
    if (!selectedExam) {
      filteredSubjects = []
      filteredVideoItems = []
    } else {
      const allowedSubjectIds = new Set<string>()
      const allowedVideoIds = new Set<string>()
      if (selectedExam.subjectId) {
        allowedSubjectIds.add(selectedExam.subjectId)
      }
      if (selectedExam.videoLessonId) {
        allowedVideoIds.add(selectedExam.videoLessonId)
        const directVid = allVideos.find(
          (v) => v.id === selectedExam.videoLessonId
        )
        if (directVid?.topicId) {
          const directTopic = topicById.get(directVid.topicId)
          if (directTopic) allowedSubjectIds.add(directTopic.subjectId)
        }
      }
      for (const item of allVideoItems) {
        if (
          selectedExam.subjectId &&
          item.subjectId === selectedExam.subjectId
        ) {
          allowedVideoIds.add(item.id)
        }
      }
      filteredSubjects = allSubjects.filter((s) => allowedSubjectIds.has(s.id))
      filteredVideoItems = allVideoItems
        .filter((item) => allowedVideoIds.has(item.id))
        .sort((a, b) => {
          const aPrimary = a.id === selectedExam.videoLessonId ? 0 : 1
          const bPrimary = b.id === selectedExam.videoLessonId ? 0 : 1
          return aPrimary - bPrimary
        })
    }
  }

  if (subjectIdFilter) {
    filteredSubjects = filteredSubjects.filter((s) => s.id === subjectIdFilter)
    filteredVideoItems = filteredVideoItems.filter(
      (item) => item.subjectId === subjectIdFilter
    )
  }

  if (lowerQ) {
    filteredVideoItems = filteredVideoItems.filter((item) => {
      if (item.title.toLowerCase().includes(lowerQ)) return true
      if ((item.topicName ?? "").toLowerCase().includes(lowerQ)) return true
      if ((item.subjectName ?? "").toLowerCase().includes(lowerQ)) return true
      return item.linkedExams.some((ex) =>
        ex.title.toLowerCase().includes(lowerQ)
      )
    })
    const videoSubjectIdSet = new Set(
      filteredVideoItems
        .map((item) => item.subjectId)
        .filter((id): id is string => Boolean(id))
    )
    filteredSubjects = filteredSubjects.filter((subject) => {
      if (subject.name.toLowerCase().includes(lowerQ)) return true
      if (videoSubjectIdSet.has(subject.id)) return true
      return allTopics.some(
        (t) =>
          t.subjectId === subject.id &&
          (t.name.toLowerCase().includes(lowerQ) ||
            t.description.toLowerCase().includes(lowerQ))
      )
    })
  }

  const totalSubjects = filteredSubjects.length
  const subjects = hasPagination
    ? filteredSubjects.slice(
        options?.skip ?? 0,
        (options?.skip ?? 0) + (options?.take ?? filteredSubjects.length)
      )
    : filteredSubjects
  const subjectIdSet = new Set(subjects.map((s) => s.id))
  const topics = allTopics.filter((t) => subjectIdSet.has(t.subjectId))
  const topicIdSet = new Set(topics.map((t) => t.id))

  const topicVideos = allVideos.filter((v) => v.topicId && topicIdSet.has(v.topicId))
  const topicVideoIdSet = new Set(topicVideos.map((v) => v.id))
  const videos: VideoLesson[] = [
    ...topicVideos,
    ...filteredVideoItems
      .filter((item) => !topicVideoIdSet.has(item.id))
      .map((item) => ({
        id: item.id,
        youtubeVideoId: item.youtubeVideoId,
        title: item.title,
        durationSec: item.durationSec,
        topicId: item.topicId,
      })),
  ]

  const topicMastery = computeTopicMastery({
    subjects,
    topics,
    questions,
    progressMap,
  })

  return {
    subjects,
    allSubjects,
    topics,
    prerequisites,
    videos,
    videoItems: filteredVideoItems,
    linkedExams,
    confusionGroups,
    topicMastery,
    totalSubjects,
  }
}

interface StudyAttemptSource {
  id: string
  examId: string
  status: AttemptStatus
  finalScoreCenti: number
  submittedAtMs: number | null
  startedAtMs: number
  examType: ExamType
  examVisibility: ExamVisibility
  examStatus: ContentStatus
  examEndsAtMs: number | null
  examSubjectId: string | null
  examVideoLessonId: string | null
  questionTopicIds: string[]
  questionSubjectIds: string[]
}

function summarizeAttempts(
  attempts: StudyAttemptSource[]
): StudyMaterialAttemptSummary {
  let attemptCount = 0
  let inProgressCount = 0
  let bestScoreCenti: number | null = null
  let lastAttemptAtMs: number | null = null
  let lastAttemptId: string | null = null
  let hasSealedResult = false

  for (const a of attempts) {
    const isCompleted =
      a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED"
    const isInProgress = a.status === "IN_PROGRESS"
    const ts = a.submittedAtMs ?? a.startedAtMs

    if (isInProgress) {
      inProgressCount += 1
    } else if (isCompleted) {
      attemptCount += 1
      const sealed = isLiveExamResultSealed({
        type: a.examType,
        status: a.examStatus,
        endsAtMs: a.examEndsAtMs,
      })
      if (sealed) {
        hasSealedResult = true
      } else if (
        bestScoreCenti === null ||
        a.finalScoreCenti > bestScoreCenti
      ) {
        bestScoreCenti = a.finalScoreCenti
      }
    }

    if (lastAttemptAtMs === null || ts > lastAttemptAtMs) {
      lastAttemptAtMs = ts
      lastAttemptId = a.id
    }
  }

  return {
    attemptCount,
    inProgressCount,
    bestScoreCenti,
    lastAttemptAtMs,
    lastAttemptId,
    hasSealedResult,
  }
}

function aggregateStudyMaterialAttempts(params: {
  attempts: StudyAttemptSource[]
  allTopics: Topic[]
  allVideos: VideoLesson[]
  videoItems: StudyMaterialVideoItem[]
  videoProgress: Record<string, UserVideoProgressSummary>
  examIdFilter?: string
  subjectIdFilter?: string
}): {
  examAttempts: Record<string, StudyMaterialAttemptSummary>
  topicAttempts: Record<string, StudyMaterialAttemptSummary>
  subjectAttempts: Record<string, StudyMaterialAttemptSummary>
  videoAttempts: Record<string, StudyMaterialAttemptSummary>
  studyStats: StudyMaterialOverviewStats
} {
  const {
    attempts,
    allTopics,
    allVideos,
    videoItems,
    videoProgress,
    examIdFilter,
    subjectIdFilter,
  } = params

  const topicById = new Map(allTopics.map((t) => [t.id, t]))
  const videoById = new Map(allVideos.map((v) => [v.id, v]))

  const byExam = new Map<string, Map<string, StudyAttemptSource>>()
  const byTopic = new Map<string, Map<string, StudyAttemptSource>>()
  const bySubject = new Map<string, Map<string, StudyAttemptSource>>()

  const pushUnique = (
    bucketMap: Map<string, Map<string, StudyAttemptSource>>,
    key: string,
    attempt: StudyAttemptSource
  ) => {
    let inner = bucketMap.get(key)
    if (!inner) {
      inner = new Map<string, StudyAttemptSource>()
      bucketMap.set(key, inner)
    }
    inner.set(attempt.id, attempt)
  }

  for (const a of attempts) {
    pushUnique(byExam, a.examId, a)

    const singleTopicId =
      a.questionTopicIds.length === 1 ? a.questionTopicIds[0]! : null
    if (singleTopicId) {
      pushUnique(byTopic, singleTopicId, a)
    }

    const vid = a.examVideoLessonId
      ? (videoById.get(a.examVideoLessonId) ?? null)
      : null
    if (vid?.topicId) {
      pushUnique(byTopic, vid.topicId, a)
    }

    if (a.examSubjectId) {
      pushUnique(bySubject, a.examSubjectId, a)
    } else if (a.questionSubjectIds.length === 1) {
      pushUnique(bySubject, a.questionSubjectIds[0]!, a)
    }
    if (vid?.topicId) {
      const vidTopic = topicById.get(vid.topicId)
      if (vidTopic) {
        pushUnique(bySubject, vidTopic.subjectId, a)
      }
    }
  }

  const examAttempts: Record<string, StudyMaterialAttemptSummary> = {}
  for (const [key, map] of byExam.entries()) {
    examAttempts[key] = summarizeAttempts(Array.from(map.values()))
  }

  const topicAttempts: Record<string, StudyMaterialAttemptSummary> = {}
  for (const [key, map] of byTopic.entries()) {
    topicAttempts[key] = summarizeAttempts(Array.from(map.values()))
  }

  const subjectAttempts: Record<string, StudyMaterialAttemptSummary> = {}
  for (const [key, map] of bySubject.entries()) {
    subjectAttempts[key] = summarizeAttempts(Array.from(map.values()))
  }

  const videoAttempts: Record<string, StudyMaterialAttemptSummary> = {}
  const scopeAttempts = new Map<string, StudyAttemptSource>()

  for (const v of videoItems) {
    const matched = new Map<string, StudyAttemptSource>()
    const linkedExamIdSet = new Set(v.linkedExams.map((ex) => ex.id))
    for (const a of attempts) {
      const matchesDirectVideo = a.examVideoLessonId === v.id
      const matchesLinkedExam = linkedExamIdSet.has(a.examId)
      const matchesTopicPractice =
        Boolean(v.topicId) &&
        a.questionTopicIds.length === 1 &&
        a.questionTopicIds[0] === v.topicId
      if (matchesDirectVideo || matchesLinkedExam || matchesTopicPractice) {
        matched.set(a.id, a)
      }
    }
    if (matched.size > 0) {
      videoAttempts[v.id] = summarizeAttempts(Array.from(matched.values()))
      for (const a of matched.values()) {
        scopeAttempts.set(a.id, a)
      }
    }
  }

  if (examIdFilter) {
    const exactExamMap = byExam.get(examIdFilter)
    if (exactExamMap) {
      for (const a of exactExamMap.values()) scopeAttempts.set(a.id, a)
    }
  } else if (subjectIdFilter) {
    const exactSubjectMap = bySubject.get(subjectIdFilter)
    if (exactSubjectMap) {
      for (const a of exactSubjectMap.values()) scopeAttempts.set(a.id, a)
    }
  } else {
    for (const map of bySubject.values()) {
      for (const a of map.values()) scopeAttempts.set(a.id, a)
    }
    for (const map of byTopic.values()) {
      for (const a of map.values()) scopeAttempts.set(a.id, a)
    }
  }

  const completedScope = Array.from(scopeAttempts.values()).filter(
    (a) => a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED"
  )
  const uniqueExamKeys = new Set<string>()
  for (const a of completedScope) {
    if (a.examVisibility === "PUBLIC") {
      uniqueExamKeys.add(`exam:${a.examId}`)
    } else if (a.questionTopicIds.length === 1) {
      uniqueExamKeys.add(`topic:${a.questionTopicIds[0]}`)
    } else if (a.examVideoLessonId) {
      uniqueExamKeys.add(`video:${a.examVideoLessonId}`)
    } else {
      uniqueExamKeys.add(`exam:${a.examId}`)
    }
  }

  const videosWatched = videoItems.filter((v) => {
    const p = videoProgress[v.id]
    return Boolean(p && (p.completedAtMs !== null || p.watchPercent >= 80))
  }).length

  return {
    examAttempts,
    topicAttempts,
    subjectAttempts,
    videoAttempts,
    studyStats: {
      totalCompletedAttempts: completedScope.length,
      uniqueExamsTaken: uniqueExamKeys.size,
      videosWatched,
      totalVideos: videoItems.length,
    },
  }
}

// Legacy/custom exams can have a target track without an explicit category relation.
async function getFallbackCategoryColors(
  rows: Array<{
    targetTrack: string
    categoryRef?: { brandColor?: string | null } | null
  }>
): Promise<Map<string, string>> {
  const codes = [...new Set(
    rows.filter((row) => !row.categoryRef?.brandColor).map((row) => row.targetTrack)
  )]
  if (!codes.length) return new Map()
  const categories = await prisma.examCategory.findMany({
    where: { code: { in: codes }, deletedAt: null },
    select: { code: true, brandColor: true },
  })
  return new Map(categories.map((category) => [category.code, category.brandColor]))
}

export const hubDb = {
  curriculum: {
    async getGraph(
      userId?: string,
      options?: {
        q?: string
        examId?: string
        subjectId?: string
        skip?: number
        take?: number
      }
    ): Promise<{
      subjects: Subject[]
      allSubjects: Subject[]
      topics: Topic[]
      prerequisites: TopicPrerequisite[]
      videos: VideoLesson[]
      videoItems: StudyMaterialVideoItem[]
      linkedExams: StudyMaterialExamOption[]
      videoProgress: Record<string, UserVideoProgressSummary>
      examAttempts: Record<string, StudyMaterialAttemptSummary>
      topicAttempts: Record<string, StudyMaterialAttemptSummary>
      subjectAttempts: Record<string, StudyMaterialAttemptSummary>
      videoAttempts: Record<string, StudyMaterialAttemptSummary>
      studyStats: StudyMaterialOverviewStats
      confusionGroups: ConfusionGroup[]
      topicMastery: TopicMastery[]
      totalSubjects: number
    }> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const progressMap = userId ? getUserProgressMap(userId) : {}
        const subjectMap = new Map(state.subjects.map((s) => [s.id, s.name]))
        const topicMap = new Map(state.topics.map((t) => [t.id, t]))
        const questionMap = new Map(state.questions.map((q) => [q.id, q]))
        const examMap = new Map(state.exams.map((e) => [e.id, e]))

        const activeExams: StudyMaterialExamOption[] = state.exams
          .filter(
            (e) =>
              (e.status === "PUBLISHED" ||
                e.status === "LIVE" ||
                e.status === "SCHEDULED") &&
              (e.visibility === "PUBLIC" ||
                (Boolean(options?.examId) &&
                  e.id === options?.examId &&
                  (!userId || e.ownerId === userId)))
          )
          .map((e) => ({
            id: e.id,
            title: e.title,
            type: e.type,
            categoryName: e.categoryName ?? e.targetTrack,
            categoryColor: getHubState().categories.find((category) => category.id === e.categoryId || category.code === (e.categoryCode ?? e.targetTrack))?.brandColor ?? null,
            subjectId: e.subjectId ?? null,
            subjectName: e.subjectId
              ? (e.subjectName ?? subjectMap.get(e.subjectId) ?? null)
              : null,
            videoLessonId: e.videoLessonId ?? null,
            requireVideoBeforeExam: Boolean(e.requireVideoBeforeExam),
            minVideoWatchPercent: e.minVideoWatchPercent ?? 80,
            startsAtMs: e.startsAtMs ?? null,
            endsAtMs: e.endsAtMs ?? null,
          }))

        const built = buildStudyMaterialsGraph({
          allSubjects: state.subjects,
          allTopics: state.topics,
          allVideos: state.videos,
          activeExams,
          prerequisites: state.prerequisites,
          confusionGroups: state.confusionGroups,
          questions: state.questions,
          progressMap,
          options,
        })

        const allVideoIds = Array.from(
          new Set([
            ...built.videos.map((v) => v.id),
            ...built.videoItems.map((v) => v.id),
          ])
        )
        const videoProgress = userId
          ? await getVideoProgressMapForUser(userId, allVideoIds)
          : {}

        const attemptSources: StudyAttemptSource[] = userId
          ? state.attempts
              .filter((a) => a.userId === userId)
              .map((a) => {
                const ex = examMap.get(a.examId)
                const topicSet = new Set<string>()
                const subSet = new Set<string>()
                for (const qid of ex?.questionIds ?? []) {
                  const q = questionMap.get(qid)
                  if (q) {
                    topicSet.add(q.topicId)
                    const t = topicMap.get(q.topicId)
                    if (t) subSet.add(t.subjectId)
                  }
                }
                return {
                  id: a.id,
                  examId: a.examId,
                  status: a.status,
                  finalScoreCenti: a.finalScoreCenti,
                  submittedAtMs: a.submittedAtMs ?? null,
                  startedAtMs: a.startedAtMs,
                  examType: ex?.type ?? "PRACTICE",
                  examVisibility: ex?.visibility ?? "PRIVATE",
                  examStatus: ex?.status ?? "PUBLISHED",
                  examEndsAtMs: ex?.endsAtMs ?? null,
                  examSubjectId: ex?.subjectId ?? null,
                  examVideoLessonId: ex?.videoLessonId ?? null,
                  questionTopicIds: Array.from(topicSet),
                  questionSubjectIds: Array.from(subSet),
                }
              })
          : []

        const aggregated = aggregateStudyMaterialAttempts({
          attempts: attemptSources,
          allTopics: state.topics,
          allVideos: state.videos,
          videoItems: built.videoItems,
          videoProgress,
          examIdFilter: options?.examId?.trim() || undefined,
          subjectIdFilter: options?.subjectId?.trim() || undefined,
        })

        return {
          ...built,
          videoProgress,
          ...aggregated,
        }
      }

      const [
        allSubjectRows,
        allTopicRows,
        allVideoRows,
        activeExamRows,
        progressRows,
        prereqRows,
        cgRows,
        userAttemptRows,
      ] = await Promise.all([
        prisma.subject.findMany({
          where: { deletedAt: null },
          orderBy: { order: "asc" },
          take: 100,
        }),
        prisma.topic.findMany({
          where: { deletedAt: null },
          orderBy: { order: "asc" },
          take: 500,
        }),
        prisma.videoLesson.findMany({
          orderBy: { id: "asc" },
          take: 300,
        }),
        prisma.exam.findMany({
          where: {
            deletedAt: null,
            status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
            questionBankPapers: { none: {} },
            OR: [
              { visibility: "PUBLIC" },
              ...(options?.examId && userId
                ? [{ id: options.examId, createdById: userId }]
                : []),
            ],
          },
          select: {
            id: true,
            title: true,
            type: true,
            targetTrack: true,
            subjectId: true,
            videoLessonId: true,
            requireVideoBeforeExam: true,
            minVideoWatchPercent: true,
            startsAt: true,
            endsAt: true,
            categoryRef: { select: { name: true, brandColor: true } },
            subjectRef: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        userId
          ? prisma.userQuestionProgress.findMany({
              where: { userId },
              take: 500,
            })
          : Promise.resolve([]),
        prisma.topicPrerequisite.findMany({ take: 500 }),
        prisma.confusionGroup.findMany({
          include: {
            questions: {
              where: { status: "PUBLISHED", deletedAt: null },
              select: { id: true },
            },
          },
          take: 24,
        }),
        userId
          ? prisma.examAttempt.findMany({
              where: { userId },
              select: {
                id: true,
                examId: true,
                status: true,
                finalScoreCenti: true,
                submittedAt: true,
                startedAt: true,
                exam: {
                  select: {
                    type: true,
                    visibility: true,
                    status: true,
                    endsAt: true,
                    subjectId: true,
                    videoLessonId: true,
                    draftQuestions: {
                      select: {
                        question: {
                          select: {
                            topicId: true,
                            topic: { select: { subjectId: true } },
                          },
                        },
                      },
                      take: 15,
                    },
                  },
                },
              },
              orderBy: { startedAt: "desc" },
              take: 80,
            })
          : Promise.resolve([]),
      ])

      const progressQuestionIds = Array.from(
        new Set(progressRows.map((p) => p.questionId))
      )
      const questionMetaRows =
        progressQuestionIds.length > 0
          ? await prisma.question.findMany({
              where: {
                id: { in: progressQuestionIds },
                status: "PUBLISHED",
                deletedAt: null,
              },
              select: { id: true, topicId: true, status: true },
            })
          : []

      const questions = questionMetaRows as unknown as Question[]
      const allSubjects: Subject[] = allSubjectRows.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        order: s.order,
      }))
      const allTopics: Topic[] = allTopicRows.map((t) => ({
        id: t.id,
        subjectId: t.subjectId,
        parentId: t.parentId,
        name: t.name,
        slug: t.slug,
        description: t.description ?? "",
        order: t.order,
      }))
      const prerequisites: TopicPrerequisite[] = prereqRows.map((p) => ({
        topicId: p.topicId,
        prerequisiteId: p.prerequisiteId,
      }))
      const allVideos: VideoLesson[] = allVideoRows.map((v) => ({
        id: v.id,
        youtubeVideoId: v.youtubeVideoId,
        title: v.title,
        durationSec: v.durationSec,
        topicId: v.topicId,
      }))
      const categoryColors = await getFallbackCategoryColors(activeExamRows)
      const activeExams: StudyMaterialExamOption[] = activeExamRows.map(
        (e) => ({
          id: e.id,
          title: e.title,
          type: e.type,
          categoryName: e.categoryRef?.name ?? e.targetTrack,
          categoryColor: e.categoryRef?.brandColor ?? categoryColors.get(e.targetTrack) ?? null,
          subjectId: e.subjectId ?? null,
          subjectName: e.subjectRef?.name ?? null,
          videoLessonId: e.videoLessonId ?? null,
          requireVideoBeforeExam: e.requireVideoBeforeExam,
          minVideoWatchPercent: e.minVideoWatchPercent,
          startsAtMs: e.startsAt ? e.startsAt.getTime() : null,
          endsAtMs: e.endsAt ? e.endsAt.getTime() : null,
        })
      )
      const confusionGroups: ConfusionGroup[] = cgRows.map((cg) => ({
        id: cg.id,
        title: cg.title,
        comparisonNote: cg.comparisonNote,
        questionIds: cg.questions.map((q) => q.id),
      }))

      const progressMap: Record<string, UserQuestionProgress> = {}
      for (const p of progressRows) {
        progressMap[p.questionId] = {
          questionId: p.questionId,
          schedulerVersion: p.schedulerVersion,
          repetitions: p.repetitions,
          intervalDays: p.intervalDays,
          easeFactor: p.easeFactor,
          stability: p.stability,
          difficulty: p.difficulty,
          mistakeCount: p.mistakeCount,
          isBookmarked: p.isBookmarked,
          personalNote: p.personalNote ?? "",
          nextReviewAtMs: p.nextReviewAt.getTime(),
          lastReviewedAtMs: p.lastReviewedAt ? p.lastReviewedAt.getTime() : null,
        }
      }

      const built = buildStudyMaterialsGraph({
        allSubjects,
        allTopics,
        allVideos,
        activeExams,
        prerequisites,
        confusionGroups,
        questions,
        progressMap,
        options,
      })

      const allVideoIds = Array.from(
        new Set([
          ...built.videos.map((v) => v.id),
          ...built.videoItems.map((v) => v.id),
        ])
      )
      const videoProgress = userId
        ? await getVideoProgressMapForUser(userId, allVideoIds)
        : {}

      const attemptSources: StudyAttemptSource[] = userAttemptRows.map((a) => {
        const topicSet = new Set<string>()
        const subSet = new Set<string>()
        for (const dq of a.exam.draftQuestions) {
          topicSet.add(dq.question.topicId)
          if (dq.question.topic?.subjectId) {
            subSet.add(dq.question.topic.subjectId)
          }
        }
        return {
          id: a.id,
          examId: a.examId,
          status: a.status,
          finalScoreCenti: a.finalScoreCenti,
          submittedAtMs: a.submittedAt ? a.submittedAt.getTime() : null,
          startedAtMs: a.startedAt.getTime(),
          examType: a.exam.type,
          examVisibility: a.exam.visibility,
          examStatus: a.exam.status,
          examEndsAtMs: a.exam.endsAt ? a.exam.endsAt.getTime() : null,
          examSubjectId: a.exam.subjectId ?? null,
          examVideoLessonId: a.exam.videoLessonId ?? null,
          questionTopicIds: Array.from(topicSet),
          questionSubjectIds: Array.from(subSet),
        }
      })

      const aggregated = aggregateStudyMaterialAttempts({
        attempts: attemptSources,
        allTopics,
        allVideos,
        videoItems: built.videoItems,
        videoProgress,
        examIdFilter: options?.examId?.trim() || undefined,
        subjectIdFilter: options?.subjectId?.trim() || undefined,
      })

      return {
        ...built,
        videoProgress,
        ...aggregated,
      }
    },
  },

  exams: {
    async list(
      userId: string | null,
      filters?: {
        track?: string | null
        type?: string | null
        q?: string | null
        limit?: number
      }
    ): Promise<Exam[]> {
      const normalizedTrack = filters?.track?.trim().toUpperCase()
      const trackFilter =
        normalizedTrack && normalizedTrack !== "ALL" ? normalizedTrack : null
      const normalizedType = filters?.type?.trim().toUpperCase() ?? null
      const searchTerm = filters?.q?.trim().slice(0, 80) || null
      const takeLimit = Math.min(Math.max(Math.trunc(filters?.limit ?? 24), 1), 60)

      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const subjectMap = new Map(state.subjects.map((s) => [s.id, s.name]))
        const topicSubjectMap = new Map(
          state.topics.map((t) => [t.id, t.subjectId])
        )
        let exams = state.exams.filter(
          (e) =>
            e.status === "PUBLISHED" &&
            (e.visibility === "PUBLIC" || (userId && e.ownerId === userId))
        )
        if (trackFilter) {
          exams = exams.filter(
            (e) =>
              e.targetTrack === trackFilter ||
              (e.categoryCode ?? "").toUpperCase() === trackFilter
          )
        }
        if (normalizedType) {
          exams = exams.filter((e) => e.type === normalizedType)
        }
        if (searchTerm) {
          const needle = searchTerm.toLowerCase()
          exams = exams.filter(
            (e) =>
              e.title.toLowerCase().includes(needle) ||
              e.type.toLowerCase().includes(needle) ||
              (e.categoryName ?? "").toLowerCase().includes(needle)
          )
        }
        const sliced = exams.slice(0, takeLimit)
        const nowMs = Date.now()
        const videoIds = sliced
          .map((e) => e.videoLessonId)
          .filter((id): id is string => Boolean(id))
        const progressMap =
          userId && videoIds.length > 0
            ? await getVideoProgressMapForUser(userId, videoIds)
            : {}
        const slicedIdSet = new Set(sliced.map((e) => e.id))
        const userAttemptMap = userId
          ? summarizeUserAttemptsForExams(
              sliced.map((e) => ({
                id: e.id,
                type: e.type,
                status: e.status,
                endsAtMs: e.endsAtMs ?? null,
                cutoffMarkCenti: e.cutoffMarkCenti ?? null,
              })),
              state.attempts
                .filter(
                  (a) =>
                    a.userId === userId &&
                    !a.challengeId &&
                    slicedIdSet.has(a.examId)
                )
                .map((a) => ({
                  id: a.id,
                  examId: a.examId,
                  status: a.status,
                  expiresAtMs: a.expiresAtMs,
                  submittedAtMs: a.submittedAtMs ?? null,
                  startedAtMs: a.startedAtMs,
                  finalScoreCenti: a.finalScoreCenti,
                  totalCorrect: a.totalCorrect,
                  totalWrong: a.totalWrong,
                  totalSkipped: a.totalSkipped,
                })),
              nowMs
            )
          : new Map<string, ExamUserAttemptSummary>()
        return sliced.map((e) => {
          const vidSet = new Set<string>()
          if (e.videoLessonId) vidSet.add(e.videoLessonId)
          if (e.subjectId) {
            for (const v of state.videos) {
              if (v.topicId && topicSubjectMap.get(v.topicId) === e.subjectId) {
                vidSet.add(v.id)
              }
            }
          }
          return {
            ...e,
            categoryColor: getHubState().categories.find((category) => category.id === e.categoryId || category.code === (e.categoryCode ?? e.targetTrack))?.brandColor ?? null,
            subjectId: e.subjectId ?? null,
            subjectName: e.subjectId
              ? (e.subjectName ?? subjectMap.get(e.subjectId) ?? null)
              : null,
            videoWatchedPercent: e.videoLessonId
              ? (progressMap[e.videoLessonId]?.watchPercent ?? 0)
              : null,
            studyMaterialVideoCount: vidSet.size,
            userAttempt: userAttemptMap.get(e.id) ?? null,
          }
        })
      }

      const VALID_TRACKS = new Set<Exam["targetTrack"]>([
        "BCS",
        "BANK",
        "PRIMARY",
        "NTRCA",
        "GENERAL",
      ])
      const VALID_TYPES = new Set<Exam["type"]>([
        "PRACTICE",
        "LIVE_MODEL_TEST",
        "FIX_IT_CUSTOM",
        "FRIEND_CHALLENGE",
        "MICRO_DRILL",
      ])

      const andConditions: Record<string, unknown>[] = [
        {
          OR: [
            { visibility: "PUBLIC" },
            ...(userId ? [{ createdById: userId }] : []),
          ],
        },
      ]

      if (trackFilter) {
        if (VALID_TRACKS.has(trackFilter as Exam["targetTrack"])) {
          andConditions.push({
            OR: [
              { targetTrack: trackFilter as Exam["targetTrack"] },
              { categoryRef: { code: trackFilter } },
            ],
          })
        } else {
          andConditions.push({
            categoryRef: {
              OR: [
                { code: trackFilter },
                { name: { contains: filters?.track?.trim() ?? "" } },
              ],
            },
          })
        }
      }

      if (normalizedType && VALID_TYPES.has(normalizedType as Exam["type"])) {
        andConditions.push({ type: normalizedType as Exam["type"] })
      }

      if (searchTerm) {
        andConditions.push({
          OR: [
            { title: { contains: searchTerm } },
            { categoryRef: { name: { contains: searchTerm } } },
          ],
        })
      }

      const runQuery = async () => {
        const rows = await prisma.exam.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            questionBankPapers: { none: {} },
            AND: andConditions,
          },
          include: {
            categoryRef: { select: { id: true, code: true, name: true, brandColor: true } },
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
            _count: {
              select: { draftQuestions: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: takeLimit,
        })

        const categoryColors = await getFallbackCategoryColors(rows)
        const subjectIds = Array.from(
          new Set(
            rows
              .map((e) => e.subjectId)
              .filter((id): id is string => Boolean(id))
          )
        )
        const directVideoIds = Array.from(
          new Set(
            rows
              .map((e) => e.videoLessonId)
              .filter((id): id is string => Boolean(id))
          )
        )

        const examIds = rows.map((e) => e.id)
        const [subjectVideos, videoProgressMap, attemptRows] = await Promise.all([
          subjectIds.length > 0
            ? prisma.videoLesson.findMany({
                where: {
                  topic: { subjectId: { in: subjectIds }, deletedAt: null },
                },
                select: { id: true, topic: { select: { subjectId: true } } },
              })
            : Promise.resolve([]),
          userId && directVideoIds.length > 0
            ? getVideoProgressMapForUser(userId, directVideoIds)
            : Promise.resolve({} as Record<string, UserVideoProgressSummary>),
          userId && examIds.length > 0
            ? prisma.examAttempt.findMany({
                where: {
                  userId,
                  examId: { in: examIds },
                  challengeId: null,
                },
                select: {
                  id: true,
                  examId: true,
                  status: true,
                  expiresAt: true,
                  submittedAt: true,
                  startedAt: true,
                  finalScoreCenti: true,
                  totalCorrect: true,
                  totalWrong: true,
                  totalSkipped: true,
                },
              })
            : Promise.resolve([]),
        ])

        const userAttemptMap = userId
          ? summarizeUserAttemptsForExams(
              rows.map((e) => ({
                id: e.id,
                type: e.type,
                status: e.status,
                endsAtMs: e.endsAt ? e.endsAt.getTime() : null,
                cutoffMarkCenti: e.cutoffMarkCenti ?? null,
              })),
              attemptRows.map((a) => ({
                id: a.id,
                examId: a.examId,
                status: a.status,
                expiresAtMs: a.expiresAt.getTime(),
                submittedAtMs: a.submittedAt ? a.submittedAt.getTime() : null,
                startedAtMs: a.startedAt.getTime(),
                finalScoreCenti: a.finalScoreCenti,
                totalCorrect: a.totalCorrect,
                totalWrong: a.totalWrong,
                totalSkipped: a.totalSkipped,
              })),
              Date.now()
            )
          : new Map<string, ExamUserAttemptSummary>()

        const videoIdsBySubject = new Map<string, string[]>()
        for (const sv of subjectVideos) {
          const sId = sv.topic?.subjectId
          if (!sId) continue
          const list = videoIdsBySubject.get(sId) ?? []
          list.push(sv.id)
          videoIdsBySubject.set(sId, list)
        }

        return rows.map((e) => {
          const vidSet = new Set<string>()
          if (e.videoLessonId) vidSet.add(e.videoLessonId)
          if (e.subjectId) {
            for (const vidId of videoIdsBySubject.get(e.subjectId) ?? []) {
              vidSet.add(vidId)
            }
          }
          return {
            id: e.id,
            title: e.title,
            slug: e.slug,
            type: e.type,
            targetTrack: e.targetTrack,
            categoryId: e.categoryId,
            categoryCode: e.categoryRef?.code ?? e.targetTrack,
            categoryName: e.categoryRef?.name ?? e.targetTrack,
            categoryColor: e.categoryRef?.brandColor ?? categoryColors.get(e.targetTrack) ?? null,
            subjectId: e.subjectId ?? null,
            subjectName: e.subjectRef?.name ?? null,
            visibility: e.visibility,
            ownerId: e.createdById,
            status: e.status,
            latestVersion: e.latestVersion,
            durationMin: e.durationMin,
            marksPerCorrectCenti: e.marksPerCorrectCenti,
            negativeMarkCenti: e.negativeMarkCenti,
            cutoffMarkCenti: e.cutoffMarkCenti ?? null,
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
            videoWatchedPercent:
              userId && e.videoLessonId
                ? (videoProgressMap[e.videoLessonId]?.watchPercent ?? 0)
                : null,
            studyMaterialVideoCount: vidSet.size,
            requireVideoBeforeExam: e.requireVideoBeforeExam,
            minVideoWatchPercent: e.minVideoWatchPercent,
            questionCount: e.questionCount || e._count.draftQuestions,
            userAttempt: userAttemptMap.get(e.id) ?? null,
            questionIds: [],
          }
        })
      }

      if (!searchTerm && !userId) {
        return getOrSetCache(
          `exams:pub:${trackFilter ?? "ALL"}:${normalizedType ?? "ALL"}:${takeLimit}`,
          45,
          runQuery
        )
      }

      return runQuery()
    },

    async listPaginated(
      userId: string | null,
      filters?: {
        track?: string | null
        type?: string | null
        tab?: string | null
        attemptStatus?: string | null
        q?: string | null
        page?: number
        pageSize?: number
      }
    ): Promise<{
      exams: Exam[]
      total: number
      page: number
      pageSize: number
      counts: {
        live: number
        upcoming: number
        all: number
        attempted: number
        unattempted: number
      }
    }> {
      const normalizedTrack = filters?.track?.trim().toUpperCase()
      const trackFilter =
        normalizedTrack && normalizedTrack !== "ALL" ? normalizedTrack : null
      const normalizedType = filters?.type?.trim().toUpperCase() ?? null
      const normalizedTab = (filters?.tab ?? "ALL").trim().toUpperCase()
      const rawAttemptStatus = (filters?.attemptStatus ?? "ALL")
        .trim()
        .toUpperCase()
      const normalizedAttemptStatus: "ALL" | "ATTEMPTED" | "UNATTEMPTED" =
        rawAttemptStatus === "ATTEMPTED" || rawAttemptStatus === "UNATTEMPTED"
          ? rawAttemptStatus
          : "ALL"
      const searchTerm = filters?.q?.trim().slice(0, 80) || null
      const page = Math.max(1, Math.trunc(filters?.page ?? 1))
      const pageSize = Math.min(Math.max(Math.trunc(filters?.pageSize ?? 8), 1), 60)
      const skip = (page - 1) * pageSize
      const now = new Date()

      if (isMemoryTestMode()) {
        const all = await this.list(userId, {
          track: trackFilter,
          type: normalizedType,
          q: searchTerm,
          limit: 60,
        })
        const nowMs = now.getTime()
        const upcoming = all.filter(
          (e) => typeof e.startsAtMs === "number" && e.startsAtMs > nowMs
        )
        const live = all.filter((e) =>
          isLiveExamActiveInMemory(e, userId, nowMs)
        )
        const tabScoped =
          normalizedTab === "LIVE"
            ? live
            : normalizedTab === "UPCOMING"
              ? upcoming
              : all
        const attemptedList = tabScoped.filter((e) => Boolean(e.userAttempt))
        const unattemptedList = tabScoped.filter((e) => !e.userAttempt)
        const scoped =
          normalizedAttemptStatus === "ATTEMPTED"
            ? attemptedList
            : normalizedAttemptStatus === "UNATTEMPTED"
              ? unattemptedList
              : tabScoped
        return {
          exams: scoped.slice(skip, skip + pageSize),
          total: scoped.length,
          page,
          pageSize,
          counts: {
            live: live.length,
            upcoming: upcoming.length,
            all: all.length,
            attempted: attemptedList.length,
            unattempted: unattemptedList.length,
          },
        }
      }

      const VALID_TRACKS = new Set<Exam["targetTrack"]>([
        "BCS",
        "BANK",
        "PRIMARY",
        "NTRCA",
        "GENERAL",
      ])
      const VALID_TYPES = new Set<Exam["type"]>([
        "PRACTICE",
        "LIVE_MODEL_TEST",
        "FIX_IT_CUSTOM",
        "FRIEND_CHALLENGE",
        "MICRO_DRILL",
      ])

      const baseAnd: Record<string, unknown>[] = [
        {
          OR: [
            { visibility: "PUBLIC" },
            ...(userId ? [{ createdById: userId }] : []),
          ],
        },
      ]

      if (trackFilter) {
        if (VALID_TRACKS.has(trackFilter as Exam["targetTrack"])) {
          baseAnd.push({
            OR: [
              { targetTrack: trackFilter as Exam["targetTrack"] },
              { categoryRef: { code: trackFilter } },
            ],
          })
        } else {
          baseAnd.push({
            categoryRef: {
              OR: [
                { code: trackFilter },
                { name: { contains: filters?.track?.trim() ?? "" } },
              ],
            },
          })
        }
      }

      if (normalizedType && VALID_TYPES.has(normalizedType as Exam["type"])) {
        baseAnd.push({ type: normalizedType as Exam["type"] })
      }

      if (searchTerm) {
        baseAnd.push({
          OR: [
            { title: { contains: searchTerm } },
            { categoryRef: { name: { contains: searchTerm } } },
          ],
        })
      }

      const baseWhere = {
        status: { in: ACTIVE_CATALOG_EXAM_STATUSES },
        deletedAt: null,
        questionBankPapers: { none: {} },
        AND: baseAnd,
      }

      const liveWhere = {
        ...baseWhere,
        AND: [
          ...baseAnd,
          { type: "LIVE_MODEL_TEST" as const },
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      }

      const upcomingWhere = {
        ...baseWhere,
        AND: [...baseAnd, { startsAt: { gt: now } }],
      }

      const activeWhere =
        normalizedTab === "LIVE"
          ? liveWhere
          : normalizedTab === "UPCOMING"
            ? upcomingWhere
            : baseWhere

      const userAttemptWhere = userId
        ? {
            userId,
            challengeId: null,
            OR: [
              { status: { not: "IN_PROGRESS" as const } },
              { expiresAt: { gt: now } },
            ],
          }
        : null

      const attemptedTabWhere = userAttemptWhere
        ? {
            ...activeWhere,
            AND: [
              ...activeWhere.AND,
              { attempts: { some: userAttemptWhere } },
            ],
          }
        : null

      const unattemptedTabWhere = userAttemptWhere
        ? {
            ...activeWhere,
            AND: [
              ...activeWhere.AND,
              { attempts: { none: userAttemptWhere } },
            ],
          }
        : null

      const queryWhere =
        normalizedAttemptStatus === "ATTEMPTED" && attemptedTabWhere
          ? attemptedTabWhere
          : normalizedAttemptStatus === "UNATTEMPTED" && unattemptedTabWhere
            ? unattemptedTabWhere
            : activeWhere

      const [rows, allCount, liveCount, upcomingCount, attemptedCount] =
        await Promise.all([
          prisma.exam.findMany({
            where: queryWhere,
            include: {
              categoryRef: {
                select: { id: true, code: true, name: true, brandColor: true },
              },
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
              _count: {
                select: { draftQuestions: true },
              },
            },
            orderBy: { createdAt: "desc" },
            skip,
            take: pageSize,
          }),
          prisma.exam.count({ where: baseWhere }),
          prisma.exam.count({ where: liveWhere }),
          prisma.exam.count({ where: upcomingWhere }),
          attemptedTabWhere
            ? prisma.exam.count({ where: attemptedTabWhere })
            : Promise.resolve(0),
        ])

      const categoryColors = await getFallbackCategoryColors(rows)
      const tabTotal =
        normalizedTab === "LIVE"
          ? liveCount
          : normalizedTab === "UPCOMING"
            ? upcomingCount
            : allCount
      const unattemptedCount = Math.max(0, tabTotal - attemptedCount)
      const total =
        normalizedAttemptStatus === "ATTEMPTED" && userId
          ? attemptedCount
          : normalizedAttemptStatus === "UNATTEMPTED" && userId
            ? unattemptedCount
            : tabTotal

      const subjectIds = Array.from(
        new Set(
          rows.map((e) => e.subjectId).filter((id): id is string => Boolean(id))
        )
      )
      const directVideoIds = Array.from(
        new Set(
          rows
            .map((e) => e.videoLessonId)
            .filter((id): id is string => Boolean(id))
        )
      )
      const pageExamIds = rows.map((e) => e.id)

      const [subjectVideos, videoProgressMap, attemptRows] = await Promise.all([
        subjectIds.length > 0
          ? prisma.videoLesson.findMany({
              where: {
                topic: { subjectId: { in: subjectIds }, deletedAt: null },
              },
              select: { id: true, topic: { select: { subjectId: true } } },
            })
          : Promise.resolve([]),
        userId && directVideoIds.length > 0
          ? getVideoProgressMapForUser(userId, directVideoIds)
          : Promise.resolve({} as Record<string, UserVideoProgressSummary>),
        userId && pageExamIds.length > 0
          ? prisma.examAttempt.findMany({
              where: {
                userId,
                examId: { in: pageExamIds },
                challengeId: null,
              },
              select: {
                id: true,
                examId: true,
                status: true,
                expiresAt: true,
                submittedAt: true,
                startedAt: true,
                finalScoreCenti: true,
                totalCorrect: true,
                totalWrong: true,
                totalSkipped: true,
              },
            })
          : Promise.resolve([]),
      ])

      const userAttemptMap = userId
        ? summarizeUserAttemptsForExams(
            rows.map((e) => ({
              id: e.id,
              type: e.type,
              status: e.status,
              endsAtMs: e.endsAt ? e.endsAt.getTime() : null,
              cutoffMarkCenti: e.cutoffMarkCenti ?? null,
            })),
            attemptRows.map((a) => ({
              id: a.id,
              examId: a.examId,
              status: a.status,
              expiresAtMs: a.expiresAt.getTime(),
              submittedAtMs: a.submittedAt ? a.submittedAt.getTime() : null,
              startedAtMs: a.startedAt.getTime(),
              finalScoreCenti: a.finalScoreCenti,
              totalCorrect: a.totalCorrect,
              totalWrong: a.totalWrong,
              totalSkipped: a.totalSkipped,
            })),
            now.getTime()
          )
        : new Map<string, ExamUserAttemptSummary>()

      const videoIdsBySubject = new Map<string, string[]>()
      for (const sv of subjectVideos) {
        const sId = sv.topic?.subjectId
        if (!sId) continue
        const list = videoIdsBySubject.get(sId) ?? []
        list.push(sv.id)
        videoIdsBySubject.set(sId, list)
      }

      return {
        exams: rows.map((e) => {
          const vidSet = new Set<string>()
          if (e.videoLessonId) vidSet.add(e.videoLessonId)
          if (e.subjectId) {
            for (const vidId of videoIdsBySubject.get(e.subjectId) ?? []) {
              vidSet.add(vidId)
            }
          }
          return {
            id: e.id,
            title: e.title,
            slug: e.slug,
            type: e.type,
            targetTrack: e.targetTrack,
            categoryId: e.categoryId,
            categoryCode: e.categoryRef?.code ?? e.targetTrack,
            categoryName: e.categoryRef?.name ?? e.targetTrack,
            categoryColor: e.categoryRef?.brandColor ?? categoryColors.get(e.targetTrack) ?? null,
            subjectId: e.subjectId ?? null,
            subjectName: e.subjectRef?.name ?? null,
            visibility: e.visibility,
            ownerId: e.createdById,
            status: e.status,
            latestVersion: e.latestVersion,
            durationMin: e.durationMin,
            marksPerCorrectCenti: e.marksPerCorrectCenti,
            negativeMarkCenti: e.negativeMarkCenti,
            cutoffMarkCenti: e.cutoffMarkCenti ?? null,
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
            videoWatchedPercent:
              userId && e.videoLessonId
                ? (videoProgressMap[e.videoLessonId]?.watchPercent ?? 0)
                : null,
            studyMaterialVideoCount: vidSet.size,
            requireVideoBeforeExam: e.requireVideoBeforeExam,
            minVideoWatchPercent: e.minVideoWatchPercent,
            questionCount: e.questionCount || e._count.draftQuestions,
            userAttempt: userAttemptMap.get(e.id) ?? null,
            questionIds: [],
          }
        }),
        total,
        page,
        pageSize,
        counts: {
          live: liveCount,
          upcoming: upcomingCount,
          all: allCount,
          attempted: attemptedCount,
          unattempted: unattemptedCount,
        },
      }
    },

    async createCustom(
      userId: string,
      input: {
        mode: "FIX_IT_CUSTOM" | "MICRO_DRILL" | "CUSTOM_PRACTICE"
        maxQuestions: number
        subjectId?: string
        topicId?: string
        difficulty?: number
        title?: string
        durationMin?: number
        videoLessonId?: string
        requireVideoBeforeExam?: boolean
        minVideoWatchPercent?: number
        preferredQuestionIds?: string[]
      }
    ): Promise<Exam | null> {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const progressMap = getUserProgressMap(userId)
        const published = state.questions.filter((q) => q.status === "PUBLISHED")

        let questionIds: string[] = []
        let title = ""
        let examType: Exam["type"] = "PRACTICE"

        if (input.mode === "CUSTOM_PRACTICE") {
          let pool = published
          if (input.topicId) {
            const byTopic = pool.filter((q) => q.topicId === input.topicId)
            if (byTopic.length > 0) pool = byTopic
          } else if (input.subjectId) {
            const topicIds = new Set(
              state.topics
                .filter((t) => t.subjectId === input.subjectId)
                .map((t) => t.id)
            )
            const bySubject = pool.filter((q) => topicIds.has(q.topicId))
            if (bySubject.length > 0) pool = bySubject
          }
          if (input.difficulty) {
            const byDiff = pool.filter((q) => q.difficulty === input.difficulty)
            if (byDiff.length > 0) pool = byDiff
          }
          questionIds = pool.slice(0, input.maxQuestions).map((q) => q.id)
          title =
            input.title ?? `Custom Practice Session (${questionIds.length} Qs)`
          examType = "PRACTICE"
        } else if (input.mode === "FIX_IT_CUSTOM") {
          let pool = published
          if (input.subjectId) {
            const topicIds = new Set(
              state.topics
                .filter((t) => t.subjectId === input.subjectId)
                .map((t) => t.id)
            )
            const bySub = pool.filter((q) => topicIds.has(q.topicId))
            if (bySub.length > 0) pool = bySub
          }
          const validIds = new Set(pool.map((q) => q.id))
          const preferred = (input.preferredQuestionIds ?? []).filter((id) =>
            validIds.has(id)
          )
          questionIds =
            preferred.length > 0
              ? preferred.slice(0, input.maxQuestions)
              : selectFixItQuestionIds(progressMap, pool, input.maxQuestions)
          title =
            input.title ?? `Fix-It Weak-Area Drill (${questionIds.length} Qs)`
          examType = "FIX_IT_CUSTOM"
        } else {
          questionIds = selectDueMicroDrillIds(
            progressMap,
            published,
            Date.now(),
            input.maxQuestions
          )
          title = `FSRS Due Micro-Drill (${questionIds.length} Qs)`
          examType = "MICRO_DRILL"
        }

        if (questionIds.length === 0) return null

        const attachedVideo = input.videoLessonId
          ? (state.videos.find((v) => v.id === input.videoLessonId) ?? null)
          : null
        const resolvedTopic = input.topicId
          ? (state.topics.find((t) => t.id === input.topicId) ?? null)
          : attachedVideo?.topicId
            ? (state.topics.find((t) => t.id === attachedVideo.topicId) ?? null)
            : null
        const resolvedSubjectId =
          input.subjectId ?? resolvedTopic?.subjectId ?? null

        const exam: Exam = {
          id: `exam_${randomUUID().slice(0, 12)}`,
          title,
          slug: null,
          type: examType,
          targetTrack: "BCS",
          subjectId: resolvedSubjectId,
          visibility: "PRIVATE",
          ownerId: userId,
          status: "PUBLISHED",
          latestVersion: 1,
          durationMin: input.durationMin ?? Math.max(5, questionIds.length * 2),
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 50,
          shuffleQuestions: true,
          shuffleOptions: true,
          videoLessonId: attachedVideo?.id ?? null,
          videoLesson: attachedVideo,
          requireVideoBeforeExam: Boolean(
            attachedVideo && input.requireVideoBeforeExam
          ),
          minVideoWatchPercent: input.minVideoWatchPercent ?? 80,
          questionIds,
        }
        state.exams.unshift(exam)
        return exam
      }

      let questionIds: string[] = []
      let title = ""
      let examType: Exam["type"] = "PRACTICE"

      if (input.mode === "CUSTOM_PRACTICE") {
        let pool = await loadPrismaQuestionsWithOptions({
          topicId: input.topicId,
          subjectId: input.subjectId,
          difficulty: input.difficulty,
          limit: Math.max(input.maxQuestions * 2, 50),
        })
        if (pool.length === 0) {
          pool = await loadPrismaQuestionsWithOptions({
            limit: Math.max(input.maxQuestions * 2, 50),
          })
        }
        questionIds = pool.slice(0, input.maxQuestions).map((q) => q.id)
        title =
          input.title ?? `Custom Practice Session (${questionIds.length} Qs)`
        examType = "PRACTICE"
      } else {
        const [preferredPool, candidateQuestions, progressRows] =
          await Promise.all([
            input.preferredQuestionIds && input.preferredQuestionIds.length > 0
              ? loadPrismaQuestionsWithOptions({
                  ids: input.preferredQuestionIds,
                })
              : Promise.resolve([]),
            loadPrismaQuestionsWithOptions({
              subjectId: input.subjectId,
              limit: Math.max(input.maxQuestions * 6, 200),
            }),
            prisma.userQuestionProgress.findMany({
              where: { userId },
              orderBy: { mistakeCount: "desc" },
              take: 250,
            }),
          ])
        const mergedCandidates = [
          ...preferredPool,
          ...candidateQuestions.filter(
            (q) => !preferredPool.some((p) => p.id === q.id)
          ),
        ]
        if (mergedCandidates.length === 0) return null

        const progressMap: Record<string, UserQuestionProgress> = {}
        for (const p of progressRows) {
          progressMap[p.questionId] = {
            questionId: p.questionId,
            schedulerVersion: p.schedulerVersion,
            repetitions: p.repetitions,
            intervalDays: p.intervalDays,
            easeFactor: p.easeFactor,
            stability: p.stability,
            difficulty: p.difficulty,
            mistakeCount: p.mistakeCount,
            isBookmarked: p.isBookmarked,
            personalNote: p.personalNote ?? "",
            nextReviewAtMs: p.nextReviewAt.getTime(),
            lastReviewedAtMs: p.lastReviewedAt
              ? p.lastReviewedAt.getTime()
              : null,
          }
        }

        if (input.mode === "FIX_IT_CUSTOM") {
          const candidateIdSet = new Set(mergedCandidates.map((q) => q.id))
          const preferred = (input.preferredQuestionIds ?? []).filter((id) =>
            candidateIdSet.has(id)
          )
          questionIds =
            preferred.length > 0
              ? preferred.slice(0, input.maxQuestions)
              : selectFixItQuestionIds(
                  progressMap,
                  mergedCandidates,
                  input.maxQuestions
                )
          title =
            input.title ?? `Fix-It Weak-Area Drill (${questionIds.length} Qs)`
          examType = "FIX_IT_CUSTOM"
        } else {
          questionIds = selectDueMicroDrillIds(
            progressMap,
            mergedCandidates,
            Date.now(),
            input.maxQuestions
          )
          title = `FSRS Due Micro-Drill (${questionIds.length} Qs)`
          examType = "MICRO_DRILL"
        }
      }

      if (questionIds.length === 0) return null

      const durationMin =
        input.durationMin ?? Math.max(5, questionIds.length * 2)
      const slug = `custom-${randomUUID().slice(0, 12)}`

      const [validVideo, topicForSubject] = await Promise.all([
        input.videoLessonId
          ? prisma.videoLesson.findUnique({
              where: { id: input.videoLessonId },
              select: {
                id: true,
                youtubeVideoId: true,
                title: true,
                durationSec: true,
                topicId: true,
                topic: { select: { subjectId: true } },
              },
            })
          : Promise.resolve(null),
        !input.subjectId && input.topicId
          ? prisma.topic.findUnique({
              where: { id: input.topicId },
              select: { subjectId: true },
            })
          : Promise.resolve(null),
      ])

      const resolvedSubjectId =
        input.subjectId ??
        topicForSubject?.subjectId ??
        validVideo?.topic?.subjectId ??
        null

      const created = await prisma.exam.create({
        data: {
          title,
          slug,
          type: examType,
          targetTrack: "BCS",
          subjectId: resolvedSubjectId,
          visibility: "PRIVATE",
          createdById: userId,
          status: "PUBLISHED",
          latestVersion: 1,
          durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 50,
          shuffleQuestions: true,
          shuffleOptions: true,
          questionCount: questionIds.length,
          videoLessonId: validVideo?.id ?? null,
          requireVideoBeforeExam: Boolean(
            validVideo && input.requireVideoBeforeExam
          ),
          minVideoWatchPercent: input.minVideoWatchPercent ?? 80,
          draftQuestions: {
            create: questionIds.map((qid, idx) => ({
              questionId: qid,
              order: idx + 1,
            })),
          },
        },
        include: { draftQuestions: { orderBy: { order: "asc" } } },
      })

      // Ensure an ExamRevision exists so attempts can link cleanly in MySQL
      const rev = await prisma.examRevision.create({
        data: {
          examId: created.id,
          version: 1,
          title: created.title,
          durationMin: created.durationMin,
          marksPerCorrectCenti: created.marksPerCorrectCenti,
          negativeMarkCenti: created.negativeMarkCenti,
          shuffleQuestions: created.shuffleQuestions,
          shuffleOptions: created.shuffleOptions,
        },
      })

      // Link existing latest QuestionRevisions into ExamRevisionQuestion
      const qRevs = await prisma.questionRevision.findMany({
        where: { questionId: { in: questionIds } },
        orderBy: { version: "desc" },
      })
      const latestRevByQ = new Map<string, string>()
      for (const qr of qRevs) {
        if (!latestRevByQ.has(qr.questionId)) {
          latestRevByQ.set(qr.questionId, qr.id)
        }
      }
      const revItems = questionIds
        .map((qid, idx) => {
          const qrId = latestRevByQ.get(qid)
          return qrId
            ? {
                examRevisionId: rev.id,
                questionRevisionId: qrId,
                position: idx + 1,
              }
            : null
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)

      if (revItems.length > 0) {
        await prisma.examRevisionQuestion.createMany({ data: revItems })
      }

      return {
        id: created.id,
        title: created.title,
        slug: created.slug,
        type: created.type,
        targetTrack: created.targetTrack,
        visibility: created.visibility,
        ownerId: created.createdById,
        status: created.status,
        latestVersion: created.latestVersion,
        durationMin: created.durationMin,
        marksPerCorrectCenti: created.marksPerCorrectCenti,
        negativeMarkCenti: created.negativeMarkCenti,
        shuffleQuestions: created.shuffleQuestions,
        shuffleOptions: created.shuffleOptions,
        videoLessonId: created.videoLessonId ?? null,
        videoLesson: validVideo ?? null,
        requireVideoBeforeExam: created.requireVideoBeforeExam,
        minVideoWatchPercent: created.minVideoWatchPercent,
        questionIds: created.draftQuestions.map((dq) => dq.questionId),
      }
    },
  },

  attempts: {
    async listByUser(userId: string) {
      const nowMs = Date.now()
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const examById = new Map(state.exams.map((e) => [e.id, e]))
        return state.attempts
          .filter((a) => a.userId === userId)
          .map((a) => {
            const exam = examById.get(a.examId)
            const endsAtMs = exam?.endsAtMs ?? null
            const sealed =
              a.status !== "IN_PROGRESS" &&
              isLiveExamResultSealed(
                {
                  type: exam?.type ?? a.examType,
                  status: exam?.status ?? "PUBLISHED",
                  endsAtMs,
                },
                nowMs
              )
            return {
              id: a.id,
              examId: a.examId,
              examTitle: a.examTitle,
              examType: a.examType,
              status: a.status,
              startedAtMs: a.startedAtMs,
              submittedAtMs: a.submittedAtMs,
              durationSec: a.durationSec,
              totalCorrect: sealed ? 0 : a.totalCorrect,
              totalWrong: sealed ? 0 : a.totalWrong,
              totalSkipped: a.totalSkipped,
              finalScoreCenti: sealed ? 0 : a.finalScoreCenti,
              whatIfNoGuessScoreCenti: sealed ? 0 : a.whatIfNoGuessScoreCenti,
              secondThoughtLossCenti: sealed ? 0 : a.secondThoughtLossCenti,
              tabSwitchCount: a.tabSwitchCount,
              resultPublished: !sealed,
              resultReleaseAtMs: endsAtMs,
            }
          })
      }

      const rows = await prisma.examAttempt.findMany({
        where: { userId },
        include: {
          exam: {
            select: { title: true, type: true, status: true, endsAt: true },
          },
        },
        orderBy: { startedAt: "desc" },
        take: 25,
      })

      return rows.map((a) => {
        const endsAtMs = a.exam.endsAt ? a.exam.endsAt.getTime() : null
        const sealed =
          a.status !== "IN_PROGRESS" &&
          isLiveExamResultSealed(
            {
              type: a.exam.type,
              status: a.exam.status,
              endsAtMs,
            },
            nowMs
          )
        return {
          id: a.id,
          examId: a.examId,
          examTitle: a.exam.title,
          examType: a.exam.type,
          status: a.status,
          startedAtMs: a.startedAt.getTime(),
          submittedAtMs: a.submittedAt ? a.submittedAt.getTime() : null,
          durationSec: a.durationSec,
          totalCorrect: sealed ? 0 : a.totalCorrect,
          totalWrong: sealed ? 0 : a.totalWrong,
          totalSkipped: a.totalSkipped,
          finalScoreCenti: sealed ? 0 : a.finalScoreCenti,
          whatIfNoGuessScoreCenti: sealed ? 0 : a.whatIfNoGuessScoreCenti,
          secondThoughtLossCenti: sealed ? 0 : a.secondThoughtLossCenti,
          tabSwitchCount: a.tabSwitchCount,
          resultPublished: !sealed,
          resultReleaseAtMs: endsAtMs,
        }
      })
    },

    async hasActiveInProgress(
      userId: string,
      examId: string,
      challengeId: string | null = null
    ): Promise<boolean> {
      const now = new Date()
      if (isMemoryTestMode()) {
        return getPlatformState().attempts.some(
          (a) =>
            a.userId === userId &&
            a.examId === examId &&
            (a.challengeId ?? null) === (challengeId ?? null) &&
            a.status === "IN_PROGRESS" &&
            a.expiresAtMs > now.getTime()
        )
      }
      const found = await prisma.examAttempt.findFirst({
        where: {
          userId,
          examId,
          challengeId: challengeId ?? null,
          status: "IN_PROGRESS",
          expiresAt: { gt: now },
        },
        select: { id: true },
      })
      return Boolean(found)
    },

    async startForExam(
      userId: string,
      examId: string,
      challengeId: string | null,
      options?: {
        allowArchivePractice?: boolean
        requireArchivedOnly?: boolean
        examMode?: "IN_APP" | "OMR"
      }
    ): Promise<
      | { ok: true; attempt: ExamAttempt; exam: Exam; resumed?: boolean }
      | { ok: false; status: number; code: string; message: string }
    > {
      const allowArchivePractice = options?.allowArchivePractice ?? true
      const requireArchivedOnly = options?.requireArchivedOnly ?? false
      const examMode = options?.examMode === "OMR" ? "OMR" : "IN_APP"
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const exam = state.exams.find(
          (e) =>
            e.id === examId &&
            (e.status === "PUBLISHED" ||
              e.status === "LIVE" ||
              (allowArchivePractice && e.status === "ARCHIVED")) &&
            (e.visibility === "PUBLIC" || e.ownerId === userId)
        )
        if (!exam) {
          return {
            ok: false,
            status: 404,
            code: "EXAM_NOT_FOUND",
            message: "Exam not found.",
          }
        }
        if (requireArchivedOnly && exam.status !== "ARCHIVED") {
          return {
            ok: false,
            status: 400,
            code: "EXAM_NOT_ARCHIVED",
            message: "Only archived exams can be launched in archive practice mode.",
          }
        }
        const isArchivePractice = exam.status === "ARCHIVED"
        const liveWindowConcluded =
          typeof exam.endsAtMs === "number" && exam.endsAtMs <= Date.now()
        const isRanked =
          !isArchivePractice &&
          exam.type === "LIVE_MODEL_TEST" &&
          !liveWindowConcluded

        // Anti-leak & fairness: 1 official ranked submission per user while a windowed Live Exam is running
        if (
          !challengeId &&
          isLiveExamResultSealed({
            type: exam.type,
            status: exam.status,
            endsAtMs: exam.endsAtMs ?? null,
          })
        ) {
          const alreadySubmittedLive = state.attempts.some(
            (a) =>
              a.userId === userId &&
              a.examId === exam.id &&
              !a.challengeId &&
              a.status !== "IN_PROGRESS"
          )
          if (alreadySubmittedLive) {
            return {
              ok: false,
              status: 409,
              code: "LIVE_EXAM_ALREADY_SUBMITTED",
              message:
                "You have already submitted this live exam. Results and answer keys will be published once the live exam closes.",
            }
          }
        }
        if (challengeId) {
          const challenge = state.challenges.find((c) => c.id === challengeId)
          if (!challenge) {
            return {
              ok: false,
              status: 404,
              code: "CHALLENGE_NOT_FOUND",
              message: "Challenge not found.",
            }
          }
          if (
            challenge.status !== "OPEN" ||
            challenge.expiresAtMs <= Date.now()
          ) {
            return {
              ok: false,
              status: 400,
              code: "CHALLENGE_CLOSED",
              message: "This challenge is closed or has expired.",
            }
          }
          if (challenge.examId !== exam.id) {
            return {
              ok: false,
              status: 400,
              code: "CHALLENGE_EXAM_MISMATCH",
              message: "This challenge belongs to a different exam.",
            }
          }
          const isMember =
            challenge.hostId === userId ||
            challenge.participantIds.includes(userId)
          if (!isMember) {
            return {
              ok: false,
              status: 403,
              code: "CHALLENGE_NOT_JOINED",
              message: "You must join this friend challenge before starting.",
            }
          }
          const alreadyCompleted = state.attempts.some(
            (a) =>
              a.challengeId === challengeId &&
              a.userId === userId &&
              a.status !== "IN_PROGRESS"
          )
          if (alreadyCompleted) {
            return {
              ok: false,
              status: 409,
              code: "CHALLENGE_ALREADY_COMPLETED",
              message: "You have already submitted a scored attempt for this challenge.",
            }
          }
        }

        const now = Date.now()
        const seed = (now ^ (userId.length * 2654435761)) >>> 0
        const liveQuestions = buildLiveAttemptQuestions(
          exam,
          state.questions,
          seed
        )
        const effectiveExamMode =
          examMode === "OMR" && exam.supportsOmr !== false ? "OMR" : "IN_APP"
        const extraOmrMin =
          effectiveExamMode === "OMR" ? (exam.omrExtraMin ?? 15) : 0
        const attempt: ExamAttempt = {
          id: `att_${randomUUID().slice(0, 12)}`,
          userId,
          examId: exam.id,
          examTitle: exam.title,
          examType: exam.type,
          examMode: effectiveExamMode,
          examRevisionVersion: exam.latestVersion,
          challengeId,
          isRanked,
          isArchivePractice,
          status: "IN_PROGRESS",
          marksPerCorrectCenti: exam.marksPerCorrectCenti,
          negativeMarkCenti: exam.negativeMarkCenti,
          startedAtMs: now,
          expiresAtMs: now + (exam.durationMin + extraOmrMin) * 60 * 1000,
          submittedAtMs: null,
          durationSec: 0,
          totalCorrect: 0,
          totalWrong: 0,
          totalSkipped: 0,
          finalScoreCenti: 0,
          whatIfNoGuessScoreCenti: 0,
          secondThoughtLossCenti: 0,
          tabSwitchCount: 0,
          liveQuestions,
          gradedQuestions: [],
        }
        state.attempts.unshift(attempt)
        return { ok: true, attempt, exam, resumed: false }
      }

      const allowedStatuses = allowArchivePractice
        ? (["PUBLISHED", "LIVE", "ARCHIVED"] as const)
        : (["PUBLISHED", "LIVE"] as const)

      const dbExam = await prisma.exam.findFirst({
        where: {
          id: examId,
          status: { in: [...allowedStatuses] },
          deletedAt: null,
          OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
        },
        include: {
          draftQuestions: { orderBy: { order: "asc" } },
          revisions: { orderBy: { version: "desc" }, take: 1 },
        },
      })

      if (!dbExam) {
        return {
          ok: false,
          status: 404,
          code: "EXAM_NOT_FOUND",
          message: "Exam not found.",
        }
      }

      if (requireArchivedOnly && dbExam.status !== "ARCHIVED") {
        return {
          ok: false,
          status: 400,
          code: "EXAM_NOT_ARCHIVED",
          message: "Only archived exams can be launched in archive practice mode.",
        }
      }

      const isArchivePractice = dbExam.status === "ARCHIVED"
      const nowMs = Date.now()
      const dbStartsAtMs = dbExam.startsAt ? dbExam.startsAt.getTime() : null
      const dbEndsAtMs = dbExam.endsAt ? dbExam.endsAt.getTime() : null
      if (
        !isArchivePractice &&
        typeof dbStartsAtMs === "number" &&
        dbStartsAtMs > nowMs
      ) {
        return {
          ok: false,
          status: 403,
          code: "EXAM_NOT_STARTED",
          message:
            "This exam has not started yet. Please wait until the scheduled start time.",
        }
      }

      // Block starting practice/archive/custom exams while a live or friend challenge exam is IN_PROGRESS
      const isLiveOrChallengeAttempt =
        Boolean(challengeId) ||
        (!isArchivePractice && dbExam.type === "LIVE_MODEL_TEST")
      if (!isLiveOrChallengeAttempt) {
        const activeLiveAttempt = await prisma.examAttempt.findFirst({
          where: {
            userId,
            status: "IN_PROGRESS",
            expiresAt: { gt: new Date(nowMs) },
            examId: { not: dbExam.id },
            exam: {
              type: { in: ["LIVE_MODEL_TEST", "FRIEND_CHALLENGE"] },
            },
          },
          select: { id: true },
        })
        if (activeLiveAttempt) {
          return {
            ok: false,
            status: 403,
            code: "LIVE_EXAM_IN_PROGRESS",
            message:
              "Practice exams are paused while you have a live or friend challenge exam in progress.",
          }
        }
      }

      const liveWindowConcluded =
        typeof dbEndsAtMs === "number" && dbEndsAtMs <= nowMs
      const isRanked =
        !isArchivePractice &&
        dbExam.type === "LIVE_MODEL_TEST" &&
        !liveWindowConcluded

      if (
        !challengeId &&
        isLiveExamResultSealed({
          type: dbExam.type,
          status: dbExam.status,
          endsAtMs: dbEndsAtMs,
        })
      ) {
        const existingLiveAttempt = await prisma.examAttempt.findFirst({
          where: {
            userId,
            examId: dbExam.id,
            challengeId: null,
            status: { not: "IN_PROGRESS" },
          },
          select: { id: true },
        })
        if (existingLiveAttempt) {
          return {
            ok: false,
            status: 409,
            code: "LIVE_EXAM_ALREADY_SUBMITTED",
            message:
              "You have already submitted this live exam. Results and answer keys will be published once the live exam closes.",
          }
        }
      }

      if (challengeId) {
        const dbChallenge = await prisma.friendChallenge.findUnique({
          where: { id: challengeId },
          include: { participants: { select: { userId: true } } },
        })
        if (!dbChallenge) {
          return {
            ok: false,
            status: 404,
            code: "CHALLENGE_NOT_FOUND",
            message: "Challenge not found.",
          }
        }
        if (
          dbChallenge.status !== "OPEN" ||
          dbChallenge.expiresAt.getTime() <= Date.now()
        ) {
          return {
            ok: false,
            status: 400,
            code: "CHALLENGE_CLOSED",
            message: "This challenge is closed or has expired.",
          }
        }
        if (dbChallenge.examId !== dbExam.id) {
          return {
            ok: false,
            status: 400,
            code: "CHALLENGE_EXAM_MISMATCH",
            message: "This challenge belongs to a different exam.",
          }
        }
        const isMember =
          dbChallenge.hostId === userId ||
          dbChallenge.participants.some((p) => p.userId === userId)
        if (!isMember) {
          return {
            ok: false,
            status: 403,
            code: "CHALLENGE_NOT_JOINED",
            message: "You must join this friend challenge before starting.",
          }
        }
        const existingChallengeAttempt = await prisma.examAttempt.findFirst({
          where: {
            challengeId,
            userId,
            status: { not: "IN_PROGRESS" },
          },
          select: { id: true },
        })
        if (existingChallengeAttempt) {
          return {
            ok: false,
            status: 409,
            code: "CHALLENGE_ALREADY_COMPLETED",
            message:
              "You have already submitted a scored attempt for this challenge.",
          }
        }
      }

      const exam: Exam = {
        id: dbExam.id,
        title: dbExam.title,
        slug: dbExam.slug,
        type: dbExam.type,
        targetTrack: dbExam.targetTrack,
        visibility: dbExam.visibility,
        ownerId: dbExam.createdById,
        status: dbExam.status,
        latestVersion: dbExam.latestVersion,
        durationMin: dbExam.durationMin,
        marksPerCorrectCenti: dbExam.marksPerCorrectCenti,
        negativeMarkCenti: dbExam.negativeMarkCenti,
        shuffleQuestions: dbExam.shuffleQuestions,
        shuffleOptions: dbExam.shuffleOptions,
        questionIds: dbExam.draftQuestions.map((dq) => dq.questionId),
      }

      let revisionId = dbExam.revisions[0]?.id
      if (!revisionId) {
        const rev = await prisma.examRevision.create({
          data: {
            examId: dbExam.id,
            version: Math.max(1, dbExam.latestVersion),
            title: dbExam.title,
            durationMin: dbExam.durationMin,
            marksPerCorrectCenti: dbExam.marksPerCorrectCenti,
            negativeMarkCenti: dbExam.negativeMarkCenti,
            shuffleQuestions: dbExam.shuffleQuestions,
            shuffleOptions: dbExam.shuffleOptions,
          },
        })
        revisionId = rev.id
      }

      // Scoped primary-key lookup: NEVER scan the full questions table!
      const questions = await loadPrismaQuestionsWithOptions({
        ids: exam.questionIds,
      })
      const questionsById = new Map(questions.map((q) => [q.id, q]))
      const orderedQuestions = exam.questionIds
        .map((qid) => questionsById.get(qid))
        .filter((q): q is Question => Boolean(q))

      const now = Date.now()
      const seed = (now ^ (userId.length * 2654435761)) >>> 0
      const freshLiveQuestions = buildLiveAttemptQuestions(
        exam,
        orderedQuestions,
        seed
      )

      const attemptQuestionInclude = {
        questions: {
          orderBy: { position: "asc" as const },
          include: {
            revisionQuestion: {
              select: {
                questionRevision: { select: { questionId: true } },
              },
            },
          },
        },
      }

      const mapDbInProgressAttempt = (
        row: {
          id: string
          startedAt: Date
          expiresAt: Date
          proctoringEvents: unknown
          challengeId: string | null
          examMode?: string | null
          questions?: Array<{
            position: number
            optionOrder: unknown
            selectedOptionKey: string | null
            firstSelectedOptionKey: string | null
            eliminatedOptionKeys: unknown
            confidence: "SURE" | "GUESSED"
            timeSpentSec: number
            changedCount: number
            revisionQuestion: {
              questionRevision: { questionId: string }
            }
          }>
        },
        fallbackLive: ExamAttempt["liveQuestions"]
      ): ExamAttempt => {
        const reconstructed =
          row.questions && row.questions.length > 0
            ? reconstructLiveQuestionsFromRows(row.questions, questionsById)
            : []
        const legacyMeta = row.proctoringEvents as
          | { liveQuestions?: ExamAttempt["liveQuestions"] }
          | null
        const liveQuestions =
          reconstructed.length > 0
            ? reconstructed
            : legacyMeta?.liveQuestions && legacyMeta.liveQuestions.length > 0
              ? legacyMeta.liveQuestions
              : fallbackLive

        return {
          id: row.id,
          userId,
          examId: exam.id,
          examTitle: exam.title,
          examType: exam.type,
          examMode: row.examMode === "OMR" ? "OMR" : "IN_APP",
          examRevisionVersion: exam.latestVersion,
          challengeId: row.challengeId ?? challengeId,
          status: "IN_PROGRESS",
          marksPerCorrectCenti: exam.marksPerCorrectCenti,
          negativeMarkCenti: exam.negativeMarkCenti,
          startedAtMs: row.startedAt.getTime(),
          expiresAtMs: row.expiresAt.getTime(),
          submittedAtMs: null,
          durationSec: 0,
          totalCorrect: 0,
          totalWrong: 0,
          totalSkipped: 0,
          finalScoreCenti: 0,
          whatIfNoGuessScoreCenti: 0,
          secondThoughtLossCenti: 0,
          tabSwitchCount: 0,
          liveQuestions,
          gradedQuestions: [],
        }
      }

      // 1. Idempotently resume an existing active IN_PROGRESS attempt using covering index
      const activeExisting = await prisma.examAttempt.findFirst({
        where: {
          userId,
          examId: dbExam.id,
          challengeId: challengeId ?? null,
          status: "IN_PROGRESS",
          expiresAt: { gt: new Date(now) },
        },
        include: attemptQuestionInclude,
        orderBy: { startedAt: "desc" },
      })

      if (activeExisting) {
        const mapped = mapDbInProgressAttempt(activeExisting, freshLiveQuestions)
        mapped.isRanked = activeExisting.isRanked
        mapped.isArchivePractice = activeExisting.isArchivePractice
        return {
          ok: true,
          attempt: mapped,
          exam,
          resumed: true,
        }
      }

      // 2. Validate optional challengeId before linking
      let validChallengeId: string | null = null
      if (challengeId) {
        const ch = await prisma.friendChallenge.findFirst({
          where: {
            id: challengeId,
            status: "OPEN",
            expiresAt: { gt: new Date(now) },
          },
          select: { id: true },
        })
        if (ch) validChallengeId = ch.id
      }

      // 3. Ensure reusable ExamRevisionQuestion links exist once per exam revision
      const revQByQuestionId = await ensureExamRevisionQuestionsPrisma(
        revisionId,
        orderedQuestions
      )

      // 4. Atomically create lightweight ExamAttempt + compact normalized AttemptQuestion rows
      const activeSlotKey = `${userId}:${dbExam.id}:${validChallengeId ?? "std"}`

      try {
        const created = await prisma.$transaction(async (tx) => {
          await tx.examAttempt.updateMany({
            where: {
              activeSlot: activeSlotKey,
              expiresAt: { lte: new Date(now) },
            },
            data: {
              status: "AUTO_SUBMITTED",
              submittedAt: new Date(now),
              activeSlot: null,
            },
          })

          // Enforce single-attempt rule atomically AFTER auto-submitting any expired attempt
          if (
            !validChallengeId &&
            isLiveExamResultSealed({
              type: dbExam.type,
              status: dbExam.status,
              endsAtMs: dbEndsAtMs,
            })
          ) {
            const alreadyDone = await tx.examAttempt.findFirst({
              where: {
                userId,
                examId: dbExam.id,
                challengeId: null,
                status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
              },
              select: { id: true },
            })
            if (alreadyDone) {
              throw new Error("__LIVE_EXAM_ALREADY_SUBMITTED__")
            }
          }

          // Enforce configured maxAttempts on non-archive standard exams
          if (
            !isArchivePractice &&
            !validChallengeId &&
            typeof dbExam.maxAttempts === "number" &&
            dbExam.maxAttempts > 0
          ) {
            const completedCount = await tx.examAttempt.count({
              where: {
                userId,
                examId: dbExam.id,
                challengeId: null,
                status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
              },
            })
            if (completedCount >= dbExam.maxAttempts) {
              throw new Error("__MAX_ATTEMPTS_REACHED__")
            }
          }

          const latestAttempt = await tx.examAttempt.findFirst({
            where: { userId, examId: dbExam.id },
            orderBy: { attemptNumber: "desc" },
            select: { attemptNumber: true },
          })
          const nextAttemptNumber = (latestAttempt?.attemptNumber ?? 0) + 1

          const effectiveExamMode =
            examMode === "OMR" && dbExam.supportsOmr ? "OMR" : "IN_APP"
          const extraOmrMin =
            effectiveExamMode === "OMR" ? dbExam.omrExtraMin : 0
          const att = await tx.examAttempt.create({
            data: {
              userId,
              examId: dbExam.id,
              examRevisionId: revisionId,
              challengeId: validChallengeId,
              attemptNumber: nextAttemptNumber,
              isRanked,
              isArchivePractice,
              examMode: effectiveExamMode,
              activeSlot: activeSlotKey,
              status: "IN_PROGRESS",
              startedAt: new Date(now),
              expiresAt: new Date(
                now + (dbExam.durationMin + extraOmrMin) * 60 * 1000
              ),
              proctoringEvents: {
                seed,
                schema: "normalized-v1",
              } as unknown as object,
            },
          })

          const attemptQuestionRows = freshLiveQuestions
            .map((lq) => {
              const revisionQuestionId = revQByQuestionId.get(lq.questionId)
              if (!revisionQuestionId) return null
              return {
                attemptId: att.id,
                revisionQuestionId,
                position: lq.position,
                optionOrder: lq.optionOrder.map((o) => o.optionKey),
                confidence: "SURE" as const,
              }
            })
            .filter((r): r is NonNullable<typeof r> => r !== null)

          if (attemptQuestionRows.length > 0) {
            await tx.attemptQuestion.createMany({
              data: attemptQuestionRows,
              skipDuplicates: true,
            })
          }

          return att
        })

        const mapped = mapDbInProgressAttempt(created, freshLiveQuestions)
        mapped.isRanked = isRanked
        mapped.isArchivePractice = isArchivePractice
        return {
          ok: true,
          attempt: mapped,
          exam,
          resumed: false,
        }
      } catch (err) {
        if (err instanceof Error) {
          if (err.message === "__LIVE_EXAM_ALREADY_SUBMITTED__") {
            return {
              ok: false,
              status: 409,
              code: "LIVE_EXAM_ALREADY_SUBMITTED",
              message:
                "You have already completed this live model test. Results and solutions will unlock once the live window closes.",
            }
          }
          if (err.message === "__MAX_ATTEMPTS_REACHED__") {
            return {
              ok: false,
              status: 409,
              code: "MAX_ATTEMPTS_REACHED",
              message:
                "You have reached the maximum allowed attempts for this exam.",
            }
          }
        }
        const prismaErr = err as { code?: string }
        if (prismaErr?.code === "P2002") {
          const raced = await prisma.examAttempt.findFirst({
            where: {
              userId,
              examId: dbExam.id,
              challengeId: validChallengeId,
              status: "IN_PROGRESS",
            },
            include: attemptQuestionInclude,
            orderBy: { startedAt: "desc" },
          })
          if (raced) {
            const mapped = mapDbInProgressAttempt(raced, freshLiveQuestions)
            mapped.isRanked = raced.isRanked
            mapped.isArchivePractice = raced.isArchivePractice
            return {
              ok: true,
              attempt: mapped,
              exam,
              resumed: true,
            }
          }
        }
        throw err
      }
    },

    async submitAttempt(
      userId: string,
      userDisplayName: string,
      attemptId: string,
      payload: {
        status: "SUBMITTED" | "AUTO_SUBMITTED"
        tabSwitchCount: number
        answers: Array<{
          questionId: string
          selectedOptionKey: OptionKey | null
          firstSelectedOptionKey: OptionKey | null
          eliminatedOptionKeys: OptionKey[]
          confidence: "SURE" | "GUESSED"
          timeSpentSec: number
          changedCount: number
        }>
      }
    ): Promise<
      | {
          ok: true
          graded: ExamAttempt
          questionsById: Map<string, Question>
          examStatus: Exam["status"]
          examEndsAtMs: number | null
        }
      | { ok: false; status: number; code: string; message: string }
    > {
      if (isMemoryTestMode()) {
        const state = getPlatformState()
        const attemptIdx = state.attempts.findIndex((a) => a.id === attemptId)
        if (attemptIdx === -1) {
          return {
            ok: false,
            status: 404,
            code: "ATTEMPT_NOT_FOUND",
            message: "Attempt not found.",
          }
        }
        const existing = state.attempts[attemptIdx]!
        if (existing.userId !== userId) {
          return {
            ok: false,
            status: 403,
            code: "FORBIDDEN",
            message: "You cannot submit another user's attempt.",
          }
        }
        if (existing.status !== "IN_PROGRESS") {
          return {
            ok: false,
            status: 409,
            code: "ATTEMPT_ALREADY_SUBMITTED",
            message: "This attempt has already been submitted and is locked.",
          }
        }
        const exam = state.exams.find((e) => e.id === existing.examId)
        if (!exam) {
          return {
            ok: false,
            status: 404,
            code: "EXAM_NOT_FOUND",
            message: "Associated exam not found.",
          }
        }
        const answerByQid = new Map(
          payload.answers.map((a) => [a.questionId, a])
        )
        const mergedLive = (existing.liveQuestions ?? []).map((lq) => {
          const ans = answerByQid.get(lq.questionId)
          return ans ? { ...lq, ...ans } : lq
        })
        const submittedAtMs = Date.now()
        const ATTEMPT_GRACE_PERIOD_MS = 30_000
        if (submittedAtMs > existing.expiresAtMs + ATTEMPT_GRACE_PERIOD_MS) {
          existing.status = "AUTO_SUBMITTED"
          existing.submittedAtMs = existing.expiresAtMs
          return {
            ok: false,
            status: 409,
            code: "ATTEMPT_EXPIRED",
            message:
              "Exam time limit exceeded. This attempt can no longer be submitted.",
          }
        }
        const graded = gradeExamAttempt({
          attemptId: existing.id,
          userId,
          exam,
          liveQuestions: mergedLive,
          answerKeyPool: state.questions,
          startedAtMs: existing.startedAtMs,
          expiresAtMs: existing.expiresAtMs,
          submittedAtMs,
          tabSwitchCount: payload.tabSwitchCount,
          status: payload.status,
          challengeId: existing.challengeId,
          examMode: existing.examMode ?? "IN_APP",
          isRanked: existing.isRanked,
          isArchivePractice: existing.isArchivePractice,
        })
        state.attempts[attemptIdx] = graded

        const progressMap = getUserProgressMap(userId)
        for (const gq of graded.gradedQuestions) {
          const memQ = state.questions.find((q) => q.id === gq.questionId)
          if (memQ) {
            if (gq.isCorrect === null) {
              memQ.stats.totalSkipped = (memQ.stats.totalSkipped ?? 0) + 1
            } else {
              memQ.stats.totalAttempts += 1
              if (gq.isCorrect) memQ.stats.totalCorrect += 1
              if (gq.selectedOptionKey) {
                const oc = memQ.stats.optionCounts ?? {}
                oc[gq.selectedOptionKey] = (oc[gq.selectedOptionKey] ?? 0) + 1
                memQ.stats.optionCounts = oc
              }
            }
          }
          if (gq.isCorrect === null) continue
          const current =
            progressMap[gq.questionId] ??
            createInitialProgress(gq.questionId, submittedAtMs)
          const rating = gq.isCorrect ? (gq.confidence === "SURE" ? 3 : 2) : 1
          progressMap[gq.questionId] = scheduleFsrsReview(
            current,
            rating,
            submittedAtMs
          )
        }

        if (graded.challengeId) {
          const challenge = state.challenges.find(
            (c) => c.id === graded.challengeId
          )
          if (challenge && challenge.status === "OPEN") {
            const existingEntry = challenge.entries.find(
              (e) => e.userId === userId
            )
            const newEntry = {
              userId,
              displayName: userDisplayName,
              finalScoreCenti: graded.finalScoreCenti,
              durationSec: graded.durationSec,
              submittedAtMs,
            }
            if (existingEntry) {
              if (graded.finalScoreCenti > existingEntry.finalScoreCenti) {
                Object.assign(existingEntry, newEntry)
              }
            } else {
              challenge.entries.push(newEntry)
            }
            challenge.entries.sort(
              (a, b) =>
                b.finalScoreCenti - a.finalScoreCenti ||
                a.durationSec - b.durationSec
            )
          }
        }

        return {
          ok: true,
          graded,
          questionsById: new Map(state.questions.map((q) => [q.id, q])),
          examStatus: exam.status,
          examEndsAtMs: exam.endsAtMs ?? null,
        }
      }

      const dbAttempt = await prisma.examAttempt.findUnique({
        where: { id: attemptId },
        include: {
          exam: { include: { draftQuestions: { orderBy: { order: "asc" } } } },
          examRevision: true,
          questions: {
            orderBy: { position: "asc" },
            include: {
              revisionQuestion: {
                include: {
                  questionRevision: true,
                },
              },
            },
          },
        },
      })
      if (!dbAttempt) {
        return {
          ok: false,
          status: 404,
          code: "ATTEMPT_NOT_FOUND",
          message: "Attempt not found.",
        }
      }
      if (dbAttempt.userId !== userId) {
        return {
          ok: false,
          status: 403,
          code: "FORBIDDEN",
          message: "You cannot submit another user's attempt.",
        }
      }
      if (dbAttempt.status !== "IN_PROGRESS") {
        return {
          ok: false,
          status: 409,
          code: "ATTEMPT_ALREADY_SUBMITTED",
          message: "This attempt has already been submitted and is locked.",
        }
      }

      // Use immutable ExamRevision scoring rules when present so mid-exam edits/archival never distort scores
      const exam: Exam = {
        id: dbAttempt.exam.id,
        title: dbAttempt.examRevision?.title ?? dbAttempt.exam.title,
        slug: dbAttempt.exam.slug,
        type: dbAttempt.exam.type,
        targetTrack: dbAttempt.exam.targetTrack,
        visibility: dbAttempt.exam.visibility,
        ownerId: dbAttempt.exam.createdById,
        status: dbAttempt.exam.status,
        latestVersion: dbAttempt.examRevision?.version ?? dbAttempt.exam.latestVersion,
        durationMin: dbAttempt.examRevision?.durationMin ?? dbAttempt.exam.durationMin,
        marksPerCorrectCenti:
          dbAttempt.examRevision?.marksPerCorrectCenti ??
          dbAttempt.exam.marksPerCorrectCenti,
        negativeMarkCenti:
          dbAttempt.examRevision?.negativeMarkCenti ??
          dbAttempt.exam.negativeMarkCenti,
        shuffleQuestions:
          dbAttempt.examRevision?.shuffleQuestions ??
          dbAttempt.exam.shuffleQuestions,
        shuffleOptions:
          dbAttempt.examRevision?.shuffleOptions ??
          dbAttempt.exam.shuffleOptions,
        questionIds: dbAttempt.exam.draftQuestions.map((dq) => dq.questionId),
      }

      // Build immutable answer-key pool from QuestionRevision snapshots first (prevents archived/edited questions breaking grading),
      // enriched with live question metadata when still available
      const liveQuestionsList = await loadPrismaQuestionsWithOptions({
        ids: exam.questionIds,
      })
      const questionsById = new Map<string, Question>(
        liveQuestionsList.map((q) => [q.id, q])
      )
      for (const aq of dbAttempt.questions) {
        const qr = aq.revisionQuestion.questionRevision
        const liveQ = questionsById.get(qr.questionId)
        const snapOpts = Array.isArray(qr.options)
          ? (qr.options as unknown as Question["options"])
          : []
        const meta = (qr.metadata ?? {}) as {
          topicId?: string
          difficulty?: number
        }
        questionsById.set(qr.questionId, {
          id: qr.questionId,
          topicId: liveQ?.topicId ?? meta.topicId ?? "",
          videoId: liveQ?.videoId ?? null,
          videoStartSec: liveQ?.videoStartSec ?? null,
          videoEndSec: liveQ?.videoEndSec ?? null,
          isVideoCheckpoint: liveQ?.isVideoCheckpoint ?? false,
          confusionGroupId: liveQ?.confusionGroupId ?? null,
          statement: qr.statement || liveQ?.statement || "",
          explanation: qr.explanation ?? liveQ?.explanation ?? "",
          difficulty: liveQ?.difficulty ?? meta.difficulty ?? 2,
          contentHash: liveQ?.contentHash ?? "",
          status: liveQ?.status ?? "PUBLISHED",
          latestVersion: qr.version,
          createdById: liveQ?.createdById ?? "",
          reviewedById: liveQ?.reviewedById ?? null,
          examSourceNames: liveQ?.examSourceNames ?? [],
          options:
            snapOpts.length > 0 ? snapOpts : (liveQ?.options ?? []),
          revisions: liveQ?.revisions ?? [],
          stats: liveQ?.stats ?? {
            totalAttempts: 0,
            totalCorrect: 0,
            avgTimeSec: 0,
          },
        })
      }
      const questions = Array.from(questionsById.values())

      const reconstructedLive =
        dbAttempt.questions.length > 0
          ? reconstructLiveQuestionsFromRows(dbAttempt.questions, questionsById)
          : []
      const storedMeta = dbAttempt.proctoringEvents as
        | { liveQuestions?: ExamAttempt["liveQuestions"] }
        | null
      const baseLive =
        reconstructedLive.length > 0
          ? reconstructedLive
          : storedMeta?.liveQuestions && storedMeta.liveQuestions.length > 0
            ? storedMeta.liveQuestions
            : buildLiveAttemptQuestions(exam, questions, 1)

      const answerByQid = new Map(payload.answers.map((a) => [a.questionId, a]))
      const mergedLive = baseLive.map((lq) => {
        const ans = answerByQid.get(lq.questionId)
        return ans ? { ...lq, ...ans } : lq
      })

      const submittedAtMs = Date.now()
      const ATTEMPT_GRACE_PERIOD_MS = 30_000
      if (
        submittedAtMs >
        dbAttempt.expiresAt.getTime() + ATTEMPT_GRACE_PERIOD_MS
      ) {
        await prisma.examAttempt.updateMany({
          where: {
            id: dbAttempt.id,
            status: "IN_PROGRESS",
            lockVersion: dbAttempt.lockVersion,
          },
          data: {
            status: "AUTO_SUBMITTED",
            submittedAt: dbAttempt.expiresAt,
            activeSlot: null,
            lockVersion: { increment: 1 },
          },
        })
        return {
          ok: false,
          status: 409,
          code: "ATTEMPT_EXPIRED",
          message:
            "Exam time limit exceeded. This attempt can no longer be submitted.",
        }
      }
      const graded = gradeExamAttempt({
        attemptId: dbAttempt.id,
        userId,
        exam,
        liveQuestions: mergedLive,
        answerKeyPool: questions,
        startedAtMs: dbAttempt.startedAt.getTime(),
        expiresAtMs: dbAttempt.expiresAt.getTime(),
        submittedAtMs,
        tabSwitchCount: payload.tabSwitchCount,
        status: payload.status,
        challengeId: dbAttempt.challengeId,
        examMode: dbAttempt.examMode === "OMR" ? "OMR" : "IN_APP",
        isRanked: dbAttempt.isRanked,
        isArchivePractice: dbAttempt.isArchivePractice,
      })

      // Map existing AttemptQuestion rows by questionId for 1-query bulk normalized persistence
      const attemptQRowByQuestionId = new Map<
        string,
        {
          id: bigint
          attemptId: string
          revisionQuestionId: string
          position: number
          optionOrder: unknown
        }
      >()
      for (const aq of dbAttempt.questions) {
        attemptQRowByQuestionId.set(
          aq.revisionQuestion.questionRevision.questionId,
          {
            id: aq.id,
            attemptId: aq.attemptId,
            revisionQuestionId: aq.revisionQuestionId,
            position: aq.position,
            optionOrder: aq.optionOrder,
          }
        )
      }

      // Single transaction atomically claims the attempt, persists answers/FSRS/stats/mastery, and awards XP.
      // Prevents partial-commit corruption (locked attempt with 0 saved answers) and lost-update races.
      const answeredGraded = graded.gradedQuestions.filter(
        (gq) => gq.isCorrect !== null
      )
      const answeredIds = answeredGraded.map((gq) => gq.questionId)
      const examEndsAtMs = dbAttempt.exam.endsAt
        ? dbAttempt.exam.endsAt.getTime()
        : null
      const resultSealed = isLiveExamResultSealed(
        {
          type: dbAttempt.exam.type,
          status: dbAttempt.exam.status,
          endsAtMs: examEndsAtMs,
        },
        submittedAtMs
      )
      // Require at least 1 answered question before granting any XP (blocks blank-submit farming)
      const xpEarned =
        answeredGraded.length > 0
          ? Math.max(5, Math.round(graded.finalScoreCenti / 10))
          : 0

      const txOutcome = await prisma.$transaction(
        async (tx) => {
          const claimedAttempt = await tx.examAttempt.updateMany({
            where: {
              id: dbAttempt.id,
              status: "IN_PROGRESS",
              lockVersion: dbAttempt.lockVersion,
            },
            data: {
              status: graded.status,
              submittedAt: new Date(submittedAtMs),
              durationSec: graded.durationSec,
              totalCorrect: graded.totalCorrect,
              totalWrong: graded.totalWrong,
              totalSkipped: graded.totalSkipped,
              finalScoreCenti: graded.finalScoreCenti,
              whatIfNoGuessScoreCenti: graded.whatIfNoGuessScoreCenti,
              secondThoughtLossCenti: graded.secondThoughtLossCenti,
              tabSwitchCount: graded.tabSwitchCount,
              activeSlot: null,
              lockVersion: { increment: 1 },
            },
          })

          if (claimedAttempt.count !== 1) {
            return { claimed: false as const }
          }

          // Bulk persist normalized AttemptQuestion answers + awarded marks in 1 SQL round-trip
          const attemptQValues: Prisma.Sql[] = []
          for (const gq of graded.gradedQuestions) {
            const aqRow = attemptQRowByQuestionId.get(gq.questionId)
            if (!aqRow) continue
            const ans = answerByQid.get(gq.questionId)
            attemptQValues.push(
              Prisma.sql`(
                ${aqRow.id},
                ${aqRow.attemptId},
                ${aqRow.revisionQuestionId},
                ${aqRow.position},
                ${JSON.stringify(aqRow.optionOrder ?? [])},
                ${gq.selectedOptionKey},
                ${gq.firstSelectedOptionKey},
                ${JSON.stringify(ans?.eliminatedOptionKeys ?? [])},
                ${gq.confidence},
                ${gq.isCorrect},
                ${gq.awardedMarksCenti},
                ${gq.timeSpentSec},
                ${gq.changedCount},
                NOW()
              )`
            )
          }
          if (attemptQValues.length > 0) {
            await tx.$executeRaw`
              INSERT INTO attempt_questions (
                id, attemptId, revisionQuestionId, position, optionOrder,
                selectedOptionKey, firstSelectedOptionKey, eliminatedOptionKeys,
                confidence, isCorrect, awardedMarksCenti, timeSpentSec, changedCount, updatedAt
              )
              VALUES ${Prisma.join(attemptQValues)}
              ON DUPLICATE KEY UPDATE
                selectedOptionKey = VALUES(selectedOptionKey),
                firstSelectedOptionKey = VALUES(firstSelectedOptionKey),
                eliminatedOptionKeys = VALUES(eliminatedOptionKeys),
                confidence = VALUES(confidence),
                isCorrect = VALUES(isCorrect),
                awardedMarksCenti = VALUES(awardedMarksCenti),
                timeSpentSec = VALUES(timeSpentSec),
                changedCount = VALUES(changedCount),
                updatedAt = NOW()
            `
          }

          // Single batched read for existing FSRS progress inside transaction
          const existingProgressRows =
            answeredIds.length > 0
              ? await tx.userQuestionProgress.findMany({
                  where: { userId, questionId: { in: answeredIds } },
                })
              : []
          const prevProgressByQid = new Map(
            existingProgressRows.map((p) => [p.questionId, p])
          )

          const topicAgg = new Map<
            string,
            { answered: number; correct: number; timeSec: number }
          >()
          const qStatsValues: Prisma.Sql[] = []
          const fsrsValues: Prisma.Sql[] = []
          const submittedAtDate = new Date(submittedAtMs)

          for (const gq of answeredGraded) {
            const prev = prevProgressByQid.get(gq.questionId)
            const currentProgress: UserQuestionProgress = prev
              ? {
                  questionId: prev.questionId,
                  schedulerVersion: prev.schedulerVersion,
                  repetitions: prev.repetitions,
                  intervalDays: prev.intervalDays,
                  easeFactor: prev.easeFactor,
                  stability: prev.stability,
                  difficulty: prev.difficulty,
                  mistakeCount: prev.mistakeCount,
                  isBookmarked: prev.isBookmarked,
                  personalNote: prev.personalNote ?? "",
                  nextReviewAtMs: prev.nextReviewAt.getTime(),
                  lastReviewedAtMs: prev.lastReviewedAt
                    ? prev.lastReviewedAt.getTime()
                    : null,
                }
              : createInitialProgress(gq.questionId, submittedAtMs)

            const rating = gq.isCorrect
              ? gq.confidence === "SURE"
                ? 3
                : 2
              : 1
            const next = scheduleFsrsReview(
              currentProgress,
              rating,
              submittedAtMs
            )

            fsrsValues.push(
              Prisma.sql`(
                ${userId},
                ${gq.questionId},
                ${next.schedulerVersion},
                ${next.repetitions},
                ${next.intervalDays},
                ${next.easeFactor},
                ${next.stability},
                ${next.difficulty},
                ${next.mistakeCount},
                ${next.isBookmarked ? 1 : 0},
                ${next.personalNote},
                ${new Date(next.nextReviewAtMs)},
                ${submittedAtDate},
                NOW()
              )`
            )

            const timeDelta = Math.max(1, gq.timeSpentSec)
            const optCountsJson = JSON.stringify({
              A: gq.selectedOptionKey === "A" ? 1 : 0,
              B: gq.selectedOptionKey === "B" ? 1 : 0,
              C: gq.selectedOptionKey === "C" ? 1 : 0,
              D: gq.selectedOptionKey === "D" ? 1 : 0,
            })
            qStatsValues.push(
              Prisma.sql`(${gq.questionId}, 1, ${gq.isCorrect ? 1 : 0}, 0, ${timeDelta}, ${optCountsJson}, NOW())`
            )

            const qObj = questionsById.get(gq.questionId)
            if (qObj) {
              qObj.stats.totalAttempts += 1
              if (gq.isCorrect) qObj.stats.totalCorrect += 1
              if (gq.selectedOptionKey) {
                const oc = { ...(qObj.stats.optionCounts ?? {}) }
                oc[gq.selectedOptionKey] = (oc[gq.selectedOptionKey] ?? 0) + 1
                qObj.stats.optionCounts = oc
              }
              const curr = topicAgg.get(qObj.topicId) ?? {
                answered: 0,
                correct: 0,
                timeSec: 0,
              }
              curr.answered += 1
              curr.correct += gq.isCorrect ? 1 : 0
              curr.timeSec += timeDelta
              topicAgg.set(qObj.topicId, curr)
            }
          }

          // Single atomic bulk upsert for UserQuestionProgress (replaces N sequential upserts)
          if (fsrsValues.length > 0) {
            await tx.$executeRaw`
              INSERT INTO user_question_progress (
                userId, questionId, schedulerVersion, repetitions, intervalDays,
                easeFactor, stability, difficulty, mistakeCount, isBookmarked,
                personalNote, nextReviewAt, lastReviewedAt, updatedAt
              )
              VALUES ${Prisma.join(fsrsValues)}
              ON DUPLICATE KEY UPDATE
                repetitions = VALUES(repetitions),
                intervalDays = VALUES(intervalDays),
                easeFactor = VALUES(easeFactor),
                stability = VALUES(stability),
                difficulty = VALUES(difficulty),
                mistakeCount = VALUES(mistakeCount),
                nextReviewAt = VALUES(nextReviewAt),
                lastReviewedAt = VALUES(lastReviewedAt),
                updatedAt = NOW()
            `
          }

          // Include skipped questions in QuestionStats too for accurate crowd analytics
          const emptyOptJson = JSON.stringify({ A: 0, B: 0, C: 0, D: 0 })
          const skippedStatsValues: Prisma.Sql[] = graded.gradedQuestions
            .filter((gq) => gq.isCorrect === null)
            .map((gq) => {
              const qObj = questionsById.get(gq.questionId)
              if (qObj) {
                qObj.stats.totalSkipped = (qObj.stats.totalSkipped ?? 0) + 1
              }
              return Prisma.sql`(${gq.questionId}, 0, 0, 1, 0, ${emptyOptJson}, NOW())`
            })

          // Single atomic bulk upsert for QuestionStats including optionCounts JSON
          const allStatsValues = [
            ...qStatsValues,
            ...skippedStatsValues,
          ]
          if (allStatsValues.length > 0) {
            await tx.$executeRaw`
              INSERT INTO question_stats (questionId, totalAttempts, totalCorrect, totalSkipped, totalTimeSec, optionCounts, updatedAt)
              VALUES ${Prisma.join(allStatsValues)}
              ON DUPLICATE KEY UPDATE
                totalAttempts = totalAttempts + VALUES(totalAttempts),
                totalCorrect = totalCorrect + VALUES(totalCorrect),
                totalSkipped = totalSkipped + VALUES(totalSkipped),
                totalTimeSec = totalTimeSec + VALUES(totalTimeSec),
                optionCounts = JSON_OBJECT(
                  'A', COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(optionCounts, '$.A')) AS UNSIGNED), 0) + COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(VALUES(optionCounts), '$.A')) AS UNSIGNED), 0),
                  'B', COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(optionCounts, '$.B')) AS UNSIGNED), 0) + COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(VALUES(optionCounts), '$.B')) AS UNSIGNED), 0),
                  'C', COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(optionCounts, '$.C')) AS UNSIGNED), 0) + COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(VALUES(optionCounts), '$.C')) AS UNSIGNED), 0),
                  'D', COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(optionCounts, '$.D')) AS UNSIGNED), 0) + COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(VALUES(optionCounts), '$.D')) AS UNSIGNED), 0)
                ),
                updatedAt = NOW()
            `
          }

          // Single atomic bulk upsert for UserTopicMastery (eliminates concurrent lost-update races)
          const masteryValues = Array.from(topicAgg.entries()).map(
            ([topicId, delta]) => {
              const initialScore =
                delta.answered > 0
                  ? Math.round((delta.correct / delta.answered) * 100)
                  : 0
              return Prisma.sql`(${userId}, ${topicId}, ${delta.answered}, ${delta.correct}, ${delta.timeSec}, ${initialScore}, NOW())`
            }
          )
          if (masteryValues.length > 0) {
            await tx.$executeRaw`
              INSERT INTO user_topic_mastery (userId, topicId, totalAnswered, totalCorrect, totalTimeSec, masteryScore, calculatedAt)
              VALUES ${Prisma.join(masteryValues)}
              ON DUPLICATE KEY UPDATE
                totalAnswered = totalAnswered + VALUES(totalAnswered),
                totalCorrect = totalCorrect + VALUES(totalCorrect),
                totalTimeSec = totalTimeSec + VALUES(totalTimeSec),
                masteryScore = IF(
                  (totalAnswered + VALUES(totalAnswered)) > 0,
                  ROUND(((totalCorrect + VALUES(totalCorrect)) * 100) / (totalAnswered + VALUES(totalAnswered))),
                  0
                ),
                calculatedAt = NOW()
            `
          }

          await tx.user.update({
            where: { id: userId },
            data: {
              ...(xpEarned > 0
                ? { contributorPoints: { increment: xpEarned } }
                : {}),
              lastActiveAt: new Date(),
            },
          })

          await tx.notification.create({
            data: {
              userId,
              type: "EXAM_SUBMITTED",
              title: resultSealed
                ? `Submitted: ${exam.title}`
                : `Completed: ${exam.title}`,
              body: resultSealed
                ? "Your answers are safely sealed. Official score, merit rank & solutions will unlock when the live exam closes."
                : xpEarned > 0
                  ? `You scored ${(graded.finalScoreCenti / 100).toFixed(2)} pts (${graded.totalCorrect} correct, +${xpEarned} XP).`
                  : `You scored ${(graded.finalScoreCenti / 100).toFixed(2)} pts (no questions answered).`,
              data: { href: `/exams/${exam.id}?view=result` },
            },
          })

          return { claimed: true as const }
        },
        { timeout: 25_000, maxWait: 10_000 }
      )

      if (!txOutcome.claimed) {
        return {
          ok: false,
          status: 409,
          code: "ATTEMPT_ALREADY_SUBMITTED",
          message: "This attempt has already been submitted and is locked.",
        }
      }

      // Run Exam aggregate counters outside the hot attempt transaction to avoid serializing
      // concurrent live-exam submissions on the single exams row lock.
      const rankedInc = dbAttempt.isRanked ? 1 : 0
      await Promise.all([
        prisma.$executeRaw`
          UPDATE exams
          SET
            avgScoreCenti = ROUND((avgScoreCenti * totalAttempts + ${graded.finalScoreCenti}) / (totalAttempts + 1)),
            topScoreCenti = GREATEST(topScoreCenti, ${graded.finalScoreCenti}),
            totalAttempts = totalAttempts + 1,
            rankedAttempts = rankedAttempts + ${rankedInc}
          WHERE id = ${dbAttempt.exam.id}
        `,
        bumpDailyActivityPrisma(
          userId,
          graded.totalCorrect + graded.totalWrong,
          graded.durationSec
        ),
      ])

      void invalidateCacheByPrefix("leaderboard:")
      void invalidateCacheByPrefix(`merit:v2:${dbAttempt.exam.id}`)
      void invalidateCacheByPrefix(`exam:participants:${dbAttempt.exam.id}`)
      return {
        ok: true,
        graded,
        questionsById,
        examStatus: dbAttempt.exam.status,
        examEndsAtMs,
      }
    },
  },

  questionBank: {
    async listFolders(
      q?: string,
      folderId?: string,
      options?: { category?: string; skip?: number; take?: number }
    ): Promise<{
      folders: QuestionBankFolder[]
      folderView?: QuestionBankFolderView
      totalVaultQuestions: number
      totalCount: number
    }> {
      if (folderId) {
        const view = await hubDb.questionBank.getFolderView(folderId, q)
        if (!view) {
          return { folders: [], totalVaultQuestions: 0, totalCount: 0 }
        }
        return {
          folders: [view.folder],
          folderView: view,
          totalVaultQuestions: view.folder.totalQuestions,
          totalCount: 1,
        }
      }

      const categoryParam = (options?.category ?? "").trim().toUpperCase()
      const hasCategoryFilter = Boolean(categoryParam && categoryParam !== "ALL")

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const allFolders = hub.questionBankFolders
        const rootFolders = allFolders.filter((f) => !f.parentId)
        const pool = q ? allFolders : rootFolders
        const lower = q?.toLowerCase() ?? ""
        const queryFiltered = lower
          ? pool.filter(
              (f) =>
                f.name.toLowerCase().includes(lower) ||
                f.shortCode.toLowerCase().includes(lower) ||
                f.subtitle.toLowerCase().includes(lower) ||
                f.papers.some((p) => p.title.toLowerCase().includes(lower))
            )
          : pool
        const filtered = hasCategoryFilter
          ? queryFiltered.filter(
              (f) =>
                f.category.toUpperCase() === categoryParam ||
                f.categoryId === options?.category
            )
          : queryFiltered
        const start = options?.skip ?? 0
        const end =
          typeof options?.take === "number"
            ? start + options.take
            : filtered.length
        return {
          folders: filtered.slice(start, end).map((f) => ({
            ...f,
            childFolderCount: allFolders.filter((c) => c.parentId === f.id)
              .length,
          })),
          totalVaultQuestions: rootFolders.reduce(
            (sum, f) => sum + f.totalQuestions,
            0
          ),
          totalCount: filtered.length,
        }
      }

      const trimmedQuery = q?.trim().slice(0, 80) || ""
      const whereClause = {
        deletedAt: null,
        ...(trimmedQuery
          ? {
              OR: [
                { name: { contains: trimmedQuery } },
                { shortCode: { contains: trimmedQuery } },
                { subtitle: { contains: trimmedQuery } },
                {
                  papers: {
                    some: {
                      deletedAt: null,
                      title: { contains: trimmedQuery },
                    },
                  },
                },
              ],
            }
          : { parentId: null }),
        ...(hasCategoryFilter
          ? {
              AND: [
                {
                  OR: [
                    { category: categoryParam },
                    { categoryId: options?.category },
                    { categoryRef: { code: categoryParam } },
                  ],
                },
              ],
            }
          : {}),
      }

      const [rows, totalCount, vaultAgg] = await Promise.all([
        prisma.questionBankFolder.findMany({
          where: whereClause,
          include: {
            categoryRef: { select: { id: true, code: true, name: true } },
            papers: {
              where: { deletedAt: null },
              orderBy: { order: "asc" },
              take: 40,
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
          orderBy: [{ depth: "asc" }, { order: "asc" }],
          ...(typeof options?.skip === "number" ? { skip: options.skip } : {}),
          take: typeof options?.take === "number" ? options.take : 60,
        }),
        prisma.questionBankFolder.count({ where: whereClause }),
        prisma.questionBankFolder.aggregate({
          where: { parentId: null, deletedAt: null },
          _sum: { totalQuestions: true },
        }),
      ])

      const mapped: QuestionBankFolder[] = rows.map((f) => ({
        id: f.id,
        parentId: f.parentId,
        categoryId: f.categoryId,
        categoryName: f.categoryRef?.name ?? f.category,
        slug: f.slug ?? undefined,
        name: f.name,
        shortCode: f.shortCode,
        category: f.categoryRef?.code ?? f.category,
        subtitle: f.subtitle,
        path: f.path,
        depth: f.depth,
        childFolderCount: Math.max(f.childFolderCount, f._count.children),
        paperCount: Math.max(f.paperCount, f._count.papers),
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
          subjectIds: asStringArray(p.subjectIds),
          isPracticeExam: p.isPracticeExam,
        })),
      }))

      return {
        folders: mapped,
        totalVaultQuestions: vaultAgg._sum.totalQuestions ?? 0,
        totalCount,
      }
    },

    async getFolderView(
      folderIdOrSlug: string,
      q?: string
    ): Promise<QuestionBankFolderView | null> {
      const lower = q?.trim().toLowerCase() ?? ""

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const all = hub.questionBankFolders
        const target = all.find(
          (f) => f.id === folderIdOrSlug || f.slug === folderIdOrSlug
        )
        if (!target) return null

        const breadcrumbs: QuestionBankBreadcrumb[] = []
        let cursor: QuestionBankFolder | undefined = target
        while (cursor) {
          breadcrumbs.unshift({
            id: cursor.id,
            name: cursor.name,
            shortCode: cursor.shortCode,
            slug: cursor.slug,
          })
          cursor = cursor.parentId
            ? all.find((f) => f.id === cursor?.parentId)
            : undefined
        }

        let childFolders = all.filter((f) => f.parentId === target.id)
        let papers = target.papers

        if (lower) {
          childFolders = childFolders.filter(
            (c) =>
              c.name.toLowerCase().includes(lower) ||
              c.shortCode.toLowerCase().includes(lower) ||
              c.subtitle.toLowerCase().includes(lower)
          )
          papers = papers.filter(
            (p) =>
              p.title.toLowerCase().includes(lower) ||
              p.unitCode.toLowerCase().includes(lower) ||
              p.year.toLowerCase().includes(lower) ||
              p.subtitle.toLowerCase().includes(lower)
          )
        }

        return {
          folder: {
            ...target,
            childFolderCount: all.filter((c) => c.parentId === target.id)
              .length,
          },
          breadcrumbs,
          childFolders,
          papers,
        }
      }

      const dbFolder = await prisma.questionBankFolder.findFirst({
        where: {
          deletedAt: null,
          OR: [{ id: folderIdOrSlug }, { slug: folderIdOrSlug }],
        },
        include: {
          categoryRef: { select: { id: true, code: true, name: true } },
          children: {
            where: { deletedAt: null },
            orderBy: { order: "asc" },
            include: {
              categoryRef: { select: { id: true, code: true, name: true } },
              _count: {
                select: {
                  children: { where: { deletedAt: null } },
                  papers: { where: { deletedAt: null } },
                },
              },
            },
          },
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
        },
      })

      if (!dbFolder) return null

      const breadcrumbs = await buildBreadcrumbsFromPathPrisma(
        dbFolder.id,
        dbFolder.path
      )

      const mappedPapers: QuestionBankPaper[] = dbFolder.papers.map((p) => ({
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
        subjectIds: asStringArray(p.subjectIds),
        isPracticeExam: p.isPracticeExam,
      }))

      const mappedChildren: QuestionBankFolder[] = dbFolder.children.map(
        (c) => ({
          id: c.id,
          parentId: c.parentId,
          categoryId: c.categoryId,
          categoryName: c.categoryRef?.name ?? c.category,
          slug: c.slug ?? undefined,
          name: c.name,
          shortCode: c.shortCode,
          category: c.categoryRef?.code ?? c.category,
          subtitle: c.subtitle,
          path: c.path,
          depth: c.depth,
          childFolderCount: Math.max(c.childFolderCount, c._count.children),
          paperCount: Math.max(c.paperCount, c._count.papers),
          totalQuestions: c.totalQuestions,
          papers: [],
        })
      )

      const folder: QuestionBankFolder = {
        id: dbFolder.id,
        parentId: dbFolder.parentId,
        categoryId: dbFolder.categoryId,
        categoryName: dbFolder.categoryRef?.name ?? dbFolder.category,
        slug: dbFolder.slug ?? undefined,
        name: dbFolder.name,
        shortCode: dbFolder.shortCode,
        category: dbFolder.categoryRef?.code ?? dbFolder.category,
        subtitle: dbFolder.subtitle,
        path: dbFolder.path,
        depth: dbFolder.depth,
        childFolderCount: mappedChildren.length,
        paperCount: mappedPapers.length,
        totalQuestions: dbFolder.totalQuestions,
        papers: mappedPapers,
      }

      const filteredChildren = lower
        ? mappedChildren.filter(
            (c) =>
              c.name.toLowerCase().includes(lower) ||
              c.shortCode.toLowerCase().includes(lower) ||
              c.subtitle.toLowerCase().includes(lower)
          )
        : mappedChildren

      const filteredPapers = lower
        ? mappedPapers.filter(
            (p) =>
              p.title.toLowerCase().includes(lower) ||
              p.unitCode.toLowerCase().includes(lower) ||
              p.year.toLowerCase().includes(lower) ||
              p.subtitle.toLowerCase().includes(lower)
          )
        : mappedPapers

      return {
        folder,
        breadcrumbs,
        childFolders: filteredChildren,
        papers: filteredPapers,
      }
    },

    async ensurePaperExam(
      paperId: string,
      actorUserId: string
    ): Promise<{ examId: string; paper: QuestionBankPaper } | null> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const folder = hub.questionBankFolders.find((f) =>
          f.papers.some((p) => p.id === paperId)
        )
        const paper = folder?.papers.find((p) => p.id === paperId)
        if (!paper) return null
        if (paper.examId) {
          return { examId: paper.examId, paper }
        }
        const created = await hubDb.exams.createCustom(actorUserId, {
          mode: "CUSTOM_PRACTICE",
          subjectId: paper.subjectIds[0],
          maxQuestions: Math.min(25, paper.questionCount),
          title: paper.title,
          durationMin: paper.durationMin,
        })
        if (!created) return null
        paper.examId = created.id
        return { examId: created.id, paper }
      }

      const dbPaper = await prisma.questionBankPaper.findFirst({
        where: { id: paperId, deletedAt: null },
      })
      if (!dbPaper) return null

      const subjectIds = asStringArray(dbPaper.subjectIds)

      if (dbPaper.examId) {
        return {
          examId: dbPaper.examId,
          paper: {
            id: dbPaper.id,
            folderId: dbPaper.folderId,
            examId: dbPaper.examId,
            title: dbPaper.title,
            subtitle: dbPaper.subtitle,
            unitCode: dbPaper.unitCode,
            year: dbPaper.year,
            questionCount: dbPaper.questionCount,
            durationMin: dbPaper.durationMin,
            sourceTag: dbPaper.sourceTag,
            subjectIds,
            isPracticeExam: dbPaper.isPracticeExam,
          },
        }
      }

      // Create ONE reusable canonical PUBLIC exam once and link it permanently to this paper
      let pool = await loadPrismaQuestionsWithOptions({
        subjectIds,
        limit: Math.max(10, Math.min(60, dbPaper.questionCount)),
      })
      if (pool.length === 0) {
        pool = await loadPrismaQuestionsWithOptions({ limit: 15 })
      }
      if (pool.length === 0) return null

      const slug = `qb-paper-${dbPaper.id}`
      const canonicalExam = await prisma.exam.upsert({
        where: { slug_activeMarker: { slug, activeMarker: true } },
        update: {},
        create: {
          title: dbPaper.title,
          slug,
          type: "PRACTICE",
          visibility: "PUBLIC",
          targetTrack: "GENERAL",
          status: "PUBLISHED",
          latestVersion: 1,
          durationMin: dbPaper.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          shuffleQuestions: true,
          shuffleOptions: true,
          createdById: actorUserId,
          draftQuestions: {
            create: pool.map((q, idx) => ({
              questionId: q.id,
              order: idx + 1,
            })),
          },
        },
      })

      const rev = await prisma.examRevision.upsert({
        where: { examId_version: { examId: canonicalExam.id, version: 1 } },
        update: {},
        create: {
          examId: canonicalExam.id,
          version: 1,
          title: canonicalExam.title,
          durationMin: canonicalExam.durationMin,
          marksPerCorrectCenti: canonicalExam.marksPerCorrectCenti,
          negativeMarkCenti: canonicalExam.negativeMarkCenti,
          shuffleQuestions: canonicalExam.shuffleQuestions,
          shuffleOptions: canonicalExam.shuffleOptions,
        },
      })
      await ensureExamRevisionQuestionsPrisma(rev.id, pool)

      await prisma.questionBankPaper.update({
        where: { id: dbPaper.id },
        data: { examId: canonicalExam.id, questionCount: pool.length },
      })

      return {
        examId: canonicalExam.id,
        paper: {
          id: dbPaper.id,
          folderId: dbPaper.folderId,
          examId: canonicalExam.id,
          title: dbPaper.title,
          subtitle: dbPaper.subtitle,
          unitCode: dbPaper.unitCode,
          year: dbPaper.year,
          questionCount: pool.length,
          durationMin: dbPaper.durationMin,
          sourceTag: dbPaper.sourceTag,
          subjectIds,
          isPracticeExam: dbPaper.isPracticeExam,
        },
      }
    },

    async getPaperWithQuestions(paperId: string): Promise<{
      folder: QuestionBankFolder
      breadcrumbs: QuestionBankBreadcrumb[]
      paper: QuestionBankPaper
      questions: Array<{
        id: string
        statement: string
        explanation: string
        difficulty: number
        topicName: string
        subjectName: string
        examSourceNames: string[]
        options: QuestionOption[]
      }>
    } | null> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const platform = getPlatformState()
        const published = platform.questions.filter(
          (item) => item.status === "PUBLISHED"
        )
        const folder = hub.questionBankFolders.find((f) =>
          f.papers.some((p) => p.id === paperId)
        )
        const paper = folder?.papers.find((p) => p.id === paperId)
        if (!folder || !paper) return null

        const breadcrumbs: QuestionBankBreadcrumb[] = []
        let cursor: QuestionBankFolder | undefined = folder
        while (cursor) {
          breadcrumbs.unshift({
            id: cursor.id,
            name: cursor.name,
            shortCode: cursor.shortCode,
            slug: cursor.slug,
          })
          cursor = cursor.parentId
            ? hub.questionBankFolders.find((f) => f.id === cursor?.parentId)
            : undefined
        }

        const topicIdsBySubject = new Set(
          platform.topics
            .filter((t) => paper.subjectIds.includes(t.subjectId))
            .map((t) => t.id)
        )
        const matched = published.filter(
          (item) =>
            item.examSourceNames.some((s) =>
              s.toLowerCase().includes(paper.sourceTag.toLowerCase())
            ) || topicIdsBySubject.has(item.topicId)
        )
        const list = matched.length > 0 ? matched : published
        return {
          folder,
          breadcrumbs,
          paper,
          questions: list.map((item) => {
            const topic = platform.topics.find((t) => t.id === item.topicId)
            const subject = platform.subjects.find(
              (s) => s.id === topic?.subjectId
            )
            return {
              id: item.id,
              statement: item.statement,
              explanation: item.explanation,
              difficulty: item.difficulty,
              topicName: topic?.name ?? "General",
              subjectName: subject?.name ?? "General",
              examSourceNames: item.examSourceNames,
              options: item.options,
            }
          }),
        }
      }

      const dbPaper = await prisma.questionBankPaper.findFirst({
        where: { id: paperId, deletedAt: null, folder: { deletedAt: null } },
        include: {
          folder: {
            include: {
              papers: { where: { deletedAt: null }, orderBy: { order: "asc" } },
            },
          },
          exam: {
            include: {
              draftQuestions: {
                orderBy: { order: "asc" },
                include: {
                  question: {
                    include: {
                      options: { orderBy: { order: "asc" } },
                      topic: { include: { subject: true } },
                      examSources: { include: { examSource: true } },
                    },
                  },
                },
              },
            },
          },
        },
      })
      if (!dbPaper) return null

      const breadcrumbs = await buildBreadcrumbsFromPathPrisma(
        dbPaper.folder.id,
        dbPaper.folder.path
      )

      const subjectIds = asStringArray(dbPaper.subjectIds)

      // Prefer canonical reusable exam questions (normalized many-to-many join, zero duplication)
      let dbQuestions =
        dbPaper.exam?.draftQuestions
          .map((dq) => dq.question)
          .filter((q) => q.status === "PUBLISHED" && q.deletedAt === null) ?? []

      if (dbQuestions.length === 0) {
        dbQuestions = await prisma.question.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            ...excludeReservedLiveExamQuestionsWhere(),
            topic: {
              deletedAt: null,
              subject: { deletedAt: null },
              ...(subjectIds.length > 0
                ? { subjectId: { in: subjectIds } }
                : {}),
            },
          },
          include: {
            options: { orderBy: { order: "asc" } },
            topic: { include: { subject: true } },
            examSources: { include: { examSource: true } },
          },
          orderBy: { createdAt: "asc" },
          take: 25,
        })
      }

      if (dbQuestions.length === 0) {
        dbQuestions = await prisma.question.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            ...excludeReservedLiveExamQuestionsWhere(),
            topic: { deletedAt: null, subject: { deletedAt: null } },
          },
          include: {
            options: { orderBy: { order: "asc" } },
            topic: { include: { subject: true } },
            examSources: { include: { examSource: true } },
          },
          orderBy: { createdAt: "asc" },
          take: 25,
        })
      }

      const folder: QuestionBankFolder = {
        id: dbPaper.folder.id,
        parentId: dbPaper.folder.parentId,
        slug: dbPaper.folder.slug ?? undefined,
        name: dbPaper.folder.name,
        shortCode: dbPaper.folder.shortCode,
        category: dbPaper.folder.category as QuestionBankFolder["category"],
        subtitle: dbPaper.folder.subtitle,
        path: dbPaper.folder.path,
        depth: dbPaper.folder.depth,
        paperCount: dbPaper.folder.papers.length,
        totalQuestions: dbPaper.folder.totalQuestions,
        papers: dbPaper.folder.papers.map((p) => ({
          id: p.id,
          folderId: p.folderId,
          examId: p.examId,
          title: p.title,
          subtitle: p.subtitle,
          unitCode: p.unitCode,
          year: p.year,
          questionCount: p.questionCount,
          durationMin: p.durationMin,
          sourceTag: p.sourceTag,
          subjectIds: asStringArray(p.subjectIds),
          isPracticeExam: p.isPracticeExam,
        })),
      }

      const paper: QuestionBankPaper = {
        id: dbPaper.id,
        folderId: dbPaper.folderId,
        examId: dbPaper.examId,
        title: dbPaper.title,
        subtitle: dbPaper.subtitle,
        unitCode: dbPaper.unitCode,
        year: dbPaper.year,
        questionCount:
          dbQuestions.length > 0 ? dbQuestions.length : dbPaper.questionCount,
        durationMin: dbPaper.durationMin,
        sourceTag: dbPaper.sourceTag,
        subjectIds,
        isPracticeExam: dbPaper.isPracticeExam,
      }

      return {
        folder,
        breadcrumbs,
        paper,
        questions: dbQuestions.map((q) => ({
          id: q.id,
          statement: q.statement,
          explanation: q.explanation ?? "",
          difficulty: q.difficulty,
          topicName: q.topic.name,
          subjectName: q.topic.subject.name,
          examSourceNames: q.examSources.map((es) => es.examSource.name),
          options: q.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            explanation: o.explanation ?? undefined,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
        })),
      }
    },
  },

  battles: {
    async listByUser(userId: string): Promise<BattleMatch[]> {
      if (isMemoryTestMode()) {
        return getHubState()
          .battleMatches.filter((m) => m.userId === userId)
          .sort((a, b) => b.playedAtMs - a.playedAtMs)
      }

      const rows = await prisma.battleMatch.findMany({
        where: { userId },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { playedAt: "desc" },
        take: 25,
      })

      return rows.map((m) => ({
        id: m.id,
        userId: m.userId,
        userName: m.user.name || m.user.email,
        opponentName: m.opponentName,
        opponentHandle: m.opponentHandle,
        subjectName: m.subjectName,
        topicName: m.topicName,
        questionCount: m.questionCount,
        userScore: m.userScore,
        opponentScore: m.opponentScore,
        outcome: m.outcome as BattleMatch["outcome"],
        xpEarned: m.xpEarned,
        playedAtMs: m.playedAt.getTime(),
      }))
    },

    async startMatch(
      userId: string,
      input: { subjectId?: string; topicId?: string; questionCount: number }
    ) {
      const stripQuestionForStart = (q: Question) => ({
        id: q.id,
        statement: q.statement,
        options: q.options.map((o) => ({
          optionKey: o.optionKey,
          label: o.label,
          order: o.order,
        })),
      })

      if (isMemoryTestMode()) {
        const platform = getPlatformState()
        const published = platform.questions.filter(
          (q) => q.status === "PUBLISHED"
        )
        let pool = published
        if (input.topicId) {
          const byTopic = pool.filter((q) => q.topicId === input.topicId)
          if (byTopic.length > 0) pool = byTopic
        } else if (input.subjectId) {
          const topicIds = new Set(
            platform.topics
              .filter((t) => t.subjectId === input.subjectId)
              .map((t) => t.id)
          )
          const bySubject = pool.filter((q) => topicIds.has(q.topicId))
          if (bySubject.length > 0) pool = bySubject
        }
        const selected = pool.slice(
          0,
          Math.min(input.questionCount, pool.length)
        )
        const subject = platform.subjects.find((s) => s.id === input.subjectId)
        const topic = platform.topics.find((t) => t.id === input.topicId)
        const battleId = `bat_${randomUUID().slice(0, 10)}`
        const opponent = {
          name: "Vittimul Practice Bot",
          handle: "@practice_bot",
        }
        const subjectName = subject?.name ?? "Mixed Track"
        const topicName = topic?.name ?? "All Chapters"
        const battleToken = signBattleSession({
          battleId,
          userId,
          opponentName: opponent.name,
          opponentHandle: opponent.handle,
          subjectName,
          topicName,
          questionIds: selected.map((q) => q.id),
        })
        return {
          battleId,
          battleToken,
          opponent,
          subjectName,
          topicName,
          questions: selected.map(stripQuestionForStart),
        }
      }

      const poolLimit = Math.min(Math.max(input.questionCount * 3, 30), 100)
      let pool = await loadPrismaQuestionsWithOptions({
        topicId: input.topicId,
        subjectId: input.subjectId,
        limit: poolLimit,
      })
      if (pool.length === 0) {
        pool = await loadPrismaQuestionsWithOptions({ limit: poolLimit })
      }
      const selected = pool.slice(0, Math.min(input.questionCount, pool.length))

      const [subjectRow, topicRow] = await Promise.all([
        input.subjectId
          ? prisma.subject.findFirst({
              where: { id: input.subjectId, deletedAt: null },
            })
          : Promise.resolve(null),
        input.topicId
          ? prisma.topic.findFirst({
              where: { id: input.topicId, deletedAt: null },
            })
          : Promise.resolve(null),
      ])

      // Transparent AI practice bot personas (never impersonate real users without consent)
      const PRACTICE_BOTS = [
        { name: "BCS Practice Bot", handle: "@bcs_bot" },
        { name: "Bank Drill Bot", handle: "@bank_bot" },
        { name: "Rapid Recall Bot", handle: "@recall_bot" },
        { name: "Mastery Sparring Bot", handle: "@sparring_bot" },
      ] as const
      const pickedBot =
        PRACTICE_BOTS[Math.floor(Math.random() * PRACTICE_BOTS.length)]!
      const opponentName = pickedBot.name
      const opponentHandle = pickedBot.handle
      const subjectName = subjectRow?.name ?? "Mixed Track"
      const topicName = topicRow?.name ?? "All Chapters"
      const battleId = `bat_${randomUUID().slice(0, 10)}`
      const battleToken = signBattleSession({
        battleId,
        userId,
        opponentName,
        opponentHandle,
        subjectName,
        topicName,
        questionIds: selected.map((q) => q.id),
      })

      return {
        battleId,
        battleToken,
        opponent: {
          name: opponentName,
          handle: opponentHandle,
        },
        subjectName,
        topicName,
        questions: selected.map(stripQuestionForStart),
      }
    },

    async checkAnswer(
      userId: string,
      battleToken: string,
      questionId: string,
      optionKey: OptionKey
    ): Promise<
      | {
          ok: true
          data: {
            questionId: string
            correctOptionKey: OptionKey
            isCorrect: boolean
            explanation: string
            opponentGotIt: boolean
          }
        }
      | { ok: false; status: number; code: string; message: string }
    > {
      const claims = verifyBattleSession(battleToken, userId)
      if (!claims) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_BATTLE_TOKEN",
          message: "Battle session is invalid or expired.",
        }
      }
      const qIndex = claims.questionIds.indexOf(questionId)
      if (qIndex === -1) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_BATTLE_QUESTION",
          message: "Question does not belong to this battle.",
        }
      }

      let question: {
        explanation: string
        options: Array<{ optionKey: string; isCorrect: boolean }>
      } | null = null

      if (isMemoryTestMode()) {
        const found = getPlatformState().questions.find(
          (q) => q.id === questionId && q.status === "PUBLISHED"
        )
        question = found
          ? { explanation: found.explanation, options: found.options }
          : null
      } else {
        const row = await prisma.question.findFirst({
          where: { id: questionId, status: "PUBLISHED", deletedAt: null },
          select: {
            explanation: true,
            options: { select: { optionKey: true, isCorrect: true } },
          },
        })
        question = row
          ? { explanation: row.explanation ?? "", options: row.options }
          : null
      }

      if (!question) {
        return {
          ok: false,
          status: 404,
          code: "QUESTION_NOT_FOUND",
          message: "Battle question not found.",
        }
      }
      const correctOpt = question.options.find((o) => o.isCorrect)
      if (!correctOpt) {
        return {
          ok: false,
          status: 500,
          code: "QUESTION_KEY_MISSING",
          message: "Answer key is unavailable for this question.",
        }
      }

      // Lock the user's first choice per (battleId, questionId) to close ANSWER -> COMPLETE oracle
      const battleLockRef = globalThis as typeof globalThis & {
        __vittimulBattleLockedAnswers?: Map<
          string,
          { answers: Map<string, OptionKey>; expMs: number }
        >
      }
      const lockStore =
        battleLockRef.__vittimulBattleLockedAnswers ??
        (battleLockRef.__vittimulBattleLockedAnswers = new Map())
      let lockEntry = lockStore.get(claims.battleId)
      if (!lockEntry) {
        const now = Date.now()
        evictMapFifo(lockStore, (v) => v.expMs <= now)
        lockEntry = { answers: new Map(), expMs: claims.expMs }
        lockStore.set(claims.battleId, lockEntry)
      }
      const effectiveKey = lockEntry.answers.get(questionId) ?? optionKey
      if (!lockEntry.answers.has(questionId)) {
        lockEntry.answers.set(questionId, optionKey)
      }

      return {
        ok: true,
        data: {
          questionId,
          correctOptionKey: correctOpt.optionKey as OptionKey,
          isCorrect: correctOpt.optionKey === effectiveKey,
          explanation: question.explanation,
          opponentGotIt: computeBattleOpponentCorrect(
            claims.battleId,
            questionId,
            qIndex
          ),
        },
      }
    },

    async completeMatch(
      userId: string,
      userName: string,
      battleToken: string,
      submittedAnswers: Array<{ questionId: string; optionKey: OptionKey }>
    ): Promise<
      | { ok: true; match: BattleMatch }
      | { ok: false; status: number; code: string; message: string }
    > {
      const claims = verifyBattleSession(battleToken, userId)
      if (!claims) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_BATTLE_TOKEN",
          message: "Battle session is invalid or expired.",
        }
      }

      // Single-use replay guard (bounded in-process set; backed by Redis/DB in multi-instance setups)
      const globalRef = globalThis as typeof globalThis & {
        __vittimulCompletedBattles?: Map<string, number>
      }
      const completedMap =
        globalRef.__vittimulCompletedBattles ??
        (globalRef.__vittimulCompletedBattles = new Map<string, number>())
      const nowMs = Date.now()
      evictMapFifo(completedMap, (exp) => exp <= nowMs)
      if (completedMap.has(claims.battleId)) {
        return {
          ok: false,
          status: 409,
          code: "BATTLE_ALREADY_COMPLETED",
          message: "This battle has already been recorded.",
        }
      }

      // Server-side grading directly from authoritative answer keys & server-locked first choices
      const battleLockRef = globalThis as typeof globalThis & {
        __vittimulBattleLockedAnswers?: Map<
          string,
          { answers: Map<string, OptionKey>; expMs: number }
        >
      }
      const lockedAnswers =
        battleLockRef.__vittimulBattleLockedAnswers?.get(claims.battleId)
          ?.answers ?? new Map<string, OptionKey>()
      const answerByQid = new Map(
        submittedAnswers.map((a) => [a.questionId, a.optionKey])
      )
      const keyMap = new Map<string, string>()

      if (isMemoryTestMode()) {
        for (const q of getPlatformState().questions) {
          if (!claims.questionIds.includes(q.id)) continue
          const correct = q.options.find((o) => o.isCorrect)
          if (correct) keyMap.set(q.id, correct.optionKey)
        }
      } else {
        const rows = await prisma.question.findMany({
          where: {
            id: { in: claims.questionIds },
            status: "PUBLISHED",
            deletedAt: null,
          },
          select: {
            id: true,
            options: { select: { optionKey: true, isCorrect: true } },
          },
        })
        for (const row of rows) {
          const correct = row.options.find((o) => o.isCorrect)
          if (correct) keyMap.set(row.id, correct.optionKey)
        }
      }

      let userScore = 0
      let opponentScore = 0
      claims.questionIds.forEach((qid, idx) => {
        const correctKey = keyMap.get(qid)
        const gradedKey = lockedAnswers.get(qid) ?? answerByQid.get(qid)
        if (correctKey && gradedKey === correctKey) {
          userScore += 1
        }
        if (computeBattleOpponentCorrect(claims.battleId, qid, idx)) {
          opponentScore += 1
        }
      })

      const questionCount = claims.questionIds.length
      const outcome: BattleMatch["outcome"] =
        userScore > opponentScore
          ? "WIN"
          : userScore < opponentScore
            ? "LOSS"
            : "DRAW"
      const rawXp =
        outcome === "WIN"
          ? 35 + userScore * 3
          : outcome === "DRAW"
            ? 20 + userScore * 2
            : 10 + userScore

      if (isMemoryTestMode()) {
        const match: BattleMatch = {
          id: claims.battleId,
          userId,
          userName,
          opponentName: claims.opponentName,
          opponentHandle: claims.opponentHandle,
          subjectName: claims.subjectName,
          topicName: claims.topicName,
          questionCount,
          userScore,
          opponentScore,
          outcome,
          xpEarned: rawXp,
          playedAtMs: nowMs,
        }
        getHubState().battleMatches.unshift(match)
        completedMap.set(claims.battleId, claims.expMs)
        battleLockRef.__vittimulBattleLockedAnswers?.delete(claims.battleId)
        pushUserNotification(userId, {
          title:
            outcome === "WIN"
              ? `Battle Victory vs ${claims.opponentName}`
              : `Battle Completed vs ${claims.opponentName}`,
          body: `Final score ${userScore}-${opponentScore} in ${claims.subjectName} (+${rawXp} XP).`,
          href: "/challenges",
        })
        return { ok: true, match }
      }

      // Cap XP-awarding battles per Asia/Dhaka day to prevent infinite leaderboard farming
      const dayStart = getDhakaStartOfTodayUtc()
      const battlesToday = await prisma.battleMatch.count({
        where: { userId, playedAt: { gte: dayStart } },
      })
      const xpEarned = battlesToday < 20 ? rawXp : 0

      // Use claims.battleId as durable primary key so MySQL rejects cross-restart/multi-instance replays atomically
      let created: { id: string; playedAt: Date }
      try {
        created = await prisma.battleMatch.create({
          data: {
            id: claims.battleId,
            userId,
            opponentName: claims.opponentName,
            opponentHandle: claims.opponentHandle,
            subjectName: claims.subjectName,
            topicName: claims.topicName,
            questionCount,
            userScore,
            opponentScore,
            outcome,
            xpEarned,
          },
          select: { id: true, playedAt: true },
        })
      } catch (err) {
        if (
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          (err as { code?: string }).code === "P2002"
        ) {
          return {
            ok: false,
            status: 409,
            code: "BATTLE_ALREADY_COMPLETED",
            message: "This battle has already been recorded.",
          }
        }
        throw err
      }

      completedMap.set(claims.battleId, claims.expMs)
      battleLockRef.__vittimulBattleLockedAnswers?.delete(claims.battleId)

      await Promise.all([
        prisma.user.update({
          where: { id: userId },
          data: {
            ...(xpEarned > 0
              ? { contributorPoints: { increment: xpEarned } }
              : {}),
            lastActiveAt: new Date(),
          },
        }),
        bumpDailyActivityPrisma(
          userId,
          questionCount,
          Math.max(60, questionCount * 20)
        ),
        prisma.notification.create({
          data: {
            userId,
            type: "BATTLE_RESULT",
            title:
              outcome === "WIN"
                ? `Battle Victory vs ${claims.opponentName}`
                : `Battle Completed vs ${claims.opponentName}`,
            body:
              xpEarned > 0
                ? `Final score ${userScore}-${opponentScore} in ${claims.subjectName} (+${xpEarned} XP).`
                : `Final score ${userScore}-${opponentScore} in ${claims.subjectName} (daily XP cap reached).`,
            data: { href: "/challenges" },
          },
        }),
      ])

      void invalidateCacheByPrefix("leaderboard:")

      return {
        ok: true,
        match: {
          id: created.id,
          userId,
          userName,
          opponentName: claims.opponentName,
          opponentHandle: claims.opponentHandle,
          subjectName: claims.subjectName,
          topicName: claims.topicName,
          questionCount,
          userScore,
          opponentScore,
          outcome,
          xpEarned,
          playedAtMs: created.playedAt.getTime(),
        },
      }
    },
  },

  aiTutor: {
    async listSessions(userId: string): Promise<{
      sessions: AiTutorSession[]
      usageCount: number
      dailyLimit: number
    }> {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        let existing = hub.aiSessions.filter((s) => s.userId === userId)
        if (existing.length === 0) {
          const now = Date.now()
          const fresh: AiTutorSession = {
            id: `ais_${randomUUID().slice(0, 10)}`,
            userId,
            title: "New Conversation",
            messages: [],
            createdAtMs: now,
            updatedAtMs: now,
          }
          hub.aiSessions.unshift(fresh)
          existing = [fresh]
        }
        const usageCount = existing.reduce(
          (sum, s) => sum + s.messages.filter((m) => m.role === "user").length,
          0
        )
        return { sessions: existing, usageCount, dailyLimit: 50 }
      }

      let rows = await prisma.aiTutorSession.findMany({
        where: { userId },
        include: {
          messages: { orderBy: { createdAt: "desc" }, take: 60 },
        },
        orderBy: { updatedAt: "desc" },
        take: 30,
      })

      if (rows.length === 0) {
        const created = await prisma.aiTutorSession.create({
          data: { userId, title: "New Conversation" },
          include: { messages: true },
        })
        rows = [created]
      }

      const sessions: AiTutorSession[] = rows.map((s) => ({
        id: s.id,
        userId: s.userId,
        title: s.title,
        createdAtMs: s.createdAt.getTime(),
        updatedAtMs: s.updatedAt.getTime(),
        messages: [...s.messages].reverse().map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          relatedTopic: m.relatedTopic ?? undefined,
          createdAtMs: m.createdAt.getTime(),
        })),
      }))

      const usageCount = sessions.reduce(
        (sum, s) => sum + s.messages.filter((m) => m.role === "user").length,
        0
      )
      return { sessions, usageCount, dailyLimit: 50 }
    },

    async createSession(userId: string): Promise<AiTutorSession> {
      if (isMemoryTestMode()) {
        const now = Date.now()
        const session: AiTutorSession = {
          id: `ais_${randomUUID().slice(0, 10)}`,
          userId,
          title: "New Conversation",
          messages: [],
          createdAtMs: now,
          updatedAtMs: now,
        }
        getHubState().aiSessions.unshift(session)
        return session
      }

      const created = await prisma.aiTutorSession.create({
        data: { userId, title: "New Conversation" },
      })
      return {
        id: created.id,
        userId: created.userId,
        title: created.title,
        messages: [],
        createdAtMs: created.createdAt.getTime(),
        updatedAtMs: created.updatedAt.getTime(),
      }
    },

    async sendMessage(
      userId: string,
      sessionId: string | undefined,
      message: string
    ) {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const now = Date.now()
        let session = sessionId
          ? hub.aiSessions.find(
              (s) => s.id === sessionId && s.userId === userId
            )
          : undefined
        if (!session) {
          session = {
            id: `ais_${randomUUID().slice(0, 10)}`,
            userId,
            title: message.slice(0, 42),
            messages: [],
            createdAtMs: now,
            updatedAtMs: now,
          }
          hub.aiSessions.unshift(session)
        }
        if (session.messages.length === 0) {
          session.title =
            message.length > 42 ? `${message.slice(0, 42)}…` : message
        }
        session.messages.push({
          id: `aim_${randomUUID().slice(0, 10)}`,
          role: "user",
          content: message,
          createdAtMs: now,
        })
        const generated = generateLocalTutorReply(message)
        const reply = {
          id: `aim_${randomUUID().slice(0, 10)}`,
          role: "assistant" as const,
          content: generated.reply,
          relatedTopic: generated.relatedTopic,
          createdAtMs: Date.now(),
        }
        session.messages.push(reply)
        session.updatedAtMs = reply.createdAtMs
        hub.xpBonusByUser[userId] = (hub.xpBonusByUser[userId] ?? 0) + 2
        return { session, reply }
      }

      let dbSession = sessionId
        ? await prisma.aiTutorSession.findFirst({
            where: { id: sessionId, userId },
            select: {
              id: true,
              _count: { select: { messages: true } },
            },
          })
        : null

      const titleSnippet =
        message.length > 42 ? `${message.slice(0, 42)}…` : message

      if (!dbSession) {
        const created = await prisma.aiTutorSession.create({
          data: { userId, title: titleSnippet },
          select: { id: true },
        })
        dbSession = { id: created.id, _count: { messages: 0 } }
      } else if (dbSession._count.messages === 0) {
        await prisma.aiTutorSession.update({
          where: { id: dbSession.id },
          data: { title: titleSnippet },
        })
      }

      // Reserve the user message BEFORE calling any external AI provider so concurrent
      // requests immediately count against daily AI_TUTOR quota.
      await prisma.aiTutorMessage.create({
        data: {
          sessionId: dbSession.id,
          role: "user",
          content: message,
        },
      })

      // Ground response in live MySQL curriculum questions (never read demo memory store in production)
      const lower = message.toLowerCase()
      const keywords = lower
        .split(/\s+/)
        .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ""))
        .filter((w) => w.length >= 4)
        .slice(0, 4)

      let generated: { relatedTopic: string; reply: string } = {
        relatedTopic: "General Academic Assistant",
        reply:
          "I checked your curriculum bank and did not find an exact question match yet. Try including specific topic keywords (e.g. a chapter name, legal article, grammar rule, or math concept) or open Question Bank & Study Materials for full explanations.",
      }

      if (keywords.length > 0) {
        const matchedQ = await prisma.question.findFirst({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            ...excludeReservedLiveExamQuestionsWhere(),
            topic: { deletedAt: null, subject: { deletedAt: null } },
            OR: keywords.map((kw) => ({ statement: { contains: kw } })),
          },
          include: {
            options: true,
            topic: true,
          },
        })
        if (matchedQ) {
          const correctOpt = matchedQ.options.find((o) => o.isCorrect)
          generated = {
            relatedTopic: matchedQ.topic.name,
            reply:
              `From Your Curriculum Study Bank\n\n` +
              `Question: ${matchedQ.statement}\n\n` +
              (correctOpt
                ? `Correct Answer: (${correctOpt.optionKey}) ${correctOpt.label}\n\n`
                : "") +
              `Explanation: ${matchedQ.explanation ?? "Review this chapter in Study Materials."}`,
          }
        }
      }

      const aiApiKey = process.env.AI_TUTOR_API_KEY
      if (aiApiKey) {
        try {
          const model = process.env.AI_TUTOR_MODEL || "gemini-2.5-flash"
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
          const aiRes = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": aiApiKey,
            },
            signal: AbortSignal.timeout(12_000),
            body: JSON.stringify({
              systemInstruction: {
                parts: [
                  {
                    text: "You are Vittimul Study Assistant helping Bangladeshi BCS, Bank, NTRCA, and admission exam aspirants. Respond clearly in concise plain text (no raw Markdown hashes or LaTeX syntax). Match the user's language (Bangla or English).",
                  },
                ],
              },
              generationConfig: {
                maxOutputTokens: 1024,
              },
              contents: [{ role: "user", parts: [{ text: message }] }],
            }),
          })
          if (aiRes.ok) {
            const payload = (await aiRes.json()) as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string }> }
              }>
            }
            const text = payload.candidates?.[0]?.content?.parts
              ?.map((p) => p.text ?? "")
              .join("")
              .trim()
            if (text) {
              generated = {
                relatedTopic: generated.relatedTopic || "AI Study Assistant",
                reply: text.slice(0, 3000),
              }
            }
          }
        } catch {
          // Graceful fallback to MySQL curriculum assistant
        }
      }

      const dayStart = getDhakaStartOfTodayUtc()
      const assistantMsgsToday = await prisma.aiTutorMessage.count({
        where: {
          session: { userId },
          role: "assistant",
          createdAt: { gte: dayStart },
        },
      })

      const savedReply = await prisma.aiTutorMessage.create({
        data: {
          sessionId: dbSession.id,
          role: "assistant",
          content: generated.reply,
          relatedTopic: generated.relatedTopic ?? null,
        },
      })

      // Cap AI tutor XP to 10 XP/day (5 messages x 2 XP)
      if (assistantMsgsToday < 5) {
        await prisma.user.update({
          where: { id: userId },
          data: { contributorPoints: { increment: 2 } },
        })
      }

      const refreshed = await prisma.aiTutorSession.findUniqueOrThrow({
        where: { id: dbSession.id },
        include: {
          messages: { orderBy: { createdAt: "desc" }, take: 60 },
        },
      })

      const session: AiTutorSession = {
        id: refreshed.id,
        userId: refreshed.userId,
        title: refreshed.title,
        createdAtMs: refreshed.createdAt.getTime(),
        updatedAtMs: refreshed.updatedAt.getTime(),
        messages: [...refreshed.messages].reverse().map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          relatedTopic: m.relatedTopic ?? undefined,
          createdAtMs: m.createdAt.getTime(),
        })),
      }

      return {
        session,
        reply: {
          id: savedReply.id,
          role: "assistant" as const,
          content: savedReply.content,
          relatedTopic: savedReply.relatedTopic ?? undefined,
          createdAtMs: savedReply.createdAt.getTime(),
        },
      }
    },
  },

  community: {
    async getFeed(userId: string, tag?: string) {
      if (isMemoryTestMode()) {
        const hub = getHubState()
        const followingIds = getUserFollows(userId)
        const posts = tag
          ? hub.communityPosts.filter((p) =>
              p.tags.some((t) => t.toLowerCase() === tag)
            )
          : hub.communityPosts
        return {
          posts,
          reels: hub.studyReels,
          trendingTags: ["bcs", "constitution", "notes", "bank", "english"],
          risingStars: hub.risingStars,
          followingIds,
          followersCount: 12,
          followingCount: followingIds.length,
        }
      }

      const [postRows, reelRows, followRows, followerCount, topUsers] =
        await Promise.all([
          prisma.communityPost.findMany({
            include: {
              author: { select: { id: true, name: true } },
              likes: { where: { userId }, select: { userId: true } },
              bookmarks: { where: { userId }, select: { userId: true } },
              _count: { select: { likes: true } },
              comments: {
                include: {
                  author: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 20,
              },
            },
            orderBy: { createdAt: "desc" },
            take: tag ? 80 : 40,
          }),
          prisma.studyReel.findMany({
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 20,
          }),
          prisma.userFollow.findMany({
            where: { followerId: userId },
            select: { followingId: true },
            take: 500,
          }),
          prisma.userFollow.count({ where: { followingId: userId } }),
          prisma.user.findMany({
            where: {
              id: { not: userId },
              isActive: true,
              deletedAt: null,
            },
            orderBy: { contributorPoints: "desc" },
            take: 6,
            select: {
              id: true,
              name: true,
              targetTrack: true,
              contributorPoints: true,
              role: true,
            },
          }),
        ])

      const mappedPosts: CommunityPost[] = postRows.map((p) => {
        const likedByMe = p.likes.length > 0
        const bookmarkedByMe = p.bookmarks.length > 0
        return {
          id: p.id,
          authorId: p.authorId,
          authorName: p.author.name || "Aspirant",
          authorHandle: makeHandle(p.author.name),
          authorBadge: p.authorBadge,
          content: p.content,
          tags: asStringArray(p.tags),
          likedBy: likedByMe ? [userId] : [],
          likeCount: p._count.likes,
          likedByMe,
          bookmarkedBy: bookmarkedByMe ? [userId] : [],
          bookmarkedByMe,
          comments: [...p.comments].reverse().map((c) => ({
            id: c.id,
            authorId: c.authorId,
            authorName: c.author.name || "Aspirant",
            content: c.content,
            createdAtMs: c.createdAt.getTime(),
          })),
          createdAtMs: p.createdAt.getTime(),
        }
      })

      const tagCounts = new Map<string, number>()
      for (const p of mappedPosts) {
        for (const t of p.tags) {
          const norm = t.toLowerCase()
          tagCounts.set(norm, (tagCounts.get(norm) ?? 0) + 1)
        }
      }
      const trendingTags = Array.from(tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([k]) => k)

      const posts = tag
        ? mappedPosts
            .filter((p) =>
              p.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
            )
            .slice(0, 40)
        : mappedPosts

      const reels: StudyReel[] = reelRows.map((r) => ({
        id: r.id,
        authorName: r.author.name || "Aspirant",
        subject: r.subject,
        title: r.title,
        tip: r.tip,
        durationLabel: r.durationLabel,
        views: r.views,
        createdAtMs: r.createdAt.getTime(),
      }))

      const risingStars: RisingStar[] = topUsers.map((u) => ({
        id: u.id,
        name: u.name || "Aspirant",
        handle: makeHandle(u.name),
        badge:
          u.role === "ADMIN" || u.role === "SUPER_ADMIN"
            ? "Mentor"
            : `${u.targetTrack} Explorer`,
        points: u.contributorPoints,
        track: u.targetTrack,
      }))

      const followingIds = followRows.map((f) => f.followingId)

      return {
        posts,
        reels,
        trendingTags,
        risingStars,
        followingIds,
        followersCount: followerCount,
        followingCount: followingIds.length,
      }
    },

    async createPost(
      user: { id: string; name: string | null; email: string; role: string },
      content: string,
      tags: string[]
    ): Promise<CommunityPost> {
      const cleanTags = tags
        .map((t) => t.toLowerCase().replace(/^#/, ""))
        .filter(Boolean)
      const finalTags = cleanTags.length > 0 ? cleanTags : ["vittimul", "notes"]

      if (isMemoryTestMode()) {
        const hub = getHubState()
        const authorName =
          user.name || user.email.split("@")[0] || "Aspirant"
        const post: CommunityPost = {
          id: `post_${randomUUID().slice(0, 10)}`,
          authorId: user.id,
          authorName,
          authorHandle: makeHandle(user.name),
          authorBadge: user.role === "ADMIN" ? "Mentor" : "Aspirant",
          content,
          tags: finalTags,
          likedBy: [],
          bookmarkedBy: [],
          comments: [],
          createdAtMs: Date.now(),
        }
        hub.communityPosts.unshift(post)
        return post
      }

      const postDayStart = new Date()
      postDayStart.setUTCHours(0, 0, 0, 0)
      const postsToday = await prisma.communityPost.count({
        where: { authorId: user.id, createdAt: { gte: postDayStart } },
      })

      const created = await prisma.communityPost.create({
        data: {
          authorId: user.id,
          authorBadge: user.role === "ADMIN" ? "Mentor" : "Aspirant",
          content,
          tags: finalTags,
        },
        include: { author: { select: { name: true, email: true } } },
      })

      if (postsToday < 3) {
        await prisma.user.update({
          where: { id: user.id },
          data: { contributorPoints: { increment: 5 } },
        })
      }

      return {
        id: created.id,
        authorId: created.authorId,
        authorName:
          created.author.name ||
          created.author.email.split("@")[0] ||
          "Aspirant",
        authorHandle: makeHandle(created.author.name),
        authorBadge: created.authorBadge,
        content: created.content,
        tags: asStringArray(created.tags),
        likedBy: [],
        bookmarkedBy: [],
        comments: [],
        createdAtMs: created.createdAt.getTime(),
      }
    },

    async createReel(
      user: { id: string; name: string | null; email: string },
      input: { subject: string; title: string; tip: string }
    ): Promise<StudyReel> {
      if (isMemoryTestMode()) {
        const reel: StudyReel = {
          id: `reel_${randomUUID().slice(0, 10)}`,
          authorName: user.name || user.email.split("@")[0] || "Aspirant",
          subject: input.subject,
          title: input.title,
          tip: input.tip,
          durationLabel: "30s read",
          views: 1,
          createdAtMs: Date.now(),
        }
        getHubState().studyReels.unshift(reel)
        return reel
      }

      const reelDayStart = new Date()
      reelDayStart.setUTCHours(0, 0, 0, 0)
      const reelsToday = await prisma.studyReel.count({
        where: { authorId: user.id, createdAt: { gte: reelDayStart } },
      })

      const created = await prisma.studyReel.create({
        data: {
          authorId: user.id,
          subject: input.subject,
          title: input.title,
          tip: input.tip,
          durationLabel: "30s read",
          views: 1,
        },
        include: { author: { select: { name: true, email: true } } },
      })

      if (reelsToday < 3) {
        await prisma.user.update({
          where: { id: user.id },
          data: { contributorPoints: { increment: 8 } },
        })
      }

      return {
        id: created.id,
        authorName:
          created.author.name ||
          created.author.email.split("@")[0] ||
          "Aspirant",
        subject: created.subject,
        title: created.title,
        tip: created.tip,
        durationLabel: created.durationLabel,
        views: created.views,
        createdAtMs: created.createdAt.getTime(),
      }
    },

    async toggleFollow(userId: string, targetUserId: string) {
      if (isMemoryTestMode()) {
        const following = getUserFollows(userId)
        if (userId === targetUserId) {
          return {
            followingIds: [...following],
            followingCount: following.length,
          }
        }
        const idx = following.indexOf(targetUserId)
        if (idx >= 0) following.splice(idx, 1)
        else following.push(targetUserId)
        return {
          followingIds: [...following],
          followingCount: following.length,
        }
      }

      if (userId !== targetUserId) {
        try {
          const deleted = await prisma.userFollow.deleteMany({
            where: { followerId: userId, followingId: targetUserId },
          })
          if (deleted.count === 0) {
            const targetExists = await prisma.user.findFirst({
              where: { id: targetUserId, isActive: true, deletedAt: null },
              select: { id: true },
            })
            if (targetExists) {
              await prisma.userFollow.create({
                data: { followerId: userId, followingId: targetUserId },
              })
            }
          }
        } catch (err) {
          const code = (err as { code?: string })?.code
          if (code !== "P2002" && code !== "P2025") throw err
        }
      }

      const rows = await prisma.userFollow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
        take: 500,
      })
      const followingIds = rows.map((r) => r.followingId)
      return { followingIds, followingCount: followingIds.length }
    },

    async mutatePost(
      userId: string,
      userName: string,
      action: "TOGGLE_LIKE" | "TOGGLE_BOOKMARK" | "ADD_COMMENT",
      postId: string,
      commentContent?: string
    ): Promise<CommunityPost | null> {
      if (isMemoryTestMode()) {
        const post = getHubState().communityPosts.find((p) => p.id === postId)
        if (!post) return null
        if (action === "TOGGLE_LIKE") {
          const idx = post.likedBy.indexOf(userId)
          if (idx >= 0) post.likedBy.splice(idx, 1)
          else post.likedBy.push(userId)
        } else if (action === "TOGGLE_BOOKMARK") {
          const idx = post.bookmarkedBy.indexOf(userId)
          if (idx >= 0) post.bookmarkedBy.splice(idx, 1)
          else post.bookmarkedBy.push(userId)
        } else if (commentContent) {
          post.comments.push({
            id: `cmt_${randomUUID().slice(0, 10)}`,
            authorId: userId,
            authorName: userName,
            content: commentContent,
            createdAtMs: Date.now(),
          })
        }
        return post
      }

      const exists = await prisma.communityPost.findUnique({
        where: { id: postId },
      })
      if (!exists) return null

      if (action === "TOGGLE_LIKE") {
        try {
          const deleted = await prisma.communityPostLike.deleteMany({
            where: { postId, userId },
          })
          if (deleted.count === 0) {
            await prisma.communityPostLike.create({ data: { postId, userId } })
          }
        } catch (err) {
          const code = (err as { code?: string })?.code
          if (code !== "P2002" && code !== "P2025") throw err
        }
      } else if (action === "TOGGLE_BOOKMARK") {
        try {
          const deleted = await prisma.communityPostBookmark.deleteMany({
            where: { postId, userId },
          })
          if (deleted.count === 0) {
            await prisma.communityPostBookmark.create({
              data: { postId, userId },
            })
          }
        } catch (err) {
          const code = (err as { code?: string })?.code
          if (code !== "P2002" && code !== "P2025") throw err
        }
      } else if (commentContent) {
        await prisma.communityComment.create({
          data: { postId, authorId: userId, content: commentContent },
        })
      }

      const updated = await prisma.communityPost.findUniqueOrThrow({
        where: { id: postId },
        include: {
          author: { select: { name: true } },
          likes: { where: { userId }, select: { userId: true } },
          bookmarks: { where: { userId }, select: { userId: true } },
          _count: { select: { likes: true } },
          comments: {
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      })

      const likedByMe = updated.likes.length > 0
      const bookmarkedByMe = updated.bookmarks.length > 0

      return {
        id: updated.id,
        authorId: updated.authorId,
        authorName: updated.author.name || "Aspirant",
        authorHandle: makeHandle(updated.author.name),
        authorBadge: updated.authorBadge,
        content: updated.content,
        tags: asStringArray(updated.tags),
        likedBy: likedByMe ? [userId] : [],
        likeCount: updated._count.likes,
        likedByMe,
        bookmarkedBy: bookmarkedByMe ? [userId] : [],
        bookmarkedByMe,
        comments: [...updated.comments].reverse().map((c) => ({
          id: c.id,
          authorId: c.authorId,
          authorName: c.author.name || "Aspirant",
          content: c.content,
          createdAtMs: c.createdAt.getTime(),
        })),
        createdAtMs: updated.createdAt.getTime(),
      }
    },
  },

  messages: {
    async listThreads(userId: string, q?: string): Promise<ChatThread[]> {
      if (isMemoryTestMode()) {
        const threads = getUserChatThreads(userId)
        if (!q) return threads
        const lower = q.toLowerCase()
        return threads.filter(
          (t) =>
            t.participantName.toLowerCase().includes(lower) ||
            t.participantHandle.toLowerCase().includes(lower)
        )
      }

      const rows = await prisma.chatThread.findMany({
        where: { ownerId: userId },
        include: { messages: { orderBy: { createdAt: "desc" }, take: 60 } },
        orderBy: { updatedAt: "desc" },
        take: 40,
      })

      const mapped: ChatThread[] = rows.map((t) => ({
        id: t.id,
        participantName: t.participantName,
        participantHandle: t.participantHandle,
        participantBadge: t.participantBadge,
        online: t.online,
        isGroup: t.isGroup,
        lastMessagePreview: t.lastMessagePreview,
        unreadCount: t.unreadCount,
        messages: [...t.messages].reverse().map((m) => ({
          id: m.id,
          senderId: m.senderId ?? "peer",
          senderName: m.senderName,
          content: m.content,
          createdAtMs: m.createdAt.getTime(),
        })),
      }))

      if (!q) return mapped
      const lower = q.toLowerCase()
      return mapped.filter(
        (t) =>
          t.participantName.toLowerCase().includes(lower) ||
          t.participantHandle.toLowerCase().includes(lower)
      )
    },

    async sendMessage(
      userId: string,
      senderName: string,
      threadId: string,
      content: string
    ) {
      if (isMemoryTestMode()) {
        const threads = getUserChatThreads(userId)
        const thread = threads.find((t) => t.id === threadId)
        if (!thread) return null
        const message = {
          id: `msg_${randomUUID().slice(0, 10)}`,
          senderId: userId,
          senderName,
          content,
          createdAtMs: Date.now(),
        }
        thread.messages.push(message)
        thread.lastMessagePreview = content
        thread.unreadCount = 0
        return { thread, message }
      }

      const existing = await prisma.chatThread.findFirst({
        where: { id: threadId, ownerId: userId },
      })
      if (!existing) return null

      const msg = await prisma.chatMessage.create({
        data: {
          threadId,
          senderId: userId,
          senderName,
          content,
        },
      })

      const updated = await prisma.chatThread.update({
        where: { id: threadId },
        data: {
          lastMessagePreview: content.slice(0, 250),
          unreadCount: 0,
        },
        include: { messages: { orderBy: { createdAt: "desc" }, take: 60 } },
      })

      return {
        thread: {
          id: updated.id,
          participantName: updated.participantName,
          participantHandle: updated.participantHandle,
          participantBadge: updated.participantBadge,
          online: updated.online,
          isGroup: updated.isGroup,
          lastMessagePreview: updated.lastMessagePreview,
          unreadCount: updated.unreadCount,
          messages: [...updated.messages].reverse().map((m) => ({
            id: m.id,
            senderId: m.senderId ?? "peer",
            senderName: m.senderName,
            content: m.content,
            createdAtMs: m.createdAt.getTime(),
          })),
        },
        message: {
          id: msg.id,
          senderId: userId,
          senderName: msg.senderName,
          content: msg.content,
          createdAtMs: msg.createdAt.getTime(),
        },
      }
    },
  },

  leaderboard: {
    async get(
      currentUser: { id: string; name: string | null; email: string },
      track?: string,
      limit = 25
    ) {
      if (isMemoryTestMode()) {
        const res = buildLeaderboard(currentUser, track)
        return {
          track: track ?? "ALL",
          totalLearners: Math.max(1008, res.entries.length),
          entries: res.entries,
          currentUserRank: res.currentUserRank,
          currentUserEntry: res.currentUserEntry,
        }
      }

      const normalizedTrack =
        track && track !== "ALL"
          ? track.toUpperCase().includes("BCS")
            ? "BCS"
            : track.toUpperCase().includes("BANK")
              ? "BANK"
              : track.toUpperCase().includes("NTRCA")
                ? "NTRCA"
                : track.toUpperCase().includes("PRIMARY")
                  ? "PRIMARY"
                  : "GENERAL"
          : null

      const takeLimit = Math.min(Math.max(Math.trunc(limit), 1), 50)
      const baseWhere = {
        isActive: true,
        deletedAt: null,
        ...(normalizedTrack
          ? { targetTrack: normalizedTrack as Exam["targetTrack"] }
          : {}),
      }

      const [users, totalMatchingUsers] = await getOrSetCache(
        `leaderboard:${normalizedTrack ?? "ALL"}:${takeLimit}`,
        30,
        () =>
          Promise.all([
            prisma.user.findMany({
              where: baseWhere,
              select: {
                id: true,
                name: true,
                targetTrack: true,
                contributorPoints: true,
                streakDays: true,
              },
              orderBy: { contributorPoints: "desc" },
              take: takeLimit,
            }),
            prisma.user.count({ where: baseWhere }),
          ])
      )

      const hasCurrentInTop = users.some((u) => u.id === currentUser.id)
      const currentUserRow = !hasCurrentInTop
        ? await prisma.user.findUnique({
            where: { id: currentUser.id },
            select: {
              id: true,
              name: true,
              targetTrack: true,
              contributorPoints: true,
              streakDays: true,
            },
          })
        : null

      const allStatUserIds = Array.from(
        new Set([
          ...users.map((u) => u.id),
          ...(currentUserRow ? [currentUserRow.id] : []),
        ])
      )

      const [attemptAggs, battleAggs] =
        allStatUserIds.length > 0
          ? await Promise.all([
              prisma.$queryRaw<
                Array<{
                  userId: string
                  examsTaken: bigint | number
                  totalCorrect: bigint | number
                  totalWrong: bigint | number
                }>
              >`
                SELECT
                  userId,
                  COUNT(*) AS examsTaken,
                  COALESCE(SUM(totalCorrect), 0) AS totalCorrect,
                  COALESCE(SUM(totalWrong), 0) AS totalWrong
                FROM exam_attempts
                WHERE userId IN (${Prisma.join(allStatUserIds)})
                  AND submittedAt IS NOT NULL
                GROUP BY userId
              `,
              prisma.$queryRaw<
                Array<{
                  userId: string
                  battlesWon: bigint | number
                  userScoreSum: bigint | number
                  questionCountSum: bigint | number
                }>
              >`
                SELECT
                  userId,
                  SUM(CASE WHEN outcome = 'WIN' THEN 1 ELSE 0 END) AS battlesWon,
                  COALESCE(SUM(userScore), 0) AS userScoreSum,
                  COALESCE(SUM(questionCount), 0) AS questionCountSum
                FROM battle_matches
                WHERE userId IN (${Prisma.join(allStatUserIds)})
                GROUP BY userId
              `,
            ])
          : [[], []]

      const attByUser = new Map(attemptAggs.map((a) => [a.userId, a]))
      const batByUser = new Map(battleAggs.map((b) => [b.userId, b]))

      const mapUserToEntry = (
        u: (typeof users)[number]
      ): LeaderboardEntry => {
        const att = attByUser.get(u.id)
        const bat = batByUser.get(u.id)
        const attCorrect = Number(att?.totalCorrect ?? 0)
        const attTotal = attCorrect + Number(att?.totalWrong ?? 0)
        const batCorrect = Number(bat?.userScoreSum ?? 0)
        const batTotal = Number(bat?.questionCountSum ?? 0)
        const answered = attTotal + batTotal
        const accuracy =
          answered > 0
            ? Math.round(((attCorrect + batCorrect) / answered) * 100)
            : 0

        return {
          userId: u.id,
          name: u.name || "Aspirant",
          handle: makeHandle(u.name),
          track: u.targetTrack,
          points: Math.max(1, u.contributorPoints),
          accuracy,
          examsTaken: Number(att?.examsTaken ?? 0),
          battlesWon: Number(bat?.battlesWon ?? 0),
          streakDays: Math.max(1, u.streakDays),
        }
      }

      const entries: LeaderboardEntry[] = users.map(mapUserToEntry)
      const rankIdx = entries.findIndex((e) => e.userId === currentUser.id)
      const currentUserEntry: LeaderboardEntry =
        rankIdx >= 0
          ? entries[rankIdx]!
          : currentUserRow
            ? mapUserToEntry(currentUserRow)
            : {
                userId: currentUser.id,
                name: currentUser.name || currentUser.email,
                handle: makeHandle(currentUser.name),
                track: "BCS",
                points: 1,
                accuracy: 0,
                examsTaken: 0,
                battlesWon: 0,
                streakDays: 1,
              }

      const currentUserRank =
        rankIdx >= 0
          ? rankIdx + 1
          : (await prisma.user.count({
              where: {
                ...baseWhere,
                contributorPoints: { gt: currentUserRow?.contributorPoints ?? 0 },
              },
            })) + 1

      return {
        track: track ?? "ALL",
        totalLearners: Math.max(totalMatchingUsers, entries.length),
        entries,
        currentUserRank,
        currentUserEntry,
      }
    },
  },

  notifications: {
    async list(userId: string) {
      const result = await listNotifications(userId, { limit: 25 })
      return {
        notifications: result.notifications,
        unreadCount: result.unreadCount,
      }
    },

    async markAllRead(userId: string) {
      return markAllNotificationsRead(userId)
    },
  },

  workspace: {
    async getShellSummary(currentUser: {
      id: string
      name: string | null
      email: string
      role?: string | null
    }) {
      const computeStudentCode = (id: string) => {
        let h = 0
        for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
        return `VM-${1000 + (h % 9000)}`
      }
      const isStaffUser =
        currentUser.role === "ADMIN" ||
        currentUser.role === "SUPER_ADMIN" ||
        currentUser.role === "MODERATOR" ||
        currentUser.role === "TEACHER" ||
        currentUser.role === "INSTRUCTOR"
      if (isMemoryTestMode()) {
        const lb = buildLeaderboard(currentUser)
        const platform = getPlatformState()
        const notifications = getUserNotifications(currentUser.id)
        const nowMs = Date.now()
        const liveExams = platform.exams.filter((e) =>
          isLiveExamActiveInMemory(e, currentUser.id, nowMs)
        )
        const activeLiveCategoryCodes = Array.from(
          new Set(
            liveExams.map((e) =>
              (e.categoryCode ?? e.targetTrack).toUpperCase()
            )
          )
        )
        const publishedQuestionIds = new Set(
          platform.questions
            .filter((q) => q.status === "PUBLISHED")
            .map((q) => q.id)
        )
        const dueReviewCount = Object.values(
          getUserProgressMap(currentUser.id)
        ).filter(
          (p) =>
            p.nextReviewAtMs <= nowMs &&
            publishedQuestionIds.has(p.questionId) &&
            (p.lastReviewedAtMs !== null ||
              p.repetitions > 0 ||
              p.mistakeCount > 0 ||
              !p.isBookmarked)
        ).length
        const pendingReportCount = isStaffUser
          ? platform.reports.filter((r) => r.status === "PENDING").length
          : 0
        return {
          xp: lb.currentUserEntry.points,
          streakDays: lb.currentUserEntry.streakDays,
          studentCode: computeStudentCode(currentUser.id),
          liveExamCount: liveExams.length,
          dueReviewCount,
          pendingReportCount,
          activeLiveCategoryCodes,
          notifications,
          unreadNotificationCount: notifications.filter((n) => !n.read).length,
        }
      }

      const now = new Date()
      const activeLiveWhere = buildActiveLiveExamsWhere(currentUser.id, now)

      const [
        userRow,
        notificationData,
        liveExamCount,
        liveExams,
        dueReviewCount,
        pendingReportCount,
      ] = await Promise.all([
        prisma.user.findUnique({
          where: { id: currentUser.id },
          select: {
            contributorPoints: true,
            streakDays: true,
            studentCode: true,
          },
        }),
        ensureStarterNotificationsPrisma(currentUser.id),
        prisma.exam.count({ where: activeLiveWhere }),
        prisma.exam.findMany({
          where: activeLiveWhere,
          select: {
            targetTrack: true,
            categoryRef: { select: { code: true } },
          },
          take: 200,
        }),
        prisma.userQuestionProgress.count({
          where: {
            userId: currentUser.id,
            nextReviewAt: { lte: now },
            OR: [
              { lastReviewedAt: { not: null } },
              { repetitions: { gt: 0 } },
              { mistakeCount: { gt: 0 } },
              { isBookmarked: false },
            ],
            question: {
              status: "PUBLISHED",
              deletedAt: null,
              AND: [excludeReservedLiveExamQuestionsWhere(now)],
            },
          },
        }),
        isStaffUser
          ? prisma.questionReport.count({ where: { status: "PENDING" } })
          : Promise.resolve(0),
      ])

      const activeLiveCategoryCodes = Array.from(
        new Set(
          liveExams.map((e) =>
            (e.categoryRef?.code ?? e.targetTrack).toUpperCase()
          )
        )
      )

      return {
        xp: Math.max(1, userRow?.contributorPoints ?? 1),
        streakDays: Math.max(1, userRow?.streakDays ?? 1),
        studentCode: userRow?.studentCode ?? computeStudentCode(currentUser.id),
        liveExamCount,
        dueReviewCount,
        pendingReportCount,
        activeLiveCategoryCodes,
        notifications: notificationData.notifications,
        unreadNotificationCount: notificationData.unreadCount,
      }
    },

    async getSummary(
      currentUser: { id: string; name: string | null; email: string },
      track?: string,
      days = 7
    ) {
      const safeDays = days === 14 || days === 30 ? days : 7
      if (isMemoryTestMode()) {
        const platform = getPlatformState()
        const hub = getHubState()
        const dailyOutput = buildDailyOutput(currentUser.id)
        const lb = buildLeaderboard(currentUser, track)
        const notifications = getUserNotifications(currentUser.id)
        const nowMs = Date.now()
        const liveExamCount = platform.exams.filter((e) =>
          isLiveExamActiveInMemory(e, currentUser.id, nowMs)
        ).length
        const totalQuestions =
          platform.questions.filter((q) => q.status === "PUBLISHED").length +
          hub.questionBankFolders.reduce((sum, f) => sum + f.totalQuestions, 0)
        return {
          xp: lb.currentUserEntry.points,
          streakDays: lb.currentUserEntry.streakDays,
          accuracy: lb.currentUserEntry.accuracy,
          rank: lb.currentUserRank,
          liveExamCount,
          totalQuestions,
          dailyOutput,
          topLeaderboard: lb.entries.slice(0, 3),
          currentUserEntry: lb.currentUserEntry,
          notifications,
          unreadNotificationCount: notifications.filter((n) => !n.read).length,
          recentActivities: [],
        }
      }

      const now = new Date()
      const todayDhaka = getDhakaDateForDb()
      const startDay = new Date(todayDhaka)
      startDay.setUTCDate(startDay.getUTCDate() - (safeDays - 1))

      const [
        lb,
        notificationData,
        activityRows,
        liveExamCount,
        publishedQCount,
        folderAgg,
        recentAttempts,
        recentBattles,
      ] = await Promise.all([
        this.getLeaderboardForSummary(currentUser, track),
        ensureStarterNotificationsPrisma(currentUser.id),
        prisma.dailyLearningActivity.findMany({
          where: { userId: currentUser.id, day: { gte: startDay } },
        }),
        prisma.exam.count({
          where: buildActiveLiveExamsWhere(currentUser.id, now),
        }),
        prisma.question.count({
          where: { status: "PUBLISHED", deletedAt: null },
        }),
        prisma.questionBankFolder.aggregate({
          where: { parentId: null, deletedAt: null },
          _sum: { totalQuestions: true },
        }),
        prisma.examAttempt.findMany({
          where: { userId: currentUser.id, submittedAt: { not: null } },
          include: {
            exam: {
              select: { title: true, type: true, status: true, endsAt: true },
            },
          },
          orderBy: { submittedAt: "desc" },
          take: 4,
        }),
        prisma.battleMatch.findMany({
          where: { userId: currentUser.id },
          orderBy: { playedAt: "desc" },
          take: 4,
        }),
      ])

      const byIso = new Map(
        activityRows.map((r) => [r.day.toISOString().slice(0, 10), r])
      )
      const dailyOutput: DailyOutputPoint[] = []
      for (let offset = safeDays - 1; offset >= 0; offset--) {
        const d = new Date(todayDhaka)
        d.setUTCDate(d.getUTCDate() - offset)
        const iso = d.toISOString().slice(0, 10)
        const row = byIso.get(iso)
        dailyOutput.push({
          dayLabel: String(d.getUTCDate()).padStart(2, "0"),
          dateIso: iso,
          questionsSolved: row?.questionsAnswered ?? 0,
          accuracy: lb.currentUserEntry.accuracy,
          minutesStudied: row ? Math.round(row.studySec / 60) : 0,
        })
      }

      const recentActivities = [
        ...recentAttempts.map((a) => {
          const sealed = isLiveExamResultSealed({
            type: a.exam.type,
            status: a.exam.status,
            endsAtMs: a.exam.endsAt ? a.exam.endsAt.getTime() : null,
          })
          return {
            id: a.id,
            type: "EXAM" as const,
            title: a.exam.title,
            detail: sealed
              ? "Submitted · Results publish after exam closes"
              : `${a.totalCorrect}/${a.totalCorrect + a.totalWrong + a.totalSkipped} correct`,
            timestampMs: (a.submittedAt ?? a.startedAt).getTime(),
            href: `/exams/${a.examId}`,
          }
        }),
        ...recentBattles.map((b) => ({
          id: b.id,
          type: "BATTLE" as const,
          title: `1v1 vs ${b.opponentName} (${b.subjectName})`,
          detail: `${b.outcome} • ${b.userScore}-${b.opponentScore} (+${b.xpEarned} XP)`,
          timestampMs: b.playedAt.getTime(),
          href: "/challenges",
        })),
      ]
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, 6)

      return {
        xp: lb.currentUserEntry.points,
        streakDays: lb.currentUserEntry.streakDays,
        accuracy: lb.currentUserEntry.accuracy,
        rank: lb.currentUserRank,
        liveExamCount,
        totalQuestions:
          publishedQCount + (folderAgg._sum.totalQuestions ?? 0),
        dailyOutput,
        topLeaderboard: lb.entries.slice(0, 3),
        currentUserEntry: lb.currentUserEntry,
        notifications: notificationData.notifications,
        unreadNotificationCount: notificationData.unreadCount,
        recentActivities,
      }
    },

    async getLeaderboardForSummary(
      currentUser: { id: string; name: string | null; email: string },
      track?: string
    ) {
      return hubDb.leaderboard.get(currentUser, track, 3)
    },
  },
}
