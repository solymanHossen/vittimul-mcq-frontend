import "server-only"
import { prisma } from "@/lib/server/prisma"
import { getOrSetCache } from "@/lib/server/cache"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import {
  buildQuestionCrowdStats,
  buildSubjectMarkSheet,
} from "@/lib/server/ecosystem-service"
import type {
  AttemptStatus,
  ConfidenceLevel,
  ExamMeritEntry,
  ExamMeritList,
  ExamModeType,
  ExamType,
  OptionKey,
  QuestionCrowdStats,
  QuestionOption,
  SealedAttemptReceipt,
  SubjectMarkSheetRow,
} from "@/types/domain"

export interface ExamReviewOption {
  optionKey: string
  label: string
  isCorrect: boolean
}

export interface ExamReviewItem {
  position: number
  questionId: string
  selectedOptionKey: OptionKey | null
  firstSelectedOptionKey: OptionKey | null
  correctOptionKey: OptionKey
  confidence: ConfidenceLevel
  isCorrect: boolean | null
  awardedMarksCenti: number
  secondThoughtDeltaCenti: number
  timeSpentSec: number
  changedCount: number
  statement: string
  explanation: string
  subjectId?: string
  subjectName?: string
  options: ExamReviewOption[]
  examSourceNames: string[]
  crowdStats?: QuestionCrowdStats
}

export interface PublishedExamAttemptPayload {
  id: string
  userId: string
  examId: string
  examTitle: string
  examType: ExamType
  examMode?: ExamModeType
  examRevisionVersion: number
  status: AttemptStatus
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  startedAtMs: number
  expiresAtMs: number
  submittedAtMs: number | null
  durationSec: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
  finalScoreCenti: number
  whatIfNoGuessScoreCenti: number
  secondThoughtLossCenti: number
  tabSwitchCount: number
  subjectMarkSheet?: SubjectMarkSheetRow[]
  gradedQuestions: ExamReviewItem[]
  review: ExamReviewItem[]
}

export type ExamResultServiceOutput =
  | {
      ok: true
      resultPublished: false
      resultReleaseAtMs: number
      participantCount: number
      attempt: SealedAttemptReceipt
      meritList: null
      explanations: Record<string, never>
    }
  | {
      ok: true
      resultPublished: true
      resultReleaseAtMs: number | null
      participantCount: number
      attempt: PublishedExamAttemptPayload
      meritList: ExamMeritList | null
      explanations: Record<
        string,
        {
          statement: string
          explanation: string
          correctOptionKey: string
          options: ExamReviewOption[]
        }
      >
    }
  | {
      ok: false
      status: number
      code: string
      message: string
    }

function computeMeritFromRows(
  rows: Array<{
    userId: string
    name: string
    finalScoreCenti: number
    totalCorrect: number
    totalWrong: number
    totalSkipped: number
    durationSec: number
    submittedAtMs: number | null
  }>,
  currentUserId: string,
  options?: {
    cutoffMarkCenti?: number | null
    hypotheticalScoreCenti?: number | null
    hypotheticalDurationSec?: number | null
    isArchivePractice?: boolean
  }
): ExamMeritList | null {
  if (rows.length === 0) return null

  // Deduplicate by userId (keep earliest official ranked attempt or best score if multiple)
  const bestByUser = new Map<string, (typeof rows)[number]>()
  for (const row of rows) {
    const prev = bestByUser.get(row.userId)
    if (
      !prev ||
      row.finalScoreCenti > prev.finalScoreCenti ||
      (row.finalScoreCenti === prev.finalScoreCenti &&
        row.durationSec < prev.durationSec)
    ) {
      bestByUser.set(row.userId, row)
    }
  }

  const sorted = Array.from(bestByUser.values()).sort((a, b) => {
    if (b.finalScoreCenti !== a.finalScoreCenti) {
      return b.finalScoreCenti - a.finalScoreCenti
    }
    if (a.durationSec !== b.durationSec) {
      return a.durationSec - b.durationSec
    }
    return (a.submittedAtMs ?? 0) - (b.submittedAtMs ?? 0)
  })

  const totalParticipants = sorted.length
  const totalScore = sorted.reduce((sum, r) => sum + r.finalScoreCenti, 0)
  const avgScoreCenti = Math.round(totalScore / totalParticipants)
  const topScoreCenti = sorted[0]?.finalScoreCenti ?? 0
  const cutoffMarkCenti =
    options?.cutoffMarkCenti ??
    (topScoreCenti > 0 ? Math.round(topScoreCenti * 0.6) : 0)
  const passedCount = sorted.filter(
    (r) => r.finalScoreCenti >= cutoffMarkCenti
  ).length

  let userRank: number | null = null
  let userScoreForCutoff: number | null = null
  const ranked: ExamMeritEntry[] = sorted.map((row, idx) => {
    const rank = idx + 1
    const isCurrentUser = row.userId === currentUserId
    if (isCurrentUser) {
      userRank = rank
      userScoreForCutoff = row.finalScoreCenti
    }
    return {
      rank,
      userId: row.userId,
      name: row.name,
      finalScoreCenti: row.finalScoreCenti,
      totalCorrect: row.totalCorrect,
      totalWrong: row.totalWrong,
      totalSkipped: row.totalSkipped,
      durationSec: row.durationSec,
      submittedAtMs: row.submittedAtMs,
      isCurrentUser,
    }
  })

  let hypotheticalRank: number | null = null
  const isHypothetical = Boolean(
    options?.isArchivePractice || (userRank === null && typeof options?.hypotheticalScoreCenti === "number")
  )
  if (typeof options?.hypotheticalScoreCenti === "number") {
    const score = options.hypotheticalScoreCenti
    const dur = options.hypotheticalDurationSec ?? 0
    const ahead = sorted.filter(
      (r) =>
        r.finalScoreCenti > score ||
        (r.finalScoreCenti === score && r.durationSec < dur)
    ).length
    hypotheticalRank = ahead + 1
    if (userScoreForCutoff === null) userScoreForCutoff = score
  }

  const effectiveRank = userRank ?? hypotheticalRank
  const percentile =
    effectiveRank !== null
      ? totalParticipants <= 1
        ? 100
        : Math.max(
            1,
            Math.round(((totalParticipants - effectiveRank) / totalParticipants) * 100)
          )
      : null

  return {
    totalParticipants,
    userRank,
    percentile,
    avgScoreCenti,
    topScoreCenti,
    cutoffMarkCenti,
    passedCount,
    userPassed:
      userScoreForCutoff !== null ? userScoreForCutoff >= cutoffMarkCenti : null,
    hypotheticalRank,
    isHypothetical,
    topScorers: ranked.slice(0, 10),
  }
}

export async function getExamParticipantCount(examId: string): Promise<number> {
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const userIds = new Set(
      state.attempts
        .filter((a) => a.examId === examId && a.status !== "IN_PROGRESS")
        .map((a) => a.userId)
    )
    return userIds.size
  }

  return getOrSetCache(`exam:participants:${examId}`, 30, async () => {
    const rows = await prisma.$queryRaw<Array<{ cnt: bigint | number }>>`
      SELECT COUNT(DISTINCT userId) AS cnt
      FROM exam_attempts
      WHERE examId = ${examId}
        AND status <> 'IN_PROGRESS'
        AND isRanked = 1
    `
    return Number(rows[0]?.cnt ?? 0)
  })
}

export async function getLiveExamMeritList(
  examId: string,
  currentUserId: string,
  options?: {
    hypotheticalScoreCenti?: number | null
    hypotheticalDurationSec?: number | null
    isArchivePractice?: boolean
    cutoffOverrideCenti?: number | null
  }
): Promise<ExamMeritList | null> {
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const exam = state.exams.find((e) => e.id === examId)
    if (!exam) return null
    const submitted = state.attempts.filter(
      (a) =>
        a.examId === examId &&
        a.status !== "IN_PROGRESS" &&
        a.isRanked !== false
    )
    if (submitted.length === 0 && exam.type !== "LIVE_MODEL_TEST") return null
    const totalMaxCenti =
      (exam.questionCount ?? exam.questionIds.length) * exam.marksPerCorrectCenti
    const cutoff =
      options?.cutoffOverrideCenti ??
      exam.cutoffMarkCenti ??
      (totalMaxCenti > 0 ? Math.round(totalMaxCenti * 0.6) : null)

    return computeMeritFromRows(
      submitted.map((a) => ({
        userId: a.userId,
        name: a.userId === currentUserId ? "You" : `Candidate ${a.userId.slice(-4)}`,
        finalScoreCenti: a.finalScoreCenti,
        totalCorrect: a.totalCorrect,
        totalWrong: a.totalWrong,
        totalSkipped: a.totalSkipped,
        durationSec: a.durationSec,
        submittedAtMs: a.submittedAtMs,
      })),
      currentUserId,
      {
        cutoffMarkCenti: cutoff,
        hypotheticalScoreCenti: options?.hypotheticalScoreCenti,
        hypotheticalDurationSec: options?.hypotheticalDurationSec,
        isArchivePractice: options?.isArchivePractice,
      }
    )
  }

  // Cache exam-wide aggregates + Top 10 merit list (eliminates 500-row truncation & exam-close stampedes)
  const shared = await getOrSetCache(`merit:v2:${examId}`, 45, async () => {
    const [examMeta, agg, topRows] = await Promise.all([
      prisma.exam.findFirst({
        where: { id: examId },
        select: {
          cutoffMarkCenti: true,
          questionCount: true,
          marksPerCorrectCenti: true,
        },
      }),
      prisma.examAttempt.aggregate({
        where: {
          examId,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          isRanked: true,
        },
        _count: { _all: true },
        _avg: { finalScoreCenti: true },
        _max: { finalScoreCenti: true },
      }),
      prisma.examAttempt.findMany({
        where: {
          examId,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          isRanked: true,
        },
        select: {
          userId: true,
          finalScoreCenti: true,
          totalCorrect: true,
          totalWrong: true,
          totalSkipped: true,
          durationSec: true,
          submittedAt: true,
          user: { select: { name: true } },
        },
        orderBy: [
          { finalScoreCenti: "desc" },
          { durationSec: "asc" },
          { submittedAt: "asc" },
        ],
        take: 30,
      }),
    ])

    const seenTopUsers = new Set<string>()
    const dedupedTopRows = topRows.filter((r) => {
      if (seenTopUsers.has(r.userId)) return false
      seenTopUsers.add(r.userId)
      return true
    }).slice(0, 10)

    const totalParticipants = agg._count._all
    const avgScoreCenti =
      typeof agg._avg.finalScoreCenti === "number"
        ? Math.round(agg._avg.finalScoreCenti)
        : 0
    const topScoreCenti = agg._max.finalScoreCenti ?? 0
    const fallbackCutoff =
      examMeta && examMeta.questionCount > 0
        ? Math.round(examMeta.questionCount * examMeta.marksPerCorrectCenti * 0.6)
        : Math.round(topScoreCenti * 0.6)
    const cutoffMarkCenti = examMeta?.cutoffMarkCenti ?? fallbackCutoff
    const passedCount =
      totalParticipants > 0
        ? await prisma.examAttempt.count({
            where: {
              examId,
              status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
              isRanked: true,
              finalScoreCenti: { gte: cutoffMarkCenti },
            },
          })
        : 0

    const topScorers = dedupedTopRows.map((r, idx) => ({
      rank: idx + 1,
      userId: r.userId,
      name: r.user.name?.trim() || "Candidate",
      finalScoreCenti: r.finalScoreCenti,
      totalCorrect: r.totalCorrect,
      totalWrong: r.totalWrong,
      totalSkipped: r.totalSkipped,
      durationSec: r.durationSec,
      submittedAtMs: r.submittedAt ? r.submittedAt.getTime() : null,
    }))

    return {
      totalParticipants,
      avgScoreCenti,
      topScoreCenti,
      cutoffMarkCenti,
      passedCount,
      topScorers,
    }
  })

  if (shared.totalParticipants === 0) {
    const cutoff = options?.cutoffOverrideCenti ?? shared.cutoffMarkCenti ?? 0
    const userPassed =
      typeof options?.hypotheticalScoreCenti === "number"
        ? options.hypotheticalScoreCenti >= cutoff
        : null
    return {
      totalParticipants: 0,
      userRank: null,
      percentile: null,
      avgScoreCenti: 0,
      topScoreCenti: 0,
      cutoffMarkCenti: cutoff,
      passedCount: 0,
      userPassed,
      hypotheticalRank: null,
      isHypothetical: Boolean(options?.isArchivePractice),
      topScorers: [],
    }
  }

  let userRank: number | null = null
  let userScoreCenti: number | null = null
  const inTop = shared.topScorers.find((s) => s.userId === currentUserId)
  if (inTop) {
    userRank = inTop.rank
    userScoreCenti = inTop.finalScoreCenti
  } else {
    const mine = await prisma.examAttempt.findFirst({
      where: {
        examId,
        userId: currentUserId,
        status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
        isRanked: true,
      },
      select: { finalScoreCenti: true, durationSec: true, submittedAt: true },
      orderBy: [{ finalScoreCenti: "desc" }, { durationSec: "asc" }],
    })
    if (mine) {
      userScoreCenti = mine.finalScoreCenti
      const aheadCount = await prisma.examAttempt.count({
        where: {
          examId,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          isRanked: true,
          OR: [
            { finalScoreCenti: { gt: mine.finalScoreCenti } },
            {
              finalScoreCenti: mine.finalScoreCenti,
              durationSec: { lt: mine.durationSec },
            },
            ...(mine.submittedAt
              ? [
                  {
                    finalScoreCenti: mine.finalScoreCenti,
                    durationSec: mine.durationSec,
                    submittedAt: { lt: mine.submittedAt },
                  },
                ]
              : []),
          ],
        },
      })
      userRank = aheadCount + 1
    }
  }

  let hypotheticalRank: number | null = null
  const isHypothetical = Boolean(
    options?.isArchivePractice ||
      (userRank === null && typeof options?.hypotheticalScoreCenti === "number")
  )
  if (typeof options?.hypotheticalScoreCenti === "number") {
    const score = options.hypotheticalScoreCenti
    const dur = options.hypotheticalDurationSec ?? 0
    const aheadCount = await prisma.examAttempt.count({
      where: {
        examId,
        status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
        isRanked: true,
        OR: [
          { finalScoreCenti: { gt: score } },
          {
            finalScoreCenti: score,
            durationSec: { lt: dur },
          },
        ],
      },
    })
    hypotheticalRank = aheadCount + 1
    if (userScoreCenti === null) userScoreCenti = score
  }

  const cutoffMarkCenti = options?.cutoffOverrideCenti ?? shared.cutoffMarkCenti
  const effectiveRank = userRank ?? hypotheticalRank
  const percentile =
    effectiveRank !== null
      ? Number(
          (
            ((shared.totalParticipants - effectiveRank + 1) /
              shared.totalParticipants) *
            100
          ).toFixed(1)
        )
      : null

  return {
    totalParticipants: shared.totalParticipants,
    userRank,
    percentile,
    avgScoreCenti: shared.avgScoreCenti,
    topScoreCenti: shared.topScoreCenti,
    cutoffMarkCenti,
    passedCount: shared.passedCount,
    userPassed:
      userScoreCenti !== null ? userScoreCenti >= cutoffMarkCenti : null,
    hypotheticalRank,
    isHypothetical,
    topScorers: shared.topScorers.map((entry) => ({
      ...entry,
      isCurrentUser: entry.userId === currentUserId,
    })),
  }
}

export async function getExamResultForUser(
  userId: string,
  examId: string,
  options?: { attemptId?: string | null }
): Promise<ExamResultServiceOutput> {
  const nowMs = Date.now()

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

    const attempt = state.attempts.find(
      (a) =>
        a.userId === userId &&
        a.examId === examId &&
        a.status !== "IN_PROGRESS" &&
        (!options?.attemptId || a.id === options.attemptId)
    )
    if (!attempt) {
      return {
        ok: false,
        status: 404,
        code: "ATTEMPT_NOT_FOUND",
        message: "No submitted attempt found for this exam.",
      }
    }

    const participantCount = await getExamParticipantCount(examId)
    const sealed = isLiveExamResultSealed(
      {
        type: exam.type,
        status: exam.status,
        endsAtMs: exam.endsAtMs ?? null,
      },
      nowMs
    )

    if (sealed && typeof exam.endsAtMs === "number") {
      const totalAnswered = attempt.totalCorrect + attempt.totalWrong
      const totalQuestions = totalAnswered + attempt.totalSkipped
      return {
        ok: true,
        resultPublished: false,
        resultReleaseAtMs: exam.endsAtMs,
        participantCount,
        attempt: {
          id: attempt.id,
          userId: attempt.userId,
          examId: attempt.examId,
          examTitle: attempt.examTitle,
          examType: attempt.examType,
          status: attempt.status,
          startedAtMs: attempt.startedAtMs,
          expiresAtMs: attempt.expiresAtMs,
          submittedAtMs: attempt.submittedAtMs,
          durationSec: attempt.durationSec,
          totalAnswered,
          totalSkipped: attempt.totalSkipped,
          totalQuestions,
          tabSwitchCount: attempt.tabSwitchCount,
        },
        meritList: null,
        explanations: {},
      }
    }

    const questionsById = new Map(state.questions.map((q) => [q.id, q]))
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const subjectById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const explanations: Record<
      string,
      {
        statement: string
        explanation: string
        correctOptionKey: string
        options: ExamReviewOption[]
      }
    > = {}

    const review: ExamReviewItem[] = attempt.gradedQuestions.map((gq) => {
      const q = questionsById.get(gq.questionId)
      const topic = q ? topicById.get(q.topicId) : undefined
      const subjectId = topic?.subjectId ?? "general"
      const subjectName = subjectById.get(subjectId) ?? "General"
      const statement = q?.statement ?? ""
      const explanation = q?.explanation ?? ""
      const opts = (q?.options ?? []).map((o) => ({
        optionKey: o.optionKey,
        label: o.label,
        isCorrect: o.isCorrect,
      }))
      explanations[gq.questionId] = {
        statement,
        explanation,
        correctOptionKey: gq.correctOptionKey,
        options: opts,
      }
      return {
        ...gq,
        statement,
        explanation,
        subjectId,
        subjectName,
        options: opts,
        examSourceNames: q?.examSourceNames ?? [],
        crowdStats: buildQuestionCrowdStats({
          totalAttempts: q?.stats.totalAttempts ?? 0,
          totalCorrect: q?.stats.totalCorrect ?? 0,
          totalSkipped: q?.stats.totalSkipped ?? 0,
          optionCounts: q?.stats.optionCounts,
          correctOptionKey: gq.correctOptionKey,
        }),
      }
    })

    const subjectMarkSheet = buildSubjectMarkSheet(
      review.map((r) => ({
        subjectId: r.subjectId ?? "general",
        subjectName: r.subjectName ?? "General",
        isCorrect: r.isCorrect,
        awardedMarksCenti: r.awardedMarksCenti,
      }))
    )

    const meritList =
      exam.type === "LIVE_MODEL_TEST" || attempt.isArchivePractice
        ? await getLiveExamMeritList(examId, userId, {
            hypotheticalScoreCenti: attempt.finalScoreCenti,
            hypotheticalDurationSec: attempt.durationSec,
            isArchivePractice: Boolean(attempt.isArchivePractice),
          })
        : null

    return {
      ok: true,
      resultPublished: true,
      resultReleaseAtMs: exam.endsAtMs ?? null,
      participantCount,
      attempt: {
        id: attempt.id,
        userId: attempt.userId,
        examId: attempt.examId,
        examTitle: attempt.examTitle,
        examType: attempt.examType,
        examMode: (attempt.examMode ?? "IN_APP") as ExamModeType,
        examRevisionVersion: attempt.examRevisionVersion,
        status: attempt.status,
        marksPerCorrectCenti: attempt.marksPerCorrectCenti,
        negativeMarkCenti: attempt.negativeMarkCenti,
        startedAtMs: attempt.startedAtMs,
        expiresAtMs: attempt.expiresAtMs,
        submittedAtMs: attempt.submittedAtMs,
        durationSec: attempt.durationSec,
        totalCorrect: attempt.totalCorrect,
        totalWrong: attempt.totalWrong,
        totalSkipped: attempt.totalSkipped,
        finalScoreCenti: attempt.finalScoreCenti,
        whatIfNoGuessScoreCenti: attempt.whatIfNoGuessScoreCenti,
        secondThoughtLossCenti: attempt.secondThoughtLossCenti,
        tabSwitchCount: attempt.tabSwitchCount,
        subjectMarkSheet,
        gradedQuestions: review,
        review,
      },
      meritList,
      explanations,
    }
  }

  const dbExam = await prisma.exam.findFirst({
    where: { id: examId, deletedAt: null },
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      endsAt: true,
      marksPerCorrectCenti: true,
      negativeMarkCenti: true,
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

  const dbAttempt = await prisma.examAttempt.findFirst({
    where: {
      userId,
      examId,
      status: { not: "IN_PROGRESS" },
      ...(options?.attemptId ? { id: options.attemptId } : {}),
    },
    orderBy: [{ isRanked: "desc" }, { submittedAt: "desc" }],
    include: {
      examRevision: true,
      questions: {
        orderBy: { position: "asc" },
        include: {
          revisionQuestion: {
            include: {
              questionRevision: {
                include: {
                  question: {
                    select: {
                      statement: true,
                      explanation: true,
                      topic: {
                        select: {
                          subject: { select: { id: true, name: true } },
                        },
                      },
                      stats: true,
                      options: { orderBy: { order: "asc" } },
                      examSources: { include: { examSource: true } },
                    },
                  },
                },
              },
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
      message: "No submitted attempt found for this exam.",
    }
  }

  const endsAtMs = dbExam.endsAt ? dbExam.endsAt.getTime() : null
  const participantCount = await getExamParticipantCount(examId)
  const sealed = isLiveExamResultSealed(
    {
      type: dbExam.type,
      status: dbExam.status,
      endsAtMs,
    },
    nowMs
  )

  if (sealed && endsAtMs !== null) {
    const totalAnswered = dbAttempt.totalCorrect + dbAttempt.totalWrong
    const totalQuestions = totalAnswered + dbAttempt.totalSkipped
    return {
      ok: true,
      resultPublished: false,
      resultReleaseAtMs: endsAtMs,
      participantCount,
      attempt: {
        id: dbAttempt.id,
        userId: dbAttempt.userId,
        examId: dbAttempt.examId,
        examTitle: dbAttempt.examRevision?.title ?? dbExam.title,
        examType: dbExam.type,
        status: dbAttempt.status,
        startedAtMs: dbAttempt.startedAt.getTime(),
        expiresAtMs: dbAttempt.expiresAt.getTime(),
        submittedAtMs: dbAttempt.submittedAt
          ? dbAttempt.submittedAt.getTime()
          : null,
        durationSec: dbAttempt.durationSec,
        totalAnswered,
        totalSkipped: dbAttempt.totalSkipped,
        totalQuestions,
        tabSwitchCount: dbAttempt.tabSwitchCount,
      },
      meritList: null,
      explanations: {},
    }
  }

  const explanations: Record<
    string,
    {
      statement: string
      explanation: string
      correctOptionKey: string
      options: ExamReviewOption[]
    }
  > = {}

  const review: ExamReviewItem[] = dbAttempt.questions.map((aq) => {
    const qr = aq.revisionQuestion.questionRevision
    const liveQ = qr.question
    const rawOpts = Array.isArray(qr.options)
      ? (qr.options as unknown as QuestionOption[])
      : (liveQ?.options ?? [])
    const options: ExamReviewOption[] = rawOpts.map((o) => ({
      optionKey: String(o.optionKey),
      label: o.label,
      isCorrect: Boolean(o.isCorrect),
    }))
    const correctOptionKey = (options.find((o) => o.isCorrect)?.optionKey ??
      "A") as OptionKey
    const statement = qr.statement || liveQ?.statement || ""
    const explanation = qr.explanation ?? liveQ?.explanation ?? ""

    explanations[qr.questionId] = {
      statement,
      explanation,
      correctOptionKey,
      options,
    }

    let secondThoughtDeltaCenti = 0
    if (
      aq.firstSelectedOptionKey &&
      aq.firstSelectedOptionKey !== aq.selectedOptionKey
    ) {
      const firstInstinctMarks =
        aq.firstSelectedOptionKey === correctOptionKey
          ? dbAttempt.examRevision.marksPerCorrectCenti
          : -dbAttempt.examRevision.negativeMarkCenti
      secondThoughtDeltaCenti = aq.awardedMarksCenti - firstInstinctMarks
    }

    return {
      position: aq.position,
      questionId: qr.questionId,
      selectedOptionKey: aq.selectedOptionKey as OptionKey | null,
      firstSelectedOptionKey: aq.firstSelectedOptionKey as OptionKey | null,
      correctOptionKey,
      confidence: aq.confidence as ConfidenceLevel,
      isCorrect: aq.isCorrect,
      awardedMarksCenti: aq.awardedMarksCenti,
      secondThoughtDeltaCenti,
      timeSpentSec: aq.timeSpentSec,
      changedCount: aq.changedCount,
      statement,
      explanation,
      subjectId: liveQ?.topic?.subject?.id ?? "general",
      subjectName: liveQ?.topic?.subject?.name ?? "General",
      options,
      examSourceNames: (liveQ?.examSources ?? []).map((s) => s.examSource.name),
      crowdStats: buildQuestionCrowdStats({
        totalAttempts: liveQ?.stats?.totalAttempts ?? 0,
        totalCorrect: liveQ?.stats?.totalCorrect ?? 0,
        totalSkipped: liveQ?.stats?.totalSkipped ?? 0,
        optionCounts: liveQ?.stats?.optionCounts,
        correctOptionKey,
      }),
    }
  })

  const subjectMarkSheet = buildSubjectMarkSheet(
    review.map((r) => ({
      subjectId: r.subjectId ?? "general",
      subjectName: r.subjectName ?? "General",
      isCorrect: r.isCorrect,
      awardedMarksCenti: r.awardedMarksCenti,
    }))
  )

  const meritList =
    dbExam.type === "LIVE_MODEL_TEST" || dbAttempt.isArchivePractice
      ? await getLiveExamMeritList(examId, userId, {
          hypotheticalScoreCenti: dbAttempt.finalScoreCenti,
          hypotheticalDurationSec: dbAttempt.durationSec,
          isArchivePractice: dbAttempt.isArchivePractice,
        })
      : null

  return {
    ok: true,
    resultPublished: true,
    resultReleaseAtMs: endsAtMs,
    participantCount,
    attempt: {
      id: dbAttempt.id,
      userId: dbAttempt.userId,
      examId: dbAttempt.examId,
      examTitle: dbAttempt.examRevision?.title ?? dbExam.title,
      examType: dbExam.type,
      examMode: (dbAttempt.examMode === "OMR" ? "OMR" : "IN_APP") as ExamModeType,
      examRevisionVersion: dbAttempt.examRevision?.version ?? 1,
      status: dbAttempt.status,
      marksPerCorrectCenti:
        dbAttempt.examRevision?.marksPerCorrectCenti ??
        dbExam.marksPerCorrectCenti,
      negativeMarkCenti:
        dbAttempt.examRevision?.negativeMarkCenti ?? dbExam.negativeMarkCenti,
      startedAtMs: dbAttempt.startedAt.getTime(),
      expiresAtMs: dbAttempt.expiresAt.getTime(),
      submittedAtMs: dbAttempt.submittedAt
        ? dbAttempt.submittedAt.getTime()
        : null,
      durationSec: dbAttempt.durationSec,
      totalCorrect: dbAttempt.totalCorrect,
      totalWrong: dbAttempt.totalWrong,
      totalSkipped: dbAttempt.totalSkipped,
      finalScoreCenti: dbAttempt.finalScoreCenti,
      whatIfNoGuessScoreCenti: dbAttempt.whatIfNoGuessScoreCenti,
      secondThoughtLossCenti: dbAttempt.secondThoughtLossCenti,
      tabSwitchCount: dbAttempt.tabSwitchCount,
      subjectMarkSheet,
      gradedQuestions: review,
      review,
    },
    meritList,
    explanations,
  }
}
