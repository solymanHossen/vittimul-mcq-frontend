import "server-only"
import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/server/prisma"
import { invalidateCacheByPrefix } from "@/lib/server/cache"
import { getPlatformState, getUserProgressMap } from "@/lib/server/platform-store"
import {
  buildDailyOutput,
  getHubState,
  pushUserNotification,
} from "@/lib/server/hub-store"
import {
  buildCategoryQuestionWhere,
  excludeReservedLiveExamQuestionsWhere,
} from "@/lib/server/review-helpers"
import {
  bumpDailyActivityPrisma,
  getDhakaDayKey,
} from "@/lib/server/hub-db"
import {
  createInitialProgress,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import { signQuestSession, verifyQuestSession } from "@/lib/server/quest-token"
import type {
  QuestAnswerFeedback,
  QuestCompleteSummary,
  QuestHintResponse,
  QuestOptionClient,
  QuestOverviewResponse,
  QuestQuestionClient,
  QuestRescueStartResponse,
  QuestRescueVerifyResponse,
  QuestStageId,
  QuestStartResponse,
  QuestSubjectCard,
  QuestSubjectRank,
  QuestTopicNode,
  QuestTopicStatus,
} from "@/types/quest"

const DAILY_XP_CAP_RUNS = 25

interface StageConfig {
  targetCount: number
  timePerQuestionSec: number | null
  maxHearts: number | null
  hasBossHp: boolean
  baseXpPerCorrect: number
  clearBonusXp: number
  passAccuracy: number
}

const STAGE_CONFIGS: Record<QuestStageId, StageConfig> = {
  LEARN: {
    targetCount: 5,
    timePerQuestionSec: null,
    maxHearts: null,
    hasBossHp: false,
    baseXpPerCorrect: 4,
    clearBonusXp: 15,
    passAccuracy: 60,
  },
  PRACTICE: {
    targetCount: 6,
    timePerQuestionSec: null,
    maxHearts: null,
    hasBossHp: false,
    baseXpPerCorrect: 5,
    clearBonusXp: 20,
    passAccuracy: 65,
  },
  BLITZ: {
    targetCount: 7,
    timePerQuestionSec: 20,
    maxHearts: 3,
    hasBossHp: false,
    baseXpPerCorrect: 6,
    clearBonusXp: 30,
    passAccuracy: 70,
  },
  BOSS: {
    targetCount: 8,
    timePerQuestionSec: 25,
    maxHearts: 3,
    hasBossHp: true,
    baseXpPerCorrect: 8,
    clearBonusXp: 50,
    passAccuracy: 75,
  },
}

interface InternalQuestionRecord {
  id: string
  topicId: string
  subjectId: string
  statement: string
  explanation: string
  difficulty: 1 | 2 | 3
  confusionGroupId: string | null
  confusionTitle: string | null
  confusionNote: string | null
  mnemonic: string | null
  options: Array<{
    optionKey: "A" | "B" | "C" | "D"
    label: string
    isCorrect: boolean
  }>
}

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

const MAX_QUEST_STORE_ENTRIES = 5000

function evictExpiredAndCap<V>(
  store: Map<string, V>,
  isExpired: (key: string, val: V) => boolean,
  maxSize: number = MAX_QUEST_STORE_ENTRIES
): void {
  if (store.size > maxSize) {
    for (const [k, v] of store) {
      if (isExpired(k, v)) store.delete(k)
    }
  }
  while (store.size >= maxSize) {
    const oldestKey = store.keys().next().value
    if (oldestKey === undefined) break
    store.delete(oldestKey)
  }
}

function dhakaDayKey(nowMs: number = Date.now()): string {
  return getDhakaDayKey(nowMs)
}

function getDailyRunStore(): Map<string, number> {
  const g = globalThis as typeof globalThis & {
    __vittimulQuestDailyRuns?: Map<string, number>
  }
  if (!g.__vittimulQuestDailyRuns) {
    g.__vittimulQuestDailyRuns = new Map<string, number>()
  }
  return g.__vittimulQuestDailyRuns
}

function getDailyRunsUsed(userId: string): number {
  const store = getDailyRunStore()
  const key = `${userId}:${dhakaDayKey()}`
  return store.get(key) ?? 0
}

function incrementDailyRunsUsed(userId: string): number {
  const store = getDailyRunStore()
  const today = dhakaDayKey()
  evictExpiredAndCap(store, (k) => !k.endsWith(`:${today}`))
  const key = `${userId}:${today}`
  const next = (store.get(key) ?? 0) + 1
  store.set(key, next)
  return next
}

function getCompletedQuestStore(): Map<string, number> {
  const g = globalThis as typeof globalThis & {
    __vittimulCompletedQuests?: Map<string, number>
  }
  if (!g.__vittimulCompletedQuests) {
    g.__vittimulCompletedQuests = new Map<string, number>()
  }
  return g.__vittimulCompletedQuests
}

interface QuestRuntimeState {
  lockedAnswers: Map<string, "A" | "B" | "C" | "D">
  fiftyFiftyUsed: number
  mnemonicUsed: number
  rescueAttempted: boolean
  rescueHealed: boolean
  expMs: number
}

function getQuestRuntimeStore(): Map<string, QuestRuntimeState> {
  const g = globalThis as typeof globalThis & {
    __vittimulQuestRuntime?: Map<string, QuestRuntimeState>
  }
  if (!g.__vittimulQuestRuntime) {
    g.__vittimulQuestRuntime = new Map<string, QuestRuntimeState>()
  }
  return g.__vittimulQuestRuntime
}

function getOrCreateQuestRuntime(
  questId: string,
  expMs: number
): QuestRuntimeState {
  const store = getQuestRuntimeStore()
  const nowMs = Date.now()
  let entry = store.get(questId)
  if (!entry) {
    evictExpiredAndCap(store, (_k, v) => v.expMs <= nowMs)
    entry = {
      lockedAnswers: new Map(),
      fiftyFiftyUsed: 0,
      mnemonicUsed: 0,
      rescueAttempted: false,
      rescueHealed: false,
      expMs,
    }
    store.set(questId, entry)
  }
  return entry
}

function normalizeDifficulty(val: number): 1 | 2 | 3 {
  if (val <= 1) return 1
  if (val >= 3) return 3
  return 2
}

function isValidOptionKey(k: string): k is "A" | "B" | "C" | "D" {
  return k === "A" || k === "B" || k === "C" || k === "D"
}

function computeRank(
  masteryPercent: number,
  conqueredCount: number,
  topicCount: number
): QuestSubjectRank {
  if (topicCount > 0 && conqueredCount >= topicCount && masteryPercent >= 85) {
    return "GRANDMASTER"
  }
  if (masteryPercent >= 65) return "GOLD"
  if (masteryPercent >= 35) return "SILVER"
  return "BRONZE"
}

function computeStars(
  masteryScore: number,
  totalAnswered: number
): 0 | 1 | 2 | 3 {
  if (totalAnswered >= 5 && masteryScore >= 85) return 3
  if (totalAnswered >= 3 && masteryScore >= 65) return 2
  if (totalAnswered >= 1 && masteryScore >= 35) return 1
  return 0
}

function computeRecommendedStage(
  status: QuestTopicStatus,
  masteryScore: number,
  totalAnswered: number
): QuestStageId {
  if (status === "SHIELD_WEAK") return "BLITZ"
  if (totalAnswered < 3 || masteryScore < 35) return "LEARN"
  if (masteryScore < 60) return "PRACTICE"
  if (masteryScore < 75) return "BLITZ"
  return "BOSS"
}

function sortTopicsTopologically<
  T extends { id: string; order: number; prerequisiteIds: string[] },
>(topics: T[]): T[] {
  const byId = new Map(topics.map((t) => [t.id, t]))
  const baseSorted = [...topics].sort((a, b) => a.order - b.order)
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const result: T[] = []

  const visit = (node: T) => {
    if (visited.has(node.id) || visiting.has(node.id)) return
    visiting.add(node.id)
    for (const prereqId of node.prerequisiteIds) {
      const prereq = byId.get(prereqId)
      if (prereq) visit(prereq)
    }
    visiting.delete(node.id)
    visited.add(node.id)
    result.push(node)
  }

  for (const t of baseSorted) {
    visit(t)
  }
  return result
}

function toClientQuestion(q: InternalQuestionRecord): QuestQuestionClient {
  const options: QuestOptionClient[] = q.options.map((o) => ({
    optionKey: o.optionKey,
    text: o.label,
  }))
  return {
    id: q.id,
    statement: q.statement,
    difficulty: q.difficulty,
    isConfusionTrap: Boolean(q.confusionGroupId),
    confusionTitle: q.confusionTitle,
    hasMnemonic: Boolean(q.mnemonic || q.confusionNote),
    options,
  }
}

function buildSafeHintText(q: InternalQuestionRecord): string {
  if (q.mnemonic) {
    return `Memory trick: ${q.mnemonic}`
  }
  if (q.confusionNote) {
    return `Watch the distinction (${q.confusionTitle ?? "Key contrast"}): ${q.confusionNote}`
  }
  const cleanExplanation = (q.explanation ?? "").trim()
  if (cleanExplanation.length > 0) {
    const correctOption = q.options.find((o) => o.isCorrect)
    let snippet = cleanExplanation.split(/(?<=[.!?।])\s+/)[0] ?? cleanExplanation
    if (correctOption && correctOption.label.length >= 3) {
      const escaped = correctOption.label.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      )
      snippet = snippet.replace(new RegExp(escaped, "gi"), "_____")
    }
    snippet = snippet.replace(/\boption\s+[A-D]\b/gi, "the correct choice")
    if (snippet.length > 180) {
      snippet = `${snippet.slice(0, 177).trimEnd()}...`
    }
    return `Concept clue: ${snippet}`
  }
  return "Eliminate choices that contradict the core rule for this topic."
}

function computeStreakFromDays(daySet: Set<string>, nowMs: number): number {
  let streak = 0
  const cursor = new Date(nowMs)
  cursor.setUTCHours(0, 0, 0, 0)
  // Allow streak to continue if studied today or yesterday
  if (!daySet.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  while (daySet.has(cursor.toISOString().slice(0, 10)) && streak < 365) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

export async function getQuestOverview(
  userId: string,
  options?: { subjectId?: string; category?: string }
): Promise<QuestOverviewResponse> {
  const nowMs = Date.now()
  const requestedSubjectId = (options?.subjectId ?? "").trim() || undefined
  const categoryFilter = (options?.category ?? "").trim() || undefined

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const hub = getHubState()
    const progressMap = getUserProgressMap(userId)

    const publishedQuestions = state.questions.filter(
      (q) => q.status === "PUBLISHED"
    )
    const questionsByTopic = new Map<string, typeof publishedQuestions>()
    for (const q of publishedQuestions) {
      const arr = questionsByTopic.get(q.topicId) ?? []
      arr.push(q)
      questionsByTopic.set(q.topicId, arr)
    }

    const prereqsByTopic = new Map<string, string[]>()
    for (const pr of state.prerequisites) {
      const arr = prereqsByTopic.get(pr.topicId) ?? []
      arr.push(pr.prerequisiteId)
      prereqsByTopic.set(pr.topicId, arr)
    }

    const topicNameById = new Map(state.topics.map((t) => [t.id, t.name]))

    const masteryByTopic = new Map<
      string,
      { totalAnswered: number; totalCorrect: number; masteryScore: number }
    >()
    for (const topic of state.topics) {
      const qs = questionsByTopic.get(topic.id) ?? []
      let answered = 0
      let correct = 0
      for (const q of qs) {
        const p = progressMap[q.id]
        if (p && (p.lastReviewedAtMs != null || p.repetitions > 0 || p.mistakeCount > 0)) {
          const tries = Math.max(1, p.repetitions + p.mistakeCount)
          answered += tries
          correct += p.repetitions
        }
      }
      const score = answered > 0 ? Math.round((correct / answered) * 100) : 0
      masteryByTopic.set(topic.id, {
        totalAnswered: answered,
        totalCorrect: correct,
        masteryScore: Math.max(0, Math.min(100, score)),
      })
    }

    const allTopicNodes: QuestTopicNode[] = state.topics.map((topic) => {
      const qs = questionsByTopic.get(topic.id) ?? []
      const mastery = masteryByTopic.get(topic.id) ?? {
        totalAnswered: 0,
        totalCorrect: 0,
        masteryScore: 0,
      }
      let dueCount = 0
      let mistakeCount = 0
      let confusionCount = 0
      for (const q of qs) {
        if (q.confusionGroupId) confusionCount += 1
        const p = progressMap[q.id]
        if (p) {
          if (p.mistakeCount > 0) mistakeCount += 1
          const seen =
            p.lastReviewedAtMs != null ||
            p.repetitions > 0 ||
            p.mistakeCount > 0
          if (seen && p.nextReviewAtMs <= nowMs) dueCount += 1
        }
      }

      const prerequisiteIds = prereqsByTopic.get(topic.id) ?? []
      const prerequisiteNames = prerequisiteIds
        .map((pid) => topicNameById.get(pid))
        .filter((n): n is string => Boolean(n))

      const hasUnmetPrereq = prerequisiteIds.some((pid) => {
        const pm = masteryByTopic.get(pid)
        return !pm || pm.masteryScore < 40
      })

      const isConquered =
        mastery.masteryScore >= 75 && mastery.totalAnswered >= 3
      let status: QuestTopicStatus
      if (isConquered && dueCount > 0) {
        status = "SHIELD_WEAK"
      } else if (isConquered) {
        status = "CONQUERED"
      } else if (mastery.totalAnswered > 0) {
        status = "IN_PROGRESS"
      } else if (hasUnmetPrereq) {
        status = "LOCKED"
      } else {
        status = "UNLOCKED"
      }

      return {
        id: topic.id,
        subjectId: topic.subjectId,
        name: topic.name,
        slug: topic.slug,
        description: topic.description ?? null,
        order: topic.order,
        questionCount: qs.length,
        prerequisiteIds,
        prerequisiteNames,
        masteryScore: mastery.masteryScore,
        totalAnswered: mastery.totalAnswered,
        totalCorrect: mastery.totalCorrect,
        dueCount,
        mistakeCount,
        confusionCount,
        stars: computeStars(mastery.masteryScore, mastery.totalAnswered),
        status,
        recommendedStage: computeRecommendedStage(
          status,
          mastery.masteryScore,
          mastery.totalAnswered
        ),
      }
    })

    const subjects: QuestSubjectCard[] = [...state.subjects]
      .sort((a, b) => a.order - b.order)
      .map((subject) => {
        const sTopics = sortTopicsTopologically(
          allTopicNodes.filter((t) => t.subjectId === subject.id)
        )
        const topicCount = sTopics.length
        const questionCount = sTopics.reduce((acc, t) => acc + t.questionCount, 0)
        const conqueredCount = sTopics.filter(
          (t) => t.status === "CONQUERED" || t.status === "SHIELD_WEAK"
        ).length
        const shieldWeakCount = sTopics.filter(
          (t) => t.status === "SHIELD_WEAK"
        ).length
        const masteryPercent =
          topicCount > 0
            ? Math.round(
                sTopics.reduce((acc, t) => acc + t.masteryScore, 0) / topicCount
              )
            : 0
        const nextTopic =
          sTopics.find((t) => t.status === "SHIELD_WEAK") ??
          sTopics.find((t) => t.status === "IN_PROGRESS") ??
          sTopics.find((t) => t.status === "UNLOCKED") ??
          sTopics[0] ??
          null

        return {
          id: subject.id,
          name: subject.name,
          slug: subject.slug,
          order: subject.order,
          topicCount,
          questionCount,
          conqueredCount,
          shieldWeakCount,
          masteryPercent,
          rank: computeRank(masteryPercent, conqueredCount, topicCount),
          nextTopicId: nextTopic?.id ?? null,
          nextTopicName: nextTopic?.name ?? null,
        }
      })

    const activeSubject = requestedSubjectId
      ? (subjects.find(
          (s) => s.id === requestedSubjectId || s.slug === requestedSubjectId
        ) ?? null)
      : null

    const topics = activeSubject
      ? sortTopicsTopologically(
          allTopicNodes.filter((t) => t.subjectId === activeSubject.id)
        )
      : []

    const dailyPoints = buildDailyOutput(userId)
    const daySet = new Set(
      dailyPoints
        .filter((d) => d.questionsSolved > 0)
        .map((d) => d.dateIso)
    )
    const totalXp = hub.xpBonusByUser[userId] ?? 0

    return {
      subjects,
      activeSubject,
      topics,
      summary: {
        totalXp,
        streakDays: computeStreakFromDays(daySet, nowMs),
        conqueredTopics: allTopicNodes.filter(
          (t) => t.status === "CONQUERED" || t.status === "SHIELD_WEAK"
        ).length,
        totalTopics: allTopicNodes.length,
        dueShields: allTopicNodes.filter((t) => t.status === "SHIELD_WEAK")
          .length,
        dailyRunsUsed: getDailyRunsUsed(userId),
        dailyXpCapRuns: DAILY_XP_CAP_RUNS,
      },
    }
  }

  // Prisma production path
  const categoryWhere = buildCategoryQuestionWhere(categoryFilter)
  const todayKey = dhakaDayKey(nowMs)

  const [
    prismaSubjects,
    prismaTopics,
    prismaPrereqs,
    prismaMastery,
    prismaUser,
    prismaActivity,
    questionCounts,
    confusionCounts,
    progressRows,
    durableDailyRunsUsed,
  ] = await Promise.all([
    prisma.subject.findMany({
      where: { deletedAt: null },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, order: true },
      take: 100,
    }),
    prisma.topic.findMany({
      where: { deletedAt: null, subject: { deletedAt: null } },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: {
        id: true,
        subjectId: true,
        name: true,
        slug: true,
        description: true,
        order: true,
      },
      take: 500,
    }),
    prisma.topicPrerequisite.findMany({
      select: { topicId: true, prerequisiteId: true },
      take: 1000,
    }),
    prisma.userTopicMastery.findMany({
      where: { userId },
      select: {
        topicId: true,
        totalAnswered: true,
        totalCorrect: true,
        masteryScore: true,
      },
      take: 500,
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { contributorPoints: true },
    }),
    prisma.dailyLearningActivity.findMany({
      where: {
        userId,
        questionsAnswered: { gt: 0 },
      },
      orderBy: { day: "desc" },
      take: 60,
      select: { day: true },
    }),
    prisma.question.groupBy({
      by: ["topicId"],
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        AND: [
          excludeReservedLiveExamQuestionsWhere(),
          ...(categoryWhere ? [categoryWhere] : []),
        ],
      },
      _count: { _all: true },
    }),
    prisma.question.groupBy({
      by: ["topicId"],
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        confusionGroupId: { not: null },
        AND: [
          excludeReservedLiveExamQuestionsWhere(),
          ...(categoryWhere ? [categoryWhere] : []),
        ],
      },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{ topicId: string; dueCnt: bigint | number; mistakeCnt: bigint | number }>
    >`
      SELECT
        q.topicId AS topicId,
        SUM(
          CASE
            WHEN (uqp.lastReviewedAt IS NOT NULL OR uqp.repetitions > 0 OR uqp.mistakeCount > 0)
              AND uqp.nextReviewAt <= ${new Date(nowMs)}
            THEN 1 ELSE 0
          END
        ) AS dueCnt,
        SUM(CASE WHEN uqp.mistakeCount > 0 THEN 1 ELSE 0 END) AS mistakeCnt
      FROM user_question_progress uqp
      INNER JOIN questions q ON q.id = uqp.questionId
      WHERE uqp.userId = ${userId}
        AND q.status = 'PUBLISHED'
        AND q.deletedAt IS NULL
      GROUP BY q.topicId
    `,
    prisma.questRun.count({
      where: { userId, dayKey: todayKey },
    }),
  ])

  const qCountByTopic = new Map(
    questionCounts.map((r) => [r.topicId, r._count._all])
  )
  const confusionByTopic = new Map(
    confusionCounts.map((r) => [r.topicId, r._count._all])
  )
  const masteryByTopic = new Map(prismaMastery.map((m) => [m.topicId, m]))
  const topicNameById = new Map(prismaTopics.map((t) => [t.id, t.name]))

  const prereqsByTopic = new Map<string, string[]>()
  for (const pr of prismaPrereqs) {
    const arr = prereqsByTopic.get(pr.topicId) ?? []
    arr.push(pr.prerequisiteId)
    prereqsByTopic.set(pr.topicId, arr)
  }

  const dueByTopic = new Map<string, number>()
  const mistakesByTopic = new Map<string, number>()
  for (const row of progressRows) {
    const dueCnt = Number(row.dueCnt ?? 0)
    const mistakeCnt = Number(row.mistakeCnt ?? 0)
    if (dueCnt > 0) dueByTopic.set(row.topicId, dueCnt)
    if (mistakeCnt > 0) mistakesByTopic.set(row.topicId, mistakeCnt)
  }

  const allTopicNodes: QuestTopicNode[] = prismaTopics.map((topic) => {
    const m = masteryByTopic.get(topic.id)
    const masteryScore = m ? Math.round(Math.max(0, Math.min(100, m.masteryScore))) : 0
    const totalAnswered = m?.totalAnswered ?? 0
    const totalCorrect = m?.totalCorrect ?? 0
    const dueCount = dueByTopic.get(topic.id) ?? 0
    const mistakeCount = mistakesByTopic.get(topic.id) ?? 0
    const confusionCount = confusionByTopic.get(topic.id) ?? 0
    const questionCount = qCountByTopic.get(topic.id) ?? 0

    const prerequisiteIds = prereqsByTopic.get(topic.id) ?? []
    const prerequisiteNames = prerequisiteIds
      .map((pid) => topicNameById.get(pid))
      .filter((n): n is string => Boolean(n))

    const hasUnmetPrereq = prerequisiteIds.some((pid) => {
      const pm = masteryByTopic.get(pid)
      return !pm || pm.masteryScore < 40
    })

    const isConquered = masteryScore >= 75 && totalAnswered >= 3
    let status: QuestTopicStatus
    if (isConquered && dueCount > 0) {
      status = "SHIELD_WEAK"
    } else if (isConquered) {
      status = "CONQUERED"
    } else if (totalAnswered > 0) {
      status = "IN_PROGRESS"
    } else if (hasUnmetPrereq) {
      status = "LOCKED"
    } else {
      status = "UNLOCKED"
    }

    return {
      id: topic.id,
      subjectId: topic.subjectId,
      name: topic.name,
      slug: topic.slug,
      description: topic.description,
      order: topic.order,
      questionCount,
      prerequisiteIds,
      prerequisiteNames,
      masteryScore,
      totalAnswered,
      totalCorrect,
      dueCount,
      mistakeCount,
      confusionCount,
      stars: computeStars(masteryScore, totalAnswered),
      status,
      recommendedStage: computeRecommendedStage(
        status,
        masteryScore,
        totalAnswered
      ),
    }
  })

  const subjectCards: QuestSubjectCard[] = prismaSubjects
    .map((subject) => {
      const sTopics = sortTopicsTopologically(
        allTopicNodes.filter((t) => t.subjectId === subject.id)
      )
      const topicCount = sTopics.length
      const questionCount = sTopics.reduce((acc, t) => acc + t.questionCount, 0)
      const conqueredCount = sTopics.filter(
        (t) => t.status === "CONQUERED" || t.status === "SHIELD_WEAK"
      ).length
      const shieldWeakCount = sTopics.filter(
        (t) => t.status === "SHIELD_WEAK"
      ).length
      const masteryPercent =
        topicCount > 0
          ? Math.round(
              sTopics.reduce((acc, t) => acc + t.masteryScore, 0) / topicCount
            )
          : 0
      const nextTopic =
        sTopics.find((t) => t.status === "SHIELD_WEAK") ??
        sTopics.find((t) => t.status === "IN_PROGRESS") ??
        sTopics.find((t) => t.status === "UNLOCKED") ??
        sTopics[0] ??
        null

      return {
        id: subject.id,
        name: subject.name,
        slug: subject.slug,
        order: subject.order,
        topicCount,
        questionCount,
        conqueredCount,
        shieldWeakCount,
        masteryPercent,
        rank: computeRank(masteryPercent, conqueredCount, topicCount),
        nextTopicId: nextTopic?.id ?? null,
        nextTopicName: nextTopic?.name ?? null,
      }
    })
    .filter((s) =>
      categoryWhere ? s.questionCount > 0 : s.topicCount > 0
    )

  const activeSubject = requestedSubjectId
    ? (subjectCards.find(
        (s) => s.id === requestedSubjectId || s.slug === requestedSubjectId
      ) ?? null)
    : null

  const topics = activeSubject
    ? sortTopicsTopologically(
        allTopicNodes.filter((t) => t.subjectId === activeSubject.id)
      )
    : []

  const daySet = new Set(
    prismaActivity.map((a) => a.day.toISOString().slice(0, 10))
  )

  return {
    subjects: subjectCards,
    activeSubject,
    topics,
    summary: {
      totalXp: prismaUser?.contributorPoints ?? 0,
      streakDays: computeStreakFromDays(daySet, nowMs),
      conqueredTopics: allTopicNodes.filter(
        (t) => t.status === "CONQUERED" || t.status === "SHIELD_WEAK"
      ).length,
      totalTopics: allTopicNodes.length,
      dueShields: allTopicNodes.filter((t) => t.status === "SHIELD_WEAK").length,
      dailyRunsUsed: durableDailyRunsUsed,
      dailyXpCapRuns: DAILY_XP_CAP_RUNS,
    },
  }
}

async function loadQuestionsByIds(
  ids: string[]
): Promise<Map<string, InternalQuestionRecord>> {
  const result = new Map<string, InternalQuestionRecord>()
  if (ids.length === 0) return result

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const idSet = new Set(ids)
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const confusionById = new Map(state.confusionGroups.map((c) => [c.id, c]))
    const mnemonicByQid = new Map<string, string>()
    for (const m of state.mnemonics) {
      if (m.status === "PUBLISHED" && !mnemonicByQid.has(m.questionId)) {
        mnemonicByQid.set(m.questionId, m.content)
      }
    }

    for (const q of state.questions) {
      if (!idSet.has(q.id) || q.status !== "PUBLISHED") continue
      const cg = q.confusionGroupId
        ? confusionById.get(q.confusionGroupId)
        : undefined
      const opts = q.options
        .filter((o) => isValidOptionKey(o.optionKey))
        .map((o) => ({
          optionKey: o.optionKey as "A" | "B" | "C" | "D",
          label: o.label,
          isCorrect: o.isCorrect,
        }))
      if (opts.length < 2) continue
      result.set(q.id, {
        id: q.id,
        topicId: q.topicId,
        subjectId: topicById.get(q.topicId)?.subjectId ?? "",
        statement: q.statement,
        explanation: q.explanation ?? "",
        difficulty: normalizeDifficulty(q.difficulty),
        confusionGroupId: q.confusionGroupId ?? null,
        confusionTitle: cg?.title ?? null,
        confusionNote: cg?.comparisonNote ?? null,
        mnemonic: mnemonicByQid.get(q.id) ?? null,
        options: opts,
      })
    }
    return result
  }

  const rows = await prisma.question.findMany({
    where: {
      id: { in: ids },
      status: "PUBLISHED",
      deletedAt: null,
    },
    select: {
      id: true,
      topicId: true,
      statement: true,
      explanation: true,
      difficulty: true,
      confusionGroupId: true,
      topic: { select: { subjectId: true } },
      confusionGroup: { select: { title: true, comparisonNote: true } },
      mnemonics: {
        where: { status: "PUBLISHED", deletedAt: null },
        orderBy: { upvotesCount: "desc" },
        take: 1,
        select: { content: true },
      },
      options: {
        orderBy: { order: "asc" },
        select: { optionKey: true, label: true, isCorrect: true },
      },
    },
  })

  for (const row of rows) {
    const opts = row.options
      .filter((o) => isValidOptionKey(o.optionKey))
      .map((o) => ({
        optionKey: o.optionKey as "A" | "B" | "C" | "D",
        label: o.label,
        isCorrect: o.isCorrect,
      }))
    if (opts.length < 2) continue
    result.set(row.id, {
      id: row.id,
      topicId: row.topicId,
      subjectId: row.topic.subjectId,
      statement: row.statement,
      explanation: row.explanation ?? "",
      difficulty: normalizeDifficulty(row.difficulty),
      confusionGroupId: row.confusionGroupId,
      confusionTitle: row.confusionGroup?.title ?? null,
      confusionNote: row.confusionGroup?.comparisonNote ?? null,
      mnemonic: row.mnemonics[0]?.content ?? null,
      options: opts,
    })
  }
  return result
}

async function loadCandidateQuestions(
  subjectId: string,
  topicId: string
): Promise<{
  subjectName: string
  topicName: string
  topicQuestions: InternalQuestionRecord[]
  subjectFallbackQuestions: InternalQuestionRecord[]
} | null> {
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const subject = state.subjects.find((s) => s.id === subjectId)
    const topic = state.topics.find(
      (t) => t.id === topicId && t.subjectId === subjectId
    )
    if (!subject || !topic) return null

    const subjectTopicIds = new Set(
      state.topics.filter((t) => t.subjectId === subjectId).map((t) => t.id)
    )
    const candidateIds = state.questions
      .filter((q) => q.status === "PUBLISHED" && subjectTopicIds.has(q.topicId))
      .map((q) => q.id)
    const map = await loadQuestionsByIds(candidateIds)
    const all = Array.from(map.values())
    return {
      subjectName: subject.name,
      topicName: topic.name,
      topicQuestions: all.filter((q) => q.topicId === topicId),
      subjectFallbackQuestions: all.filter((q) => q.topicId !== topicId),
    }
  }

  const topic = await prisma.topic.findFirst({
    where: {
      id: topicId,
      subjectId,
      deletedAt: null,
      subject: { deletedAt: null },
    },
    select: {
      id: true,
      name: true,
      subject: { select: { id: true, name: true } },
    },
  })
  if (!topic) return null

  const reservedGuard = excludeReservedLiveExamQuestionsWhere()
  const [topicRows, fallbackRows] = await Promise.all([
    prisma.question.findMany({
      where: {
        topicId,
        status: "PUBLISHED",
        deletedAt: null,
        ...reservedGuard,
      },
      take: 60,
      select: { id: true },
    }),
    prisma.question.findMany({
      where: {
        topic: { subjectId, deletedAt: null },
        topicId: { not: topicId },
        status: "PUBLISHED",
        deletedAt: null,
        ...reservedGuard,
      },
      take: 30,
      select: { id: true },
    }),
  ])

  const ids = [
    ...topicRows.map((r) => r.id),
    ...fallbackRows.map((r) => r.id),
  ]
  const map = await loadQuestionsByIds(ids)
  return {
    subjectName: topic.subject.name,
    topicName: topic.name,
    topicQuestions: topicRows
      .map((r) => map.get(r.id))
      .filter((q): q is InternalQuestionRecord => Boolean(q)),
    subjectFallbackQuestions: fallbackRows
      .map((r) => map.get(r.id))
      .filter((q): q is InternalQuestionRecord => Boolean(q)),
  }
}

function selectStageQuestions(params: {
  stage: QuestStageId
  defendShield: boolean
  topicQuestions: InternalQuestionRecord[]
  subjectFallbackQuestions: InternalQuestionRecord[]
  progressByQid: Map<
    string,
    { repetitions: number; mistakeCount: number; nextReviewAtMs: number; lastReviewedAtMs: number | null }
  >
  nowMs: number
}): {
  selected: InternalQuestionRecord[]
  rescuePool: InternalQuestionRecord[]
} {
  const {
    stage,
    defendShield,
    topicQuestions,
    subjectFallbackQuestions,
    progressByQid,
    nowMs,
  } = params
  const config = STAGE_CONFIGS[stage]

  const scoreQuestion = (q: InternalQuestionRecord): number => {
    const p = progressByQid.get(q.id)
    const seen = Boolean(
      p && (p.lastReviewedAtMs !== null || p.repetitions > 0 || p.mistakeCount > 0)
    )
    const isDue = Boolean(p && seen && p.nextReviewAtMs <= nowMs)
    const mistakes = p?.mistakeCount ?? 0
    // Slight deterministic jitter so repeated runs feel fresh without breaking determinism
    const jitter = Math.random() * 12

    if (defendShield) {
      return (isDue ? 100 : 0) + mistakes * 15 + jitter
    }
    if (stage === "LEARN") {
      return (
        (!seen ? 60 : 0) +
        (q.difficulty === 1 ? 40 : q.difficulty === 2 ? 20 : 0) +
        (q.mnemonic ? 12 : 0) +
        jitter
      )
    }
    if (stage === "PRACTICE") {
      return (
        (q.confusionGroupId ? 45 : 0) +
        (q.difficulty === 2 ? 35 : q.difficulty === 1 ? 20 : 15) +
        (isDue ? 20 : 0) +
        jitter
      )
    }
    if (stage === "BLITZ") {
      return (
        (isDue ? 50 : 0) +
        mistakes * 10 +
        (q.difficulty === 2 ? 25 : 15) +
        jitter
      )
    }
    // BOSS stage: hardest + past mistakes + confusion traps
    return (
      mistakes * 25 +
      (q.difficulty === 3 ? 50 : q.difficulty === 2 ? 25 : 5) +
      (q.confusionGroupId ? 35 : 0) +
      (isDue ? 15 : 0) +
      jitter
    )
  }

  const scoreMap = new Map<string, number>()
  for (const q of [...topicQuestions, ...subjectFallbackQuestions]) {
    scoreMap.set(q.id, scoreQuestion(q))
  }

  const rankedTopic = [...topicQuestions].sort(
    (a, b) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0)
  )
  const rankedFallback = [...subjectFallbackQuestions].sort(
    (a, b) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0)
  )

  const combined = [...rankedTopic, ...rankedFallback]
  const targetCount = Math.min(config.targetCount, combined.length)
  const selected = combined.slice(0, targetCount)
  const selectedIds = new Set(selected.map((q) => q.id))

  // Rescue pool: prioritize past mistakes not in the main run; fallback to remaining topic/subject questions
  const remaining = combined.filter((q) => !selectedIds.has(q.id))
  const rescueRanked = [...remaining].sort((a, b) => {
    const am = progressByQid.get(a.id)?.mistakeCount ?? 0
    const bm = progressByQid.get(b.id)?.mistakeCount ?? 0
    return bm - am
  })
  const rescuePool =
    rescueRanked.length >= 2
      ? rescueRanked.slice(0, 2)
      : [...rescueRanked, ...selected.slice(0, 2 - rescueRanked.length)].slice(
          0,
          2
        )

  return { selected, rescuePool }
}

export async function startQuestRun(
  userId: string,
  input: {
    subjectId: string
    topicId: string
    stage: QuestStageId
    defendShield?: boolean
  }
): Promise<
  | { ok: true; data: QuestStartResponse }
  | { ok: false; status: number; code: string; message: string }
> {
  const candidates = await loadCandidateQuestions(input.subjectId, input.topicId)
  if (!candidates) {
    return {
      ok: false,
      status: 404,
      code: "TOPIC_NOT_FOUND",
      message: "Selected subject or topic could not be found.",
    }
  }

  const allCandidateIds = [
    ...candidates.topicQuestions.map((q) => q.id),
    ...candidates.subjectFallbackQuestions.map((q) => q.id),
  ]
  if (allCandidateIds.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "NO_QUESTIONS_AVAILABLE",
      message:
        "No published questions are available for this topic yet. Try another topic!",
    }
  }

  const nowMs = Date.now()
  const progressByQid = new Map<
    string,
    {
      repetitions: number
      mistakeCount: number
      nextReviewAtMs: number
      lastReviewedAtMs: number | null
    }
  >()

  if (isMemoryTestMode()) {
    const pmap = getUserProgressMap(userId)
    for (const qid of allCandidateIds) {
      const p = pmap[qid]
      if (p) {
        progressByQid.set(qid, {
          repetitions: p.repetitions,
          mistakeCount: p.mistakeCount,
          nextReviewAtMs: p.nextReviewAtMs,
          lastReviewedAtMs: p.lastReviewedAtMs ?? null,
        })
      }
    }
  } else {
    const rows = await prisma.userQuestionProgress.findMany({
      where: { userId, questionId: { in: allCandidateIds } },
      select: {
        questionId: true,
        repetitions: true,
        mistakeCount: true,
        nextReviewAt: true,
        lastReviewedAt: true,
      },
    })
    for (const r of rows) {
      progressByQid.set(r.questionId, {
        repetitions: r.repetitions,
        mistakeCount: r.mistakeCount,
        nextReviewAtMs: r.nextReviewAt.getTime(),
        lastReviewedAtMs: r.lastReviewedAt?.getTime() ?? null,
      })
    }
  }

  // Verify prerequisite unlock for non-LEARN stages and validate defendShield server-side
  if (input.stage !== "LEARN") {
    let prereqIds: string[] = []
    if (isMemoryTestMode()) {
      prereqIds = getPlatformState()
        .prerequisites.filter((p) => p.topicId === input.topicId)
        .map((p) => p.prerequisiteId)
      if (prereqIds.length > 0) {
        const pmap = getUserProgressMap(userId)
        const state = getPlatformState()
        for (const pid of prereqIds) {
          const qs = state.questions.filter(
            (q) => q.topicId === pid && q.status === "PUBLISHED"
          )
          let ans = 0
          let cor = 0
          for (const q of qs) {
            const p = pmap[q.id]
            if (p && (p.lastReviewedAtMs != null || p.repetitions > 0 || p.mistakeCount > 0)) {
              ans += Math.max(1, p.repetitions + p.mistakeCount)
              cor += p.repetitions
            }
          }
          const score = ans > 0 ? Math.round((cor / ans) * 100) : 0
          if (score < 40) {
            return {
              ok: false,
              status: 403,
              code: "TOPIC_LOCKED",
              message:
                "Reach at least 40% mastery on the prerequisite topic before unlocking this stage.",
            }
          }
        }
      }
    } else {
      const prereqs = await prisma.topicPrerequisite.findMany({
        where: { topicId: input.topicId },
        select: { prerequisiteId: true },
      })
      prereqIds = prereqs.map((p) => p.prerequisiteId)
      if (prereqIds.length > 0) {
        const masteries = await prisma.userTopicMastery.findMany({
          where: { userId, topicId: { in: prereqIds } },
          select: { topicId: true, masteryScore: true },
        })
        const mMap = new Map(masteries.map((m) => [m.topicId, m.masteryScore]))
        if (prereqIds.some((pid) => (mMap.get(pid) ?? 0) < 40)) {
          return {
            ok: false,
            status: 403,
            code: "TOPIC_LOCKED",
            message:
              "Reach at least 40% mastery on the prerequisite topic before unlocking this stage.",
          }
        }
      }
    }
  }

  let hasDueInTopic = false
  for (const q of candidates.topicQuestions) {
    const p = progressByQid.get(q.id)
    if (
      p &&
      (p.lastReviewedAtMs !== null || p.repetitions > 0 || p.mistakeCount > 0) &&
      p.nextReviewAtMs <= nowMs
    ) {
      hasDueInTopic = true
      break
    }
  }
  const defendShield = Boolean(input.defendShield && hasDueInTopic)
  const { selected, rescuePool } = selectStageQuestions({
    stage: input.stage,
    defendShield,
    topicQuestions: candidates.topicQuestions,
    subjectFallbackQuestions: candidates.subjectFallbackQuestions,
    progressByQid,
    nowMs,
  })

  const config = STAGE_CONFIGS[input.stage]
  const questId = `qst_${randomUUID().replace(/-/g, "").slice(0, 16)}`
  const bossMaxHp = config.hasBossHp ? selected.length : null

  const questToken = signQuestSession({
    questId,
    userId,
    subjectId: input.subjectId,
    subjectName: candidates.subjectName,
    topicId: input.topicId,
    topicName: candidates.topicName,
    stage: input.stage,
    defendShield,
    questionIds: selected.map((q) => q.id),
    rescueQuestionIds: rescuePool.map((q) => q.id),
    maxHearts: config.maxHearts,
    bossMaxHp,
  })

  return {
    ok: true,
    data: {
      questToken,
      questId,
      subjectId: input.subjectId,
      subjectName: candidates.subjectName,
      topicId: input.topicId,
      topicName: candidates.topicName,
      stage: input.stage,
      defendShield,
      timePerQuestionSec: config.timePerQuestionSec,
      maxHearts: config.maxHearts,
      bossMaxHp,
      lifelines: {
        fiftyFifty: 1,
        mnemonicHint: 1,
      },
      questions: selected.map(toClientQuestion),
    },
  }
}

export async function getQuestHint(
  userId: string,
  questToken: string,
  questionId: string,
  hintType: "FIFTY_FIFTY" | "MNEMONIC"
): Promise<
  | { ok: true; data: QuestHintResponse }
  | { ok: false; status: number; code: string; message: string }
> {
  const claims = verifyQuestSession(questToken, userId)
  if (!claims) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUEST_TOKEN",
      message: "Quest session has expired or is invalid.",
    }
  }
  if (!claims.questionIds.includes(questionId)) {
    return {
      ok: false,
      status: 400,
      code: "QUESTION_NOT_IN_QUEST",
      message: "Question does not belong to this quest session.",
    }
  }

  const map = await loadQuestionsByIds([questionId])
  const q = map.get(questionId)
  if (!q) {
    return {
      ok: false,
      status: 404,
      code: "QUESTION_NOT_FOUND",
      message: "Question could not be found.",
    }
  }

  const runtime = getOrCreateQuestRuntime(claims.questId, claims.expMs)
  if (hintType === "FIFTY_FIFTY") {
    if (runtime.fiftyFiftyUsed >= 1) {
      return {
        ok: false,
        status: 400,
        code: "LIFELINE_EXHAUSTED",
        message: "You have already used your 50/50 lifeline in this run.",
      }
    }
    runtime.fiftyFiftyUsed += 1
    const wrongKeys = q.options
      .filter((o) => !o.isCorrect)
      .map((o) => o.optionKey)
    // Deterministic pick of up to 2 wrong keys using questId + questionId
    const seed =
      (claims.questId.charCodeAt(claims.questId.length - 1) +
        questionId.charCodeAt(questionId.length - 1)) %
      Math.max(1, wrongKeys.length)
    const rotated = [
      ...wrongKeys.slice(seed),
      ...wrongKeys.slice(0, seed),
    ]
    return {
      ok: true,
      data: {
        questionId,
        hintType: "FIFTY_FIFTY",
        eliminatedKeys: rotated.slice(0, Math.min(2, rotated.length)),
      },
    }
  }

  if (runtime.mnemonicUsed >= 1) {
    return {
      ok: false,
      status: 400,
      code: "LIFELINE_EXHAUSTED",
      message: "You have already used your Hint lifeline in this run.",
    }
  }
  runtime.mnemonicUsed += 1

  return {
    ok: true,
    data: {
      questionId,
      hintType: "MNEMONIC",
      hintText: buildSafeHintText(q),
    },
  }
}

export async function checkQuestAnswer(
  userId: string,
  questToken: string,
  questionId: string,
  optionKey: "A" | "B" | "C" | "D"
): Promise<
  | { ok: true; data: QuestAnswerFeedback }
  | { ok: false; status: number; code: string; message: string }
> {
  const claims = verifyQuestSession(questToken, userId)
  if (!claims) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUEST_TOKEN",
      message: "Quest session has expired or is invalid.",
    }
  }
  if (!claims.questionIds.includes(questionId)) {
    return {
      ok: false,
      status: 400,
      code: "QUESTION_NOT_IN_QUEST",
      message: "Question does not belong to this quest session.",
    }
  }

  const map = await loadQuestionsByIds([questionId])
  const q = map.get(questionId)
  const correctOpt = q?.options.find((o) => o.isCorrect)
  if (!q || !correctOpt) {
    return {
      ok: false,
      status: 404,
      code: "QUESTION_NOT_FOUND",
      message: "Question could not be verified.",
    }
  }

  // Lock the user's first submitted choice per (questId, questionId) to prevent answer-oracle probing
  const runtime = getOrCreateQuestRuntime(claims.questId, claims.expMs)
  const lockedKey = runtime.lockedAnswers.get(questionId) ?? optionKey
  if (!runtime.lockedAnswers.has(questionId)) {
    runtime.lockedAnswers.set(questionId, optionKey)
  }

  return {
    ok: true,
    data: {
      questionId,
      isCorrect: lockedKey === correctOpt.optionKey,
      correctOptionKey: correctOpt.optionKey,
      explanation: q.explanation,
      mnemonic: q.mnemonic,
      confusionTitle: q.confusionTitle,
      confusionNote: q.confusionNote,
    },
  }
}

export async function startQuestRescue(
  userId: string,
  questToken: string
): Promise<
  | { ok: true; data: QuestRescueStartResponse }
  | { ok: false; status: number; code: string; message: string }
> {
  const claims = verifyQuestSession(questToken, userId)
  if (!claims) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUEST_TOKEN",
      message: "Quest session has expired or is invalid.",
    }
  }
  if (claims.rescueQuestionIds.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "RESCUE_UNAVAILABLE",
      message: "No rescue review questions available for this run.",
    }
  }

  const map = await loadQuestionsByIds(claims.rescueQuestionIds)
  const rescueQuestions = claims.rescueQuestionIds
    .map((id) => map.get(id))
    .filter((q): q is InternalQuestionRecord => Boolean(q))
    .map(toClientQuestion)

  return { ok: true, data: { rescueQuestions } }
}

export async function verifyQuestRescue(
  userId: string,
  questToken: string,
  answers: Array<{ questionId: string; optionKey: "A" | "B" | "C" | "D" }>
): Promise<
  | { ok: true; data: QuestRescueVerifyResponse }
  | { ok: false; status: number; code: string; message: string }
> {
  const claims = verifyQuestSession(questToken, userId)
  if (!claims) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUEST_TOKEN",
      message: "Quest session has expired or is invalid.",
    }
  }

  const runtime = getOrCreateQuestRuntime(claims.questId, claims.expMs)
  if (runtime.rescueAttempted) {
    return {
      ok: false,
      status: 409,
      code: "RESCUE_ALREADY_USED",
      message: "Heart rescue can only be attempted once per quest run.",
    }
  }
  runtime.rescueAttempted = true

  const map = await loadQuestionsByIds(claims.rescueQuestionIds)
  const ansByQid = new Map(answers.map((a) => [a.questionId, a.optionKey]))
  const feedback: QuestAnswerFeedback[] = []
  let correctCount = 0

  for (const qid of claims.rescueQuestionIds) {
    const q = map.get(qid)
    const correctOpt = q?.options.find((o) => o.isCorrect)
    if (!q || !correctOpt) continue
    const chosen = ansByQid.get(qid)
    const isCorrect = chosen === correctOpt.optionKey
    if (isCorrect) correctCount += 1
    feedback.push({
      questionId: qid,
      isCorrect,
      correctOptionKey: correctOpt.optionKey,
      explanation: q.explanation,
      mnemonic: q.mnemonic,
      confusionTitle: q.confusionTitle,
      confusionNote: q.confusionNote,
    })
  }

  const totalCount = feedback.length
  const healed = totalCount > 0 && correctCount >= Math.min(2, totalCount)
  if (healed) {
    runtime.rescueHealed = true
  }

  return {
    ok: true,
    data: {
      healed,
      correctCount,
      totalCount,
      feedback,
    },
  }
}

export async function completeQuestRun(
  userId: string,
  questToken: string,
  submittedAnswers: Array<{
    questionId: string
    optionKey: "A" | "B" | "C" | "D" | null
    timeSpentSec?: number
  }>
): Promise<
  | { ok: true; data: QuestCompleteSummary }
  | { ok: false; status: number; code: string; message: string }
> {
  const claims = verifyQuestSession(questToken, userId)
  if (!claims) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUEST_TOKEN",
      message: "Quest session has expired or is invalid.",
    }
  }

  const completedStore = getCompletedQuestStore()
  const nowMs = Date.now()
  evictExpiredAndCap(completedStore, (_k, exp) => exp <= nowMs)
  if (completedStore.has(claims.questId)) {
    return {
      ok: false,
      status: 409,
      code: "QUEST_ALREADY_COMPLETED",
      message: "This quest run has already been completed.",
    }
  }

  const runtime = getOrCreateQuestRuntime(claims.questId, claims.expMs)
  const questionMap = await loadQuestionsByIds(claims.questionIds)
  const answerMap = new Map(
    submittedAnswers.map((a) => [a.questionId, a])
  )

  let correctCount = 0
  let wrongCount = 0
  let currentCombo = 0
  let maxCombo = 0
  let totalTimeSec = 0

  const reviewItems: QuestCompleteSummary["reviewItems"] = []
  const gradedForFsrs: Array<{
    questionId: string
    isCorrect: boolean
    fastCombo: boolean
  }> = []

  for (const qid of claims.questionIds) {
    const q = questionMap.get(qid)
    const correctOpt = q?.options.find((o) => o.isCorrect)
    if (!q || !correctOpt) continue

    const submitted = answerMap.get(qid)
    // Prefer server-locked first answer from ANSWER action so probing ANSWER can never cheat COMPLETE
    const selectedKey =
      runtime.lockedAnswers.get(qid) ?? submitted?.optionKey ?? null
    const timeSec = Math.max(
      2,
      Math.min(180, Math.round(submitted?.timeSpentSec ?? 15))
    )
    totalTimeSec += timeSec

    const isCorrect = selectedKey === correctOpt.optionKey
    if (isCorrect) {
      correctCount += 1
      currentCombo += 1
      if (currentCombo > maxCombo) maxCombo = currentCombo
    } else {
      wrongCount += 1
      currentCombo = 0
    }

    if (selectedKey !== null) {
      gradedForFsrs.push({
        questionId: qid,
        isCorrect,
        fastCombo: isCorrect && currentCombo >= 3 && timeSec <= 12,
      })
    }

    reviewItems.push({
      questionId: qid,
      statement: q.statement,
      selectedOptionKey: selectedKey,
      correctOptionKey: correctOpt.optionKey,
      isCorrect,
      explanation: q.explanation,
    })
  }

  const totalCount = reviewItems.length
  const accuracyPercent =
    totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0
  const config = STAGE_CONFIGS[claims.stage]
  const feverTriggered = maxCombo >= 5
  const allowedHeartLosses =
    config.maxHearts === null
      ? Number.POSITIVE_INFINITY
      : config.maxHearts + (runtime.rescueHealed ? 1 : 0)
  const survivedHearts = wrongCount < allowedHeartLosses
  const passed = accuracyPercent >= config.passAccuracy && survivedHearts
  const bossDefeated = claims.stage === "BOSS" && passed
  const shieldRestored = claims.defendShield && accuracyPercent >= 60

  const starsEarned: 0 | 1 | 2 | 3 =
    !passed
      ? 0
      : accuracyPercent >= 90
        ? 3
        : accuracyPercent >= 75
          ? 2
          : 1

  const comboBonus = Math.min(25, maxCombo * 3)
  const rawXp =
    correctCount * config.baseXpPerCorrect +
    (passed ? config.clearBonusXp : 0) +
    comboBonus +
    (feverTriggered ? 10 : 0) +
    (shieldRestored ? 15 : 0)

  const nextStageOrder: QuestStageId[] = ["LEARN", "PRACTICE", "BLITZ", "BOSS"]
  const currentIdx = nextStageOrder.indexOf(claims.stage)
  const nextRecommendedStage: QuestStageId | null =
    passed && currentIdx >= 0 && currentIdx < nextStageOrder.length - 1
      ? nextStageOrder[currentIdx + 1]
      : null

  let updatedMasteryScore = accuracyPercent

  if (isMemoryTestMode()) {
    const runsUsedBefore = getDailyRunsUsed(userId)
    incrementDailyRunsUsed(userId)
    const xpCapped = runsUsedBefore >= DAILY_XP_CAP_RUNS
    const xpEarned = xpCapped ? 0 : rawXp
    const progressMap = getUserProgressMap(userId)
    for (const item of gradedForFsrs) {
      const prev =
        progressMap[item.questionId] ??
        createInitialProgress(item.questionId, nowMs)
      const rating = item.isCorrect ? (item.fastCombo ? 4 : 3) : 1
      progressMap[item.questionId] = scheduleFsrsReview(prev, rating, nowMs)
    }

    const state = getPlatformState()
    const topicQids = state.questions
      .filter((q) => q.topicId === claims.topicId && q.status === "PUBLISHED")
      .map((q) => q.id)
    let tAns = 0
    let tCor = 0
    for (const qid of topicQids) {
      const p = progressMap[qid]
      if (p && (p.lastReviewedAtMs !== null || p.repetitions > 0 || p.mistakeCount > 0)) {
        tAns += Math.max(1, p.repetitions + p.mistakeCount)
        tCor += p.repetitions
      }
    }
    updatedMasteryScore =
      tAns > 0 ? Math.round((tCor / tAns) * 100) : accuracyPercent
    if (bossDefeated) {
      updatedMasteryScore = Math.max(updatedMasteryScore, 80)
    }

    const hub = getHubState()
    hub.xpBonusByUser[userId] = (hub.xpBonusByUser[userId] ?? 0) + xpEarned

    if (bossDefeated || shieldRestored) {
      pushUserNotification(userId, {
        title: bossDefeated
          ? `Topic Conquered: ${claims.topicName}`
          : `Shield Restored: ${claims.topicName}`,
        body: `${accuracyPercent}% accuracy in ${claims.subjectName}${xpEarned > 0 ? ` (+${xpEarned} XP)` : ""}.`,
        href: `/quest?subject=${claims.subjectId}`,
      })
    }

    completedStore.set(claims.questId, claims.expMs)
    getQuestRuntimeStore().delete(claims.questId)

    return {
      ok: true,
      data: {
        questId: claims.questId,
        subjectId: claims.subjectId,
        subjectName: claims.subjectName,
        topicId: claims.topicId,
        topicName: claims.topicName,
        stage: claims.stage,
        defendShield: claims.defendShield,
        correctCount,
        totalCount,
        accuracyPercent,
        maxCombo,
        feverTriggered,
        bossDefeated,
        shieldRestored,
        passed,
        starsEarned,
        xpEarned,
        xpCapped,
        updatedMasteryScore,
        nextRecommendedStage,
        reviewItems,
      },
    }
  }

  // Prisma durable persistence: QuestRun PK prevents cross-restart replay,
  // durable daily XP cap via quest_runs table, plus FSRS + mastery + Dhaka activity/streak sync.
  const existingProgressRows = await prisma.userQuestionProgress.findMany({
    where: {
      userId,
      questionId: { in: gradedForFsrs.map((g) => g.questionId) },
    },
  })
  const existingProgressByQid = new Map(
    existingProgressRows.map((r) => [r.questionId, r])
  )

  const todayKey = dhakaDayKey(nowMs)
  const boundedStudySec = Math.max(15, Math.min(1800, totalTimeSec))
  const answeredCount = Math.min(50, gradedForFsrs.length)

  let xpEarned = 0
  let xpCapped = false

  try {
    const txRes = await prisma.$transaction(async (tx) => {
      const durableRunsBefore = await tx.questRun.count({
        where: { userId, dayKey: todayKey },
      })
      const capped = durableRunsBefore >= DAILY_XP_CAP_RUNS
      const awarded = capped ? 0 : rawXp

      // Durable single-use replay guard via PK on quest_runs
      await tx.questRun.create({
        data: {
          id: claims.questId,
          userId,
          subjectId: claims.subjectId,
          topicId: claims.topicId,
          mode: claims.stage,
          dayKey: todayKey,
          xpAwarded: awarded,
          accuracyPct: Math.max(0, Math.min(100, accuracyPercent)),
          completedAt: new Date(nowMs),
        },
      })

      const existingMastery = await tx.userTopicMastery.findUnique({
        where: { userId_topicId: { userId, topicId: claims.topicId } },
      })

      const nextTotalAnswered =
        (existingMastery?.totalAnswered ?? 0) + gradedForFsrs.length
      const nextTotalCorrect =
        (existingMastery?.totalCorrect ?? 0) + correctCount
      const nextTotalTime = (existingMastery?.totalTimeSec ?? 0) + totalTimeSec
      let nextMasteryScore =
        nextTotalAnswered > 0
          ? Math.round((nextTotalCorrect / nextTotalAnswered) * 100)
          : accuracyPercent
      if (bossDefeated) {
        nextMasteryScore = Math.max(nextMasteryScore, 80)
      } else if (claims.stage === "BLITZ" && passed) {
        nextMasteryScore = Math.max(nextMasteryScore, 65)
      }
      nextMasteryScore = Math.max(0, Math.min(100, nextMasteryScore))

      for (const item of gradedForFsrs) {
        const existing = existingProgressByQid.get(item.questionId)
        const currentState = existing
          ? {
              questionId: existing.questionId,
              schedulerVersion: existing.schedulerVersion,
              repetitions: existing.repetitions,
              intervalDays: existing.intervalDays,
              easeFactor: existing.easeFactor,
              stability: existing.stability,
              difficulty: existing.difficulty,
              mistakeCount: existing.mistakeCount,
              isBookmarked: existing.isBookmarked,
              personalNote: existing.personalNote ?? "",
              nextReviewAtMs: existing.nextReviewAt.getTime(),
              lastReviewedAtMs: existing.lastReviewedAt?.getTime() ?? null,
            }
          : createInitialProgress(item.questionId, nowMs)

        const rating = item.isCorrect ? (item.fastCombo ? 4 : 3) : 1
        const scheduled = scheduleFsrsReview(currentState, rating, nowMs)

        await tx.userQuestionProgress.upsert({
          where: { userId_questionId: { userId, questionId: item.questionId } },
          create: {
            userId,
            questionId: item.questionId,
            schedulerVersion: scheduled.schedulerVersion,
            repetitions: scheduled.repetitions,
            intervalDays: scheduled.intervalDays,
            easeFactor: scheduled.easeFactor,
            stability: scheduled.stability,
            difficulty: scheduled.difficulty,
            mistakeCount: scheduled.mistakeCount,
            nextReviewAt: new Date(scheduled.nextReviewAtMs),
            lastReviewedAt: new Date(nowMs),
            lastSeenAt: new Date(nowMs),
          },
          update: {
            schedulerVersion: scheduled.schedulerVersion,
            repetitions: scheduled.repetitions,
            intervalDays: scheduled.intervalDays,
            easeFactor: scheduled.easeFactor,
            stability: scheduled.stability,
            difficulty: scheduled.difficulty,
            mistakeCount: scheduled.mistakeCount,
            nextReviewAt: new Date(scheduled.nextReviewAtMs),
            lastReviewedAt: new Date(nowMs),
            lastSeenAt: new Date(nowMs),
          },
        })
      }

      await tx.userTopicMastery.upsert({
        where: { userId_topicId: { userId, topicId: claims.topicId } },
        create: {
          userId,
          topicId: claims.topicId,
          totalAnswered: nextTotalAnswered,
          totalCorrect: nextTotalCorrect,
          totalTimeSec: nextTotalTime,
          masteryScore: nextMasteryScore,
          calculatedAt: new Date(nowMs),
        },
        update: {
          totalAnswered: nextTotalAnswered,
          totalCorrect: nextTotalCorrect,
          totalTimeSec: nextTotalTime,
          masteryScore: nextMasteryScore,
          calculatedAt: new Date(nowMs),
        },
      })

      await tx.user.update({
        where: { id: userId },
        data: {
          ...(awarded > 0 ? { contributorPoints: { increment: awarded } } : {}),
          lastActiveAt: new Date(nowMs),
        },
      })

      if (bossDefeated || shieldRestored) {
        await tx.notification.create({
          data: {
            userId,
            type: "QUEST_COMPLETE",
            title: bossDefeated
              ? `Topic Conquered: ${claims.topicName}`
              : `Shield Restored: ${claims.topicName}`,
            body: `${accuracyPercent}% accuracy in ${claims.subjectName}${awarded > 0 ? ` (+${awarded} XP)` : ""}.`,
            data: { href: `/quest?subject=${claims.subjectId}` },
          },
        })
      }

      return { nextMasteryScore, awarded, capped }
    })

    updatedMasteryScore = txRes.nextMasteryScore
    xpEarned = txRes.awarded
    xpCapped = txRes.capped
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
        code: "QUEST_ALREADY_COMPLETED",
        message: "This quest run has already been completed.",
      }
    }
    throw err
  }

  if (answeredCount > 0) {
    await bumpDailyActivityPrisma(
      userId,
      answeredCount,
      boundedStudySec,
      answeredCount
    )
  }

  if (xpEarned > 0) {
    void invalidateCacheByPrefix("leaderboard:")
  }

  // Mark replay guard only after durable DB transaction succeeds
  completedStore.set(claims.questId, claims.expMs)
  getQuestRuntimeStore().delete(claims.questId)

  return {
    ok: true,
    data: {
      questId: claims.questId,
      subjectId: claims.subjectId,
      subjectName: claims.subjectName,
      topicId: claims.topicId,
      topicName: claims.topicName,
      stage: claims.stage,
      defendShield: claims.defendShield,
      correctCount,
      totalCount,
      accuracyPercent,
      maxCombo,
      feverTriggered,
      bossDefeated,
      shieldRestored,
      passed,
      starsEarned,
      xpEarned,
      xpCapped,
      updatedMasteryScore,
      nextRecommendedStage,
      reviewItems,
    },
  }
}
