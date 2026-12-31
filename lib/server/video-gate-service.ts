import "server-only"
import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/server/prisma"
import {
  getPlatformState,
  getUserVideoProgressMap,
} from "@/lib/server/platform-store"

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}
import { extractYouTubeVideoId } from "@/lib/youtube"
import type {
  ExamVideoGateInfo,
  UserVideoProgressSummary,
  VideoLesson,
} from "@/types/domain"

const MAX_HEARTBEAT_DELTA_SEC = 30
const DEFAULT_MIN_WATCH_PERCENT = 80

export function isVideoGateSatisfied(
  requireVideoBeforeExam: boolean,
  minVideoWatchPercent: number,
  videoLesson: VideoLesson | null,
  progress: UserVideoProgressSummary | null,
  hasActiveAttempt: boolean
): boolean {
  if (!videoLesson || !requireVideoBeforeExam || hasActiveAttempt) {
    return true
  }
  const required = Math.max(
    0,
    Math.min(100, Math.round(minVideoWatchPercent ?? DEFAULT_MIN_WATCH_PERCENT))
  )
  if (required <= 0) return true
  if (!progress) return false
  return progress.watchPercent >= required
}

export async function resolveOrUpsertVideoLesson(input: {
  videoLessonId?: string | null
  youtubeUrlOrId?: string | null
  title?: string | null
  durationSec?: number | null
  topicId?: string | null
}): Promise<
  | { ok: true; videoLesson: VideoLesson | null }
  | { ok: false; status: number; code: string; message: string }
> {
  const trimmedUrl = input.youtubeUrlOrId?.trim() || ""
  const trimmedId = input.videoLessonId?.trim() || ""

  if (!trimmedUrl && !trimmedId) {
    return { ok: true, videoLesson: null }
  }

  if (trimmedUrl) {
    const ytId = extractYouTubeVideoId(trimmedUrl)
    if (!ytId) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_YOUTUBE_URL",
        message:
          "Please enter a valid YouTube video URL (youtube.com/watch?v=..., youtu.be/..., shorts/...) or 11-character video ID.",
      }
    }

    const cleanTitle =
      input.title?.trim() || `YouTube Lesson (${ytId})`
    const cleanDuration =
      typeof input.durationSec === "number" &&
      Number.isFinite(input.durationSec) &&
      input.durationSec > 0
        ? Math.round(input.durationSec)
        : 0
    const cleanTopicId = input.topicId?.trim() || null

    if (isMemoryTestMode()) {
      const state = getPlatformState()
      const existing = state.videos.find((v) => v.youtubeVideoId === ytId)
      if (existing) {
        if (input.title?.trim()) existing.title = input.title.trim()
        if (cleanDuration > 0) existing.durationSec = cleanDuration
        if (cleanTopicId) existing.topicId = cleanTopicId
        return { ok: true, videoLesson: existing }
      }
      const created: VideoLesson = {
        id: `vid_${randomUUID().slice(0, 10)}`,
        youtubeVideoId: ytId,
        title: cleanTitle,
        durationSec: cleanDuration,
        topicId: cleanTopicId,
      }
      state.videos.push(created)
      return { ok: true, videoLesson: created }
    }

    const existing = await prisma.videoLesson.findUnique({
      where: { youtubeVideoId: ytId },
    })

    if (existing) {
      const updated = await prisma.videoLesson.update({
        where: { id: existing.id },
        data: {
          ...(input.title?.trim() ? { title: input.title.trim() } : {}),
          ...(cleanDuration > 0 ? { durationSec: cleanDuration } : {}),
          ...(cleanTopicId ? { topicId: cleanTopicId } : {}),
        },
      })
      return {
        ok: true,
        videoLesson: {
          id: updated.id,
          youtubeVideoId: updated.youtubeVideoId,
          title: updated.title,
          durationSec: updated.durationSec,
          topicId: updated.topicId,
        },
      }
    }

    const created = await prisma.videoLesson.create({
      data: {
        youtubeVideoId: ytId,
        title: cleanTitle,
        durationSec: cleanDuration,
        topicId: cleanTopicId,
        publishedAt: new Date(),
      },
    })
    return {
      ok: true,
      videoLesson: {
        id: created.id,
        youtubeVideoId: created.youtubeVideoId,
        title: created.title,
        durationSec: created.durationSec,
        topicId: created.topicId,
      },
    }
  }

  // Lookup by videoLessonId
  if (isMemoryTestMode()) {
    const found =
      getPlatformState().videos.find((v) => v.id === trimmedId) ?? null
    if (!found) {
      return {
        ok: false,
        status: 404,
        code: "VIDEO_NOT_FOUND",
        message: "Selected video lesson was not found.",
      }
    }
    return { ok: true, videoLesson: found }
  }

  const found = await prisma.videoLesson.findUnique({
    where: { id: trimmedId },
  })
  if (!found) {
    return {
      ok: false,
      status: 404,
      code: "VIDEO_NOT_FOUND",
      message: "Selected video lesson was not found.",
    }
  }
  return {
    ok: true,
    videoLesson: {
      id: found.id,
      youtubeVideoId: found.youtubeVideoId,
      title: found.title,
      durationSec: found.durationSec,
      topicId: found.topicId,
    },
  }
}

export async function getVideoProgressMapForUser(
  userId: string,
  videoLessonIds?: string[]
): Promise<Record<string, UserVideoProgressSummary>> {
  if (videoLessonIds && videoLessonIds.length === 0) return {}

  if (isMemoryTestMode()) {
    const map = getUserVideoProgressMap(userId)
    if (!videoLessonIds) return { ...map }
    const filtered: Record<string, UserVideoProgressSummary> = {}
    for (const id of videoLessonIds) {
      if (map[id]) filtered[id] = map[id]
    }
    return filtered
  }

  const rows = await prisma.userVideoProgress.findMany({
    where: {
      userId,
      ...(videoLessonIds ? { videoLessonId: { in: videoLessonIds } } : {}),
    },
  })

  const result: Record<string, UserVideoProgressSummary> = {}
  for (const row of rows) {
    result[row.videoLessonId] = {
      videoLessonId: row.videoLessonId,
      watchedSec: row.watchedSec,
      durationSec: row.durationSec,
      lastPositionSec: row.lastPositionSec,
      maxReachedSec: row.maxReachedSec,
      watchPercent: row.watchPercent,
      completedAtMs: row.completedAt ? row.completedAt.getTime() : null,
    }
  }
  return result
}

export async function recordVideoWatchProgress(
  userId: string,
  videoLessonId: string,
  input: {
    watchedDeltaSec: number
    currentTimeSec: number
    durationSec?: number
    ended?: boolean
  }
): Promise<
  | { ok: true; progress: UserVideoProgressSummary }
  | { ok: false; status: number; code: string; message: string }
> {
  const safeDelta = Math.max(
    0,
    Math.min(
      MAX_HEARTBEAT_DELTA_SEC,
      Math.round(Number.isFinite(input.watchedDeltaSec) ? input.watchedDeltaSec : 0)
    )
  )
  const safePosition = Math.max(
    0,
    Math.round(Number.isFinite(input.currentTimeSec) ? input.currentTimeSec : 0)
  )
  const reportedDuration =
    typeof input.durationSec === "number" &&
    Number.isFinite(input.durationSec) &&
    input.durationSec >= 5
      ? Math.round(input.durationSec)
      : 0

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const video = state.videos.find((v) => v.id === videoLessonId)
    if (!video) {
      return {
        ok: false,
        status: 404,
        code: "VIDEO_NOT_FOUND",
        message: "Video lesson not found.",
      }
    }

    // Never allow student progress heartbeats to mutate global VideoLesson.durationSec
    const effectiveDuration =
      video.durationSec > 0
        ? Math.max(video.durationSec, safePosition)
        : Math.max(reportedDuration, safePosition)

    const userMap = getUserVideoProgressMap(userId)
    const existing = userMap[videoLessonId]
    const prevWatched = existing?.watchedSec ?? 0
    const prevPercent = existing?.watchPercent ?? 0
    const nextWatchedRaw = prevWatched + safeDelta
    const nextWatched =
      effectiveDuration > 0
        ? Math.min(effectiveDuration, nextWatchedRaw)
        : nextWatchedRaw

    let computedPercent =
      effectiveDuration > 0
        ? Math.min(100, Math.round((nextWatched / effectiveDuration) * 100))
        : nextWatched >= 30
          ? 100
          : Math.min(95, Math.round((nextWatched / 30) * 100))

    if (
      input.ended &&
      effectiveDuration > 0 &&
      nextWatched >= Math.floor(effectiveDuration * 0.75)
    ) {
      computedPercent = 100
    }

    const nextPercent = Math.max(prevPercent, computedPercent)
    const nowMs = Date.now()
    const completedAtMs =
      existing?.completedAtMs ??
      (nextPercent >= DEFAULT_MIN_WATCH_PERCENT ? nowMs : null)

    const summary: UserVideoProgressSummary = {
      videoLessonId,
      watchedSec: nextWatched,
      durationSec: effectiveDuration,
      lastPositionSec: safePosition,
      maxReachedSec: Math.max(existing?.maxReachedSec ?? 0, safePosition),
      watchPercent: nextPercent,
      completedAtMs,
    }
    userMap[videoLessonId] = summary
    return { ok: true, progress: summary }
  }

  const video = await prisma.videoLesson.findUnique({
    where: { id: videoLessonId },
  })
  if (!video) {
    return {
      ok: false,
      status: 404,
      code: "VIDEO_NOT_FOUND",
      message: "Video lesson not found.",
    }
  }

  // Never let student progress heartbeats overwrite global VideoLesson.durationSec
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.userVideoProgress.findUnique({
      where: { userId_videoLessonId: { userId, videoLessonId } },
    })

    // Enforce wall-clock cadence and total elapsed ceiling from first watch to block rapid-fire spoofing
    const nowMs = Date.now()
    const INITIAL_GRACE_SEC = 10
    const prevWatched = existing?.watchedSec ?? 0
    let acceptedDelta = Math.min(safeDelta, 15)
    if (existing) {
      const elapsedSinceLastSec = Math.max(
        0,
        Math.floor((nowMs - existing.updatedAt.getTime()) / 1000)
      )
      const elapsedSinceStartSec = Math.max(
        0,
        Math.floor((nowMs - existing.createdAt.getTime()) / 1000)
      )
      const totalAllowedBudget = Math.max(
        0,
        elapsedSinceStartSec + INITIAL_GRACE_SEC - prevWatched
      )
      acceptedDelta =
        elapsedSinceLastSec < 2
          ? 0
          : Math.min(safeDelta, elapsedSinceLastSec + 1, totalAllowedBudget)
    }

    const effectiveDuration =
      video.durationSec > 0
        ? Math.max(video.durationSec, existing?.durationSec ?? 0, safePosition)
        : Math.max(60, reportedDuration, existing?.durationSec ?? 0, safePosition)
    const prevPercent = existing?.watchPercent ?? 0
    const nextWatchedRaw = prevWatched + acceptedDelta
    const nextWatched =
      effectiveDuration > 0
        ? Math.min(effectiveDuration, nextWatchedRaw)
        : nextWatchedRaw

    let computedPercent =
      effectiveDuration > 0
        ? Math.min(100, Math.round((nextWatched / effectiveDuration) * 100))
        : nextWatched >= 30
          ? 100
          : Math.min(95, Math.round((nextWatched / 30) * 100))

    if (
      input.ended &&
      effectiveDuration > 0 &&
      nextWatched >= Math.floor(effectiveDuration * 0.75)
    ) {
      computedPercent = 100
    }

    const nextPercent = Math.max(prevPercent, computedPercent)
    const nextCompletedAt =
      existing?.completedAt ??
      (nextPercent >= DEFAULT_MIN_WATCH_PERCENT ? new Date() : null)

    const saved = await tx.userVideoProgress.upsert({
      where: { userId_videoLessonId: { userId, videoLessonId } },
      create: {
        userId,
        videoLessonId,
        watchedSec: nextWatched,
        durationSec: effectiveDuration,
        lastPositionSec: safePosition,
        maxReachedSec: safePosition,
        watchPercent: nextPercent,
        completedAt: nextCompletedAt,
      },
      update: {
        watchedSec: nextWatched,
        durationSec: effectiveDuration,
        lastPositionSec: safePosition,
        maxReachedSec: Math.max(existing?.maxReachedSec ?? 0, safePosition),
        watchPercent: nextPercent,
        completedAt: nextCompletedAt,
      },
    })

    if (acceptedDelta > 0) {
      const today = new Date()
      today.setUTCHours(0, 0, 0, 0)
      await tx.dailyLearningActivity.upsert({
        where: { userId_day: { userId, day: today } },
        create: {
          userId,
          day: today,
          studySec: acceptedDelta,
          questionsAnswered: 0,
          reviewsCompleted: 0,
        },
        update: {
          studySec: { increment: acceptedDelta },
        },
      })
    }

    return saved
  })

  return {
    ok: true,
    progress: {
      videoLessonId: result.videoLessonId,
      watchedSec: result.watchedSec,
      durationSec: result.durationSec,
      lastPositionSec: result.lastPositionSec,
      maxReachedSec: result.maxReachedSec,
      watchPercent: result.watchPercent,
      completedAtMs: result.completedAt ? result.completedAt.getTime() : null,
    },
  }
}

export async function getExamVideoGateForUser(
  userId: string,
  examId: string,
  challengeId: string | null = null
): Promise<ExamVideoGateInfo | null> {
  const now = new Date()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const exam = state.exams.find(
      (e) =>
        e.id === examId &&
        (e.status === "PUBLISHED" ||
          e.status === "LIVE" ||
          e.status === "ARCHIVED") &&
        (e.visibility === "PUBLIC" || e.ownerId === userId)
    )
    if (!exam) return null

    const videoLesson = exam.videoLessonId
      ? (state.videos.find((v) => v.id === exam.videoLessonId) ??
        exam.videoLesson ??
        null)
      : (exam.videoLesson ?? null)

    const hasActiveAttempt = state.attempts.some(
      (a) =>
        a.userId === userId &&
        a.examId === examId &&
        (a.challengeId ?? null) === (challengeId ?? null) &&
        a.status === "IN_PROGRESS" &&
        a.expiresAtMs > now.getTime()
    )
    const progress = videoLesson
      ? (getUserVideoProgressMap(userId)[videoLesson.id] ?? null)
      : null
    const requireVideoBeforeExam = Boolean(
      videoLesson && exam.requireVideoBeforeExam
    )
    const minVideoWatchPercent =
      exam.minVideoWatchPercent ?? DEFAULT_MIN_WATCH_PERCENT

    const canStartExam = isVideoGateSatisfied(
      requireVideoBeforeExam,
      minVideoWatchPercent,
      videoLesson,
      progress,
      hasActiveAttempt
    )

    return {
      examId: exam.id,
      examTitle: exam.title,
      durationMin: exam.durationMin,
      supportsOmr: exam.supportsOmr ?? true,
      omrExtraMin: exam.omrExtraMin ?? 15,
      questionCount: exam.questionCount ?? exam.questionIds.length,
      marksPerCorrectCenti: exam.marksPerCorrectCenti,
      negativeMarkCenti: exam.negativeMarkCenti,
      hasActiveAttempt,
      requireVideoBeforeExam,
      minVideoWatchPercent,
      videoLesson,
      progress,
      canStartExam,
    }
  }

  const dbExam = await prisma.exam.findFirst({
    where: {
      id: examId,
      status: { in: ["PUBLISHED", "LIVE", "ARCHIVED"] },
      deletedAt: null,
      OR: [{ visibility: "PUBLIC" }, { createdById: userId }],
    },
    select: {
      id: true,
      title: true,
      durationMin: true,
      supportsOmr: true,
      omrExtraMin: true,
      questionCount: true,
      marksPerCorrectCenti: true,
      negativeMarkCenti: true,
      videoLessonId: true,
      requireVideoBeforeExam: true,
      minVideoWatchPercent: true,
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
  })

  if (!dbExam) return null

  const [activeAttempt, progressRow] = await Promise.all([
    prisma.examAttempt.findFirst({
      where: {
        userId,
        examId,
        challengeId: challengeId ?? null,
        status: "IN_PROGRESS",
        expiresAt: { gt: now },
      },
      select: { id: true },
    }),
    dbExam.videoLessonId
      ? prisma.userVideoProgress.findUnique({
          where: {
            userId_videoLessonId: {
              userId,
              videoLessonId: dbExam.videoLessonId,
            },
          },
        })
      : Promise.resolve(null),
  ])

  const videoLesson: VideoLesson | null = dbExam.videoLesson
    ? {
        id: dbExam.videoLesson.id,
        youtubeVideoId: dbExam.videoLesson.youtubeVideoId,
        title: dbExam.videoLesson.title,
        durationSec: dbExam.videoLesson.durationSec,
        topicId: dbExam.videoLesson.topicId,
      }
    : null

  const progress: UserVideoProgressSummary | null = progressRow
    ? {
        videoLessonId: progressRow.videoLessonId,
        watchedSec: progressRow.watchedSec,
        durationSec: progressRow.durationSec,
        lastPositionSec: progressRow.lastPositionSec,
        maxReachedSec: progressRow.maxReachedSec,
        watchPercent: progressRow.watchPercent,
        completedAtMs: progressRow.completedAt
          ? progressRow.completedAt.getTime()
          : null,
      }
    : null

  const hasActiveAttempt = Boolean(activeAttempt)
  const requireVideoBeforeExam = Boolean(
    videoLesson && dbExam.requireVideoBeforeExam
  )
  const minVideoWatchPercent =
    dbExam.minVideoWatchPercent ?? DEFAULT_MIN_WATCH_PERCENT

  const canStartExam = isVideoGateSatisfied(
    requireVideoBeforeExam,
    minVideoWatchPercent,
    videoLesson,
    progress,
    hasActiveAttempt
  )

  return {
    examId: dbExam.id,
    examTitle: dbExam.title,
    durationMin: dbExam.durationMin,
    supportsOmr: dbExam.supportsOmr,
    omrExtraMin: dbExam.omrExtraMin,
    questionCount: dbExam.questionCount || dbExam._count.draftQuestions,
    marksPerCorrectCenti: dbExam.marksPerCorrectCenti,
    negativeMarkCenti: dbExam.negativeMarkCenti,
    hasActiveAttempt,
    requireVideoBeforeExam,
    minVideoWatchPercent,
    videoLesson,
    progress,
    canStartExam,
  }
}
