import "server-only"
import { prisma } from "@/lib/server/prisma"
import type {
  Prisma,
  TargetTrack as PrismaTargetTrack,
} from "@/lib/generated/prisma/client"

const TARGET_TRACK_VALUES = new Set<string>([
  "BCS",
  "NTRCA",
  "BANK",
  "PRIMARY",
  "GENERAL",
])

export function buildCategoryQuestionWhere(
  rawCategory: string | null | undefined
): Prisma.QuestionWhereInput | undefined {
  const trimmed = (rawCategory ?? "").trim()
  if (!trimmed || trimmed.toUpperCase() === "ALL") return undefined
  const upper = trimmed.toUpperCase()
  const isTrack = TARGET_TRACK_VALUES.has(upper)

  const examOr: Prisma.ExamWhereInput[] = [
    { categoryRef: { code: upper } },
    { categoryId: trimmed },
    ...(isTrack ? [{ targetTrack: upper as PrismaTargetTrack }] : []),
  ]

  const orClauses: Prisma.QuestionWhereInput[] = [
    {
      examQuestions: {
        some: {
          exam: {
            deletedAt: null,
            OR: examOr,
          },
        },
      },
    },
    ...(isTrack
      ? [
          {
            examSources: {
              some: {
                examSource: {
                  track: upper as PrismaTargetTrack,
                },
              },
            },
          },
        ]
      : []),
  ]

  return { OR: orClauses }
}

/**
 * Excludes published questions reserved for upcoming (SCHEDULED) or currently
 * sealed (PUBLISHED/LIVE with endsAt null or in the future) LIVE_MODEL_TEST exams
 * so study endpoints can never leak active live exam answer keys.
 */
export function excludeReservedLiveExamQuestionsWhere(
  now: Date = new Date()
): Prisma.QuestionWhereInput {
  return {
    NOT: {
      examQuestions: {
        some: {
          exam: {
            type: "LIVE_MODEL_TEST",
            status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
            deletedAt: null,
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          },
        },
      },
    },
  }
}

export async function getActiveExamLockState(userId: string, nowMs: number) {
  const activeAttempts = await prisma.examAttempt.findMany({
    where: {
      userId,
      status: "IN_PROGRESS",
      expiresAt: { gt: new Date(nowMs) },
    },
    select: {
      exam: { select: { type: true } },
      questions: {
        select: {
          revisionQuestion: {
            select: { questionRevision: { select: { questionId: true } } },
          },
        },
      },
    },
    take: 10,
  })

  const hasActiveRankedOrLive = activeAttempts.some(
    (a) =>
      a.exam.type === "LIVE_MODEL_TEST" || a.exam.type === "FRIEND_CHALLENGE"
  )

  const lockedQuestionIds = Array.from(
    new Set(
      activeAttempts.flatMap((a) =>
        a.questions.map((q) => q.revisionQuestion.questionRevision.questionId)
      )
    )
  )

  return { hasActiveRankedOrLive, lockedQuestionIds }
}

export function classifyDeckCardState(
  card: {
    lastReviewedAt: Date | null
    repetitions: number
    mistakeCount: number
    nextReviewAt: Date
  },
  nowMs: number
): "NEW" | "RELEARN" | "DUE" | "MASTERED" {
  const reviewed =
    card.lastReviewedAt !== null ||
    card.repetitions > 0 ||
    card.mistakeCount > 0
  if (!reviewed) return "NEW"
  if (card.mistakeCount > 0 && card.repetitions === 0) return "RELEARN"
  if (card.nextReviewAt.getTime() <= nowMs) return "DUE"
  return "MASTERED"
}
