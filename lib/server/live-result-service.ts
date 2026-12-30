import "server-only"
import { prisma } from "@/lib/server/prisma"
import { getOrSetCache } from "@/lib/server/cache"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { getPlatformState } from "@/lib/server/platform-store"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import type {
  AttemptStatus,
  ConfidenceLevel,
  ExamMeritEntry,
  ExamMeritList,
  ExamType,
  OptionKey,
  QuestionOption,
  SealedAttemptReceipt,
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
  options: ExamReviewOption[]
  examSourceNames: string[]
}

export interface PublishedExamAttemptPayload {
  id: string
  userId: string
  examId: string
  examTitle: string
  examType: ExamType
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
  currentUserId: string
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

  let userRank: number | null = null
  const ranked: ExamMeritEntry[] = sorted.map((row, idx) => {
    const rank = idx + 1
    const isCurrentUser = row.userId === currentUserId
    if (isCurrentUser) userRank = rank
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

  const percentile =
    userRank !== null
      ? totalParticipants <= 1
        ? 100
        : Math.max(
            1,
            Math.round(((totalParticipants - userRank) / totalParticipants) * 100)
          )
      : null

  return {
    totalParticipants,
    userRank,
    percentile,
    avgScoreCenti,
    topScoreCenti,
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
  currentUserId: string
): Promise<ExamMeritList | null> {
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const exam = state.exams.find((e) => e.id === examId)
    if (!exam || exam.type !== "LIVE_MODEL_TEST") return null
    const submitted = state.attempts.filter(
      (a) =>
        a.examId === examId &&
        a.status !== "IN_PROGRESS" &&
        a.isRanked !== false
    )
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
      currentUserId
    )
  }

  // Cache exam-wide aggregates + Top 10 merit list (eliminates 500-row truncation & exam-close stampedes)
  const shared = await getOrSetCache(`merit:${examId}`, 45, async () => {
    const [agg, topRows] = await Promise.all([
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
        take: 10,
      }),
    ])

    const totalParticipants = agg._count._all
    const avgScoreCenti =
      typeof agg._avg.finalScoreCenti === "number"
        ? Math.round(agg._avg.finalScoreCenti)
        : 0
    const topScoreCenti = agg._max.finalScoreCenti ?? 0
    const topScorers = topRows.map((r, idx) => ({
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

    return { totalParticipants, avgScoreCenti, topScoreCenti, topScorers }
  })

  if (shared.totalParticipants === 0) {
    return {
      totalParticipants: 0,
      userRank: null,
      percentile: null,
      avgScoreCenti: 0,
      topScoreCenti: 0,
      topScorers: [],
    }
  }

  let userRank: number | null = null
  const inTop = shared.topScorers.find((s) => s.userId === currentUserId)
  if (inTop) {
    userRank = inTop.rank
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

  const percentile =
    userRank !== null
      ? Number(
          (
            ((shared.totalParticipants - userRank + 1) /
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
        options: opts,
        examSourceNames: q?.examSourceNames ?? [],
      }
    })

    const meritList =
      exam.type === "LIVE_MODEL_TEST"
        ? await getLiveExamMeritList(examId, userId)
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

    return {
      position: aq.position,
      questionId: qr.questionId,
      selectedOptionKey: aq.selectedOptionKey as OptionKey | null,
      firstSelectedOptionKey: aq.firstSelectedOptionKey as OptionKey | null,
      correctOptionKey,
      confidence: aq.confidence as ConfidenceLevel,
      isCorrect: aq.isCorrect,
      awardedMarksCenti: aq.awardedMarksCenti,
      secondThoughtDeltaCenti: 0,
      timeSpentSec: aq.timeSpentSec,
      changedCount: aq.changedCount,
      statement,
      explanation,
      options,
      examSourceNames: (liveQ?.examSources ?? []).map((s) => s.examSource.name),
    }
  })

  const meritList =
    dbExam.type === "LIVE_MODEL_TEST"
      ? await getLiveExamMeritList(examId, userId)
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
      gradedQuestions: review,
      review,
    },
    meritList,
    explanations,
  }
}
