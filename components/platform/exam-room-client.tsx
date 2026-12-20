"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { YouTubeLessonPlayer } from "@/components/platform/youtube-lesson-player"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks, recordOptionSelection } from "@/lib/engine/scoring"
import type {
  ExamAttempt,
  ExamVideoGateInfo,
  GradedAttemptQuestion,
  LiveAttemptQuestion,
  OptionKey,
  UserVideoProgressSummary,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  PlayCircle,
  RotateCcw,
  Target,
  Timer,
  Unlock,
  XCircle,
} from "lucide-react"

interface StartAttemptResponse {
  attempt: {
    id: string
    examId: string
    examTitle: string
    durationMin: number
    marksPerCorrectCenti: number
    negativeMarkCenti: number
    expiresAtMs: number
    questions: LiveAttemptQuestion[]
  }
}

interface ReviewOptionItem {
  optionKey: string
  label: string
  isCorrect: boolean
}

interface ReviewQuestionItem extends GradedAttemptQuestion {
  statement?: string
  explanation?: string
  options?: ReviewOptionItem[]
}

interface SubmitAttemptResponse {
  attempt: ExamAttempt & {
    gradedQuestions?: GradedAttemptQuestion[]
    review?: ReviewQuestionItem[]
  }
  explanations?: Record<
    string,
    {
      statement: string
      explanation: string
      correctOptionKey: string
      options?: ReviewOptionItem[]
    }
  >
}

type ResultFilter = "ALL" | "CORRECT" | "WRONG" | "SKIPPED"

export function ExamRoomClient({
  examId,
  challengeId,
  examCategory,
  initialVideoGate = null,
}: {
  examId: string
  challengeId?: string
  examCategory?: {
    name: string
    code: string
    brandColor: string
    brandIcon: string
  }
  initialVideoGate?: ExamVideoGateInfo | null
}) {
  const queryClient = useQueryClient()
  const [videoGate, setVideoGate] = useState<ExamVideoGateInfo | null>(
    initialVideoGate
  )
  const shouldShowPreExamVideo = Boolean(
    initialVideoGate?.videoLesson && !initialVideoGate.hasActiveAttempt
  )
  const [examLaunched, setExamLaunched] = useState(!shouldShowPreExamVideo)
  const [startingFromGate, setStartingFromGate] = useState(false)
  const [rewatchDialogOpen, setRewatchDialogOpen] = useState(false)

  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [examTitle, setExamTitle] = useState(initialVideoGate?.examTitle ?? "")
  const [marksPerCorrectCenti, setMarksPerCorrectCenti] = useState(
    initialVideoGate?.marksPerCorrectCenti ?? 100
  )
  const [negativeMarkCenti, setNegativeMarkCenti] = useState(
    initialVideoGate?.negativeMarkCenti ?? 25
  )
  const [questions, setQuestions] = useState<LiveAttemptQuestion[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [markedForReview, setMarkedForReview] = useState<Set<string>>(
    () => new Set()
  )
  const [remainingSec, setRemainingSec] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [loading, setLoading] = useState(!shouldShowPreExamVideo)
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<SubmitAttemptResponse | null>(null)
  const [resultFilter, setResultFilter] = useState<ResultFilter>("ALL")
  const autoSubmittedRef = useRef(false)
  const { isBookmarked, toggleBookmark } = useQuestionBookmarks({
    enabled: !loading && (questions.length > 0 || result !== null),
  })

  const handleStartExamClick = useCallback(async () => {
    setStartingFromGate(true)
    setError("")
    try {
      const { data } = await api.post<StartAttemptResponse>(
        `/exams/${examId}/attempts`,
        challengeId ? { challengeId } : undefined
      )
      setAttemptId(data.attempt.id)
      setExamTitle(data.attempt.examTitle)
      setMarksPerCorrectCenti(data.attempt.marksPerCorrectCenti)
      setNegativeMarkCenti(data.attempt.negativeMarkCenti)
      setQuestions(data.attempt.questions)
      setRemainingSec(
        Math.max(
          1,
          Math.round((data.attempt.expiresAtMs - Date.now()) / 1000)
        )
      )
      setExamLaunched(true)
    } catch (err) {
      if (err instanceof ApiError && err.code === "VIDEO_PREREQUISITE_REQUIRED") {
        try {
          const gateRes = await api.get<{ gate: ExamVideoGateInfo }>(
            `/exams/${examId}/video-gate${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ""}`
          )
          setVideoGate(gateRes.data.gate)
        } catch {
          setError(err.message)
        }
        setExamLaunched(false)
      } else {
        setError(
          err instanceof ApiError ? err.message : "Failed to start exam."
        )
      }
    } finally {
      setStartingFromGate(false)
    }
  }, [examId, challengeId])

  useEffect(() => {
    if (!examLaunched || attemptId) return
    let active = true
    async function startInitial() {
      try {
        const { data } = await api.post<StartAttemptResponse>(
          `/exams/${examId}/attempts`,
          challengeId ? { challengeId } : undefined
        )
        if (!active) return
        setAttemptId(data.attempt.id)
        setExamTitle(data.attempt.examTitle)
        setMarksPerCorrectCenti(data.attempt.marksPerCorrectCenti)
        setNegativeMarkCenti(data.attempt.negativeMarkCenti)
        setQuestions(data.attempt.questions)
        setRemainingSec(
          Math.max(
            1,
            Math.round((data.attempt.expiresAtMs - Date.now()) / 1000)
          )
        )
      } catch (err) {
        if (!active) return
        if (
          err instanceof ApiError &&
          err.code === "VIDEO_PREREQUISITE_REQUIRED"
        ) {
          try {
            const gateRes = await api.get<{ gate: ExamVideoGateInfo }>(
              `/exams/${examId}/video-gate${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ""}`
            )
            if (active) setVideoGate(gateRes.data.gate)
          } catch {
            if (active) setError(err.message)
          }
          setExamLaunched(false)
        } else {
          setError(
            err instanceof ApiError ? err.message : "Failed to start exam."
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void startInitial()
    return () => {
      active = false
    }
  }, [examLaunched, attemptId, examId, challengeId])

  const handleVideoProgressUpdate = useCallback(
    (nextProgress: UserVideoProgressSummary) => {
      setVideoGate((prev) => {
        if (!prev) return prev
        const unlocked =
          !prev.requireVideoBeforeExam ||
          prev.hasActiveAttempt ||
          nextProgress.watchPercent >= prev.minVideoWatchPercent
        return {
          ...prev,
          progress: nextProgress,
          canStartExam: unlocked,
        }
      })
    },
    []
  )

  // Track visibility / tab switches during live exam
  useEffect(() => {
    if (!attemptId || result) return
    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitches((prev) => prev + 1)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => document.removeEventListener("visibilitychange", onVisibility)
  }, [attemptId, result])

  // Sync native browser fullscreen exits (e.g. pressing Esc)
  useEffect(() => {
    const onFullscreenChange = () => {
      const nativeActive = Boolean(document.fullscreenElement)
      if (!nativeActive) {
        setIsFullscreen(false)
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange)
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange)
    }
  }, [])

  // Lock body scroll while immersive fullscreen overlay is active
  useEffect(() => {
    if (!isFullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isFullscreen])

  const exitNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen()
      }
    } catch {
      // ignore if browser blocks or unsupported
    }
  }, [])

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      setIsFullscreen(false)
      await exitNativeFullscreen()
      return
    }
    setIsFullscreen(true)
    try {
      const el = document.documentElement
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen()
      }
    } catch {
      // Immersive CSS fullscreen overlay remains active even if native API is restricted
    }
  }, [isFullscreen, exitNativeFullscreen])

  const performSubmit = useCallback(
    async (status: "SUBMITTED" | "AUTO_SUBMITTED" = "SUBMITTED") => {
      if (!attemptId || submitting) return
      setSubmitting(true)
      setConfirmOpen(false)
      setError("")
      try {
        const { data } = await api.post<SubmitAttemptResponse>(
          `/attempts/${attemptId}/submit`,
          {
            status,
            tabSwitchCount: tabSwitches,
            answers: questions.map((q) => ({
              questionId: q.questionId,
              selectedOptionKey: q.selectedOptionKey,
              firstSelectedOptionKey: q.firstSelectedOptionKey,
              eliminatedOptionKeys: q.eliminatedOptionKeys,
              confidence: q.confidence,
              timeSpentSec: q.timeSpentSec,
              changedCount: q.changedCount,
            })),
          }
        )
        setIsFullscreen(false)
        await exitNativeFullscreen()
        setResult(data)
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.attempts.all }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.workspaceSummary(true),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.workspaceSummary(false),
          }),
          queryClient.invalidateQueries({ queryKey: queryKeys.curriculum.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all }),
        ])
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to submit exam."
        )
      } finally {
        setSubmitting(false)
      }
    },
    [
      attemptId,
      submitting,
      tabSwitches,
      questions,
      exitNativeFullscreen,
      queryClient,
    ]
  )

  // Countdown timer + per-question time spent tracker + auto-submit on timeout
  useEffect(() => {
    if (!attemptId || result) return
    if (remainingSec <= 0) {
      if (!autoSubmittedRef.current && questions.length > 0) {
        autoSubmittedRef.current = true
        void performSubmit("AUTO_SUBMITTED")
      }
      return
    }
    const timer = setInterval(() => {
      setRemainingSec((s) => Math.max(0, s - 1))
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === activeIdx ? { ...q, timeSpentSec: q.timeSpentSec + 1 } : q
        )
      )
    }, 1000)
    return () => clearInterval(timer)
  }, [
    attemptId,
    result,
    remainingSec,
    activeIdx,
    questions.length,
    performSubmit,
  ])

  const selectOptionForQuestion = useCallback(
    (qIndex: number, key: OptionKey) => {
      setActiveIdx(qIndex)
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === qIndex ? recordOptionSelection(q, key) : q
        )
      )
    },
    []
  )

  const clearSelectionForQuestion = useCallback((qIndex: number) => {
    setActiveIdx(qIndex)
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, selectedOptionKey: null } : q
      )
    )
  }, [])

  const toggleReviewMark = useCallback((questionId: string) => {
    setMarkedForReview((prev) => {
      const next = new Set(prev)
      if (next.has(questionId)) {
        next.delete(questionId)
      } else {
        next.add(questionId)
      }
      return next
    })
  }, [])

  const jumpToQuestion = useCallback((idx: number) => {
    setActiveIdx(idx)
    const el = document.getElementById(`exam-question-${idx}`)
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [])

  const answeredCount = useMemo(
    () => questions.filter((q) => q.selectedOptionKey !== null).length,
    [questions]
  )
  const guessedCount = useMemo(
    () => questions.filter((q) => q.confidence === "GUESSED").length,
    [questions]
  )
  const reviewedCount = markedForReview.size
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const handleRequestSubmit = () => {
    if (unansweredCount === 0) {
      void performSubmit("SUBMITTED")
      return
    }
    setConfirmOpen(true)
  }

  const jumpToFirstUnanswered = () => {
    setConfirmOpen(false)
    const firstIdx = questions.findIndex((q) => q.selectedOptionKey === null)
    if (firstIdx >= 0) {
      setTimeout(() => jumpToQuestion(firstIdx), 50)
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3.5"
        role="status"
        aria-label="Loading exam"
        aria-busy="true"
      >
        <Skeleton className="h-14 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-8 xl:col-span-9">
            <Skeleton className="h-52 rounded-lg bg-surface-elevated shadow-2xs" />
            <Skeleton className="h-52 rounded-lg bg-surface-elevated shadow-2xs" />
          </div>
          <Skeleton className="h-72 rounded-lg bg-surface-elevated shadow-2xs lg:col-span-4 xl:col-span-3" />
        </div>
      </div>
    )
  }

  /* Pre-Exam YouTube Video Lesson Classroom Gateway */
  if (!examLaunched && videoGate?.videoLesson && !attemptId) {
    const lesson = videoGate.videoLesson
    const watchPct = videoGate.progress?.watchPercent ?? 0
    const requiredPct = videoGate.minVideoWatchPercent
    const isGated = videoGate.requireVideoBeforeExam
    const canStart = videoGate.canStartExam
    const remainingPct = Math.max(0, requiredPct - watchPct)

    return (
      <div className="flex min-w-0 flex-col gap-3.5">
        <PageHeader
          title={videoGate.examTitle}
          subtitle="ভিডিও ক্লাসটি মনোযোগ দিয়ে দেখুন ও শুনুন, তারপর MCQ পরীক্ষায় অংশগ্রহণ করুন।"
          icon={<PlayCircle aria-hidden="true" />}
          badge={
            examCategory ? (
              <Badge className="gap-1.5 rounded-sm border border-category-badge-bg/25 bg-category-badge-subtle px-2 py-0.5 text-xs font-extrabold text-category-badge-subtle-fg">
                <CategoryBrandIcon
                  iconKey={examCategory.brandIcon}
                  className="size-3.5"
                />
                {examCategory.name}
              </Badge>
            ) : undefined
          }
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
            >
              <Link href="/exams">
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Back to Exams
              </Link>
            </Button>
          }
        />

        {/* 2-Step Watch → Exam Flow Indicator */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 shadow-2xs",
              watchPct >= requiredPct
                ? "border-success/35 bg-success-subtle/60"
                : "border-primary/35 bg-accent/55"
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums",
                watchPct >= requiredPct
                  ? "bg-success text-primary-foreground"
                  : "bg-primary text-primary-foreground"
              )}
            >
              {watchPct >= requiredPct ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                "01"
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-foreground">
                Step 1: Watch YouTube Lesson
              </p>
              <p className="truncate text-xs font-bold text-muted-foreground tabular-nums">
                {watchPct >= requiredPct
                  ? `Completed (${watchPct}%)`
                  : isGated
                    ? `${watchPct}% watched · Need ${requiredPct}% to unlock`
                    : `${watchPct}% watched · Recommended before exam`}
              </p>
            </div>
          </div>

          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 shadow-2xs",
              canStart
                ? "border-success/35 bg-surface-elevated"
                : "border-border bg-muted/40"
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums",
                canStart
                  ? "bg-success-subtle text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {canStart ? (
                <Unlock className="size-4" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-foreground">
                Step 2: Take MCQ Exam
              </p>
              <p className="truncate text-xs font-bold text-muted-foreground">
                {canStart
                  ? "Unlocked — Ready whenever you are!"
                  : `Locked until you watch ${requiredPct}% of the lesson`}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="font-bold">{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
          {/* Left: Interactive YouTube Video Classroom */}
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <PlayCircle className="size-4.5" aria-hidden="true" />
                  </span>
                  <CardTitle className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    <h2>{lesson.title}</h2>
                  </CardTitle>
                </div>
                <Badge
                  variant={isGated ? "warning" : "accent"}
                  className="shrink-0 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                >
                  {isGated ? `Watch ${requiredPct}% Required` : "Video Lesson"}
                </Badge>
              </CardHeader>
              <CardContent className="px-3.5 sm:px-4">
                <YouTubeLessonPlayer
                  video={lesson}
                  initialProgress={videoGate.progress}
                  requiredWatchPercent={requiredPct}
                  requireWatch={isGated}
                  onProgressChange={handleVideoProgressUpdate}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: Exam Brief & Unlock Action Card */}
          <Card className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-4">
            <CardHeader className="px-3.5 sm:px-4">
              <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <h2>Exam Readiness</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Questions
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold text-foreground">
                    <FileText
                      className="size-4 text-accent-text"
                      aria-hidden="true"
                    />
                    {videoGate.questionCount}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Duration
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold text-foreground">
                    <Clock
                      className="size-4 text-accent-text"
                      aria-hidden="true"
                    />
                    {videoGate.durationMin}m
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Marking
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-foreground">
                    +{formatCentiMarks(videoGate.marksPerCorrectCenti)} / −
                    {formatCentiMarks(videoGate.negativeMarkCenti)}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Watch Gate
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-sm font-extrabold text-foreground">
                    <Target
                      className="size-3.5 text-accent-text"
                      aria-hidden="true"
                    />
                    {isGated ? `${requiredPct}% required` : "Optional"}
                  </p>
                </div>
              </div>

              <div
                className={cn(
                  "rounded-md border px-3 py-2.5 text-xs leading-relaxed font-bold",
                  canStart
                    ? "border-success/30 bg-success-subtle/70 text-success"
                    : "border-warning/30 bg-warning-subtle/70 text-warning"
                )}
              >
                {canStart ? (
                  <p className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {watchPct >= requiredPct
                        ? "অভিনন্দন! ভিডিও ক্লাস দেখা সম্পন্ন হয়েছে — এখনই MCQ পরীক্ষা শুরু করতে পারবেন।"
                        : "আপনি আগে ভিডিও ক্লাসটি দেখে নিতে পারেন অথবা সরাসরি MCQ পরীক্ষা শুরু করতে পারেন।"}
                    </span>
                  </p>
                ) : (
                  <p className="flex items-start gap-2">
                    <Lock
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      MCQ পরীক্ষা আনলক করতে ভিডিও ক্লাসটির আরও{" "}
                      <strong className="tabular-nums">{remainingPct}%</strong>{" "}
                      দেখুন ও শুনুন।
                    </span>
                  </p>
                )}
              </div>

              <Button
                type="button"
                size="default"
                disabled={!canStart || startingFromGate}
                onClick={() => void handleStartExamClick()}
                className="h-10 w-full rounded-md text-sm font-extrabold"
              >
                {startingFromGate ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Starting Exam…
                  </>
                ) : canStart ? (
                  <>
                    Start MCQ Exam
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <Lock data-icon="inline-start" aria-hidden="true" />
                    Watch {remainingPct}% More to Unlock
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (error && !attemptId) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="destructive" role="alert">
          <AlertDescription className="font-bold">{error}</AlertDescription>
        </Alert>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="w-fit rounded-md font-bold"
        >
          <Link href="/exams">
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            Back to Exams
          </Link>
        </Button>
      </div>
    )
  }

  /* Graded Result Summary View */
  if (result) {
    const { attempt, explanations = {} } = result
    const gradedList: ReviewQuestionItem[] =
      Array.isArray(attempt.review) && attempt.review.length > 0
        ? attempt.review
        : Array.isArray(attempt.gradedQuestions)
          ? attempt.gradedQuestions
          : []
    const totalAnswered = attempt.totalCorrect + attempt.totalWrong
    const accuracyPct =
      totalAnswered > 0
        ? Math.round((attempt.totalCorrect / totalAnswered) * 100)
        : 0

    const filteredGraded = gradedList.filter((gq) => {
      if (resultFilter === "CORRECT") return gq.isCorrect === true
      if (resultFilter === "WRONG") return gq.isCorrect === false
      if (resultFilter === "SKIPPED") return gq.isCorrect === null
      return true
    })

    return (
      <div className="flex min-w-0 flex-col gap-3.5">
        <PageHeader title={attempt.examTitle}>
          <Badge
            variant="outline"
            className="w-fit rounded-sm font-extrabold tabular-nums"
          >
            Tab switches: {attempt.tabSwitchCount}
          </Badge>
        </PageHeader>

        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          <StatCard
            label="Final Score"
            value={formatCentiMarks(attempt.finalScoreCenti)}
            unit="pts"
            tone="primary"
            hint={`${attempt.totalCorrect} right · ${attempt.totalWrong} wrong · ${attempt.totalSkipped} skip`}
          />
          <StatCard
            label="Without Guesses"
            value={formatCentiMarks(attempt.whatIfNoGuessScoreCenti)}
            unit="pts"
          />
          <StatCard
            label="Changed Answer Loss"
            value={`-${formatCentiMarks(attempt.secondThoughtLossCenti)}`}
            unit="pts"
            tone={attempt.secondThoughtLossCenti > 0 ? "warning" : "default"}
          />
          <StatCard
            label="Accuracy"
            value={`${accuracyPct}%`}
            tone={accuracyPct >= 70 ? "success" : "warning"}
            hint={`Time: ${attempt.durationSec}s`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ToggleGroup
            type="single"
            value={resultFilter}
            onValueChange={(value) => {
              if (value) setResultFilter(value as ResultFilter)
            }}
            className="flex-wrap gap-1 rounded-md border border-border bg-muted/50 p-1"
            aria-label="Filter graded questions"
          >
            {(
              [
                { key: "ALL", label: `All (${gradedList.length})` },
                { key: "CORRECT", label: `Correct (${attempt.totalCorrect})` },
                { key: "WRONG", label: `Wrong (${attempt.totalWrong})` },
                { key: "SKIPPED", label: `Skipped (${attempt.totalSkipped})` },
              ] as const
            ).map((tab) => (
              <ToggleGroupItem
                key={tab.key}
                value={tab.key}
                className="h-8 rounded-sm px-3 text-xs font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:text-sm"
              >
                {tab.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="flex flex-wrap items-center gap-2">
            {videoGate?.videoLesson && (
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                onClick={() => setRewatchDialogOpen(true)}
                className="h-9 rounded-md font-extrabold"
              >
                <PlayCircle data-icon="inline-start" aria-hidden="true" />
                Re-watch Lesson
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
            >
              <Link href="/question-bank">
                <Database data-icon="inline-start" aria-hidden="true" />
                Question Bank
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
            >
              <Link href="/exams">
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Back to Exams
              </Link>
            </Button>
          </div>
        </div>

        {videoGate?.videoLesson && (
          <Dialog open={rewatchDialogOpen} onOpenChange={setRewatchDialogOpen}>
            <DialogContent className="max-w-3xl rounded-lg p-5">
              <DialogHeader>
                <DialogTitle>{videoGate.videoLesson.title}</DialogTitle>
                <DialogDescription>
                  Re-watch the YouTube lesson to strengthen concepts from missed
                  questions.
                </DialogDescription>
              </DialogHeader>
              <YouTubeLessonPlayer
                video={videoGate.videoLesson}
                initialProgress={videoGate.progress}
                requiredWatchPercent={videoGate.minVideoWatchPercent}
                requireWatch={false}
                onProgressChange={handleVideoProgressUpdate}
              />
            </DialogContent>
          </Dialog>
        )}

        <div className="flex flex-col gap-3">
          {filteredGraded.map((gq) => {
            const exp = explanations[gq.questionId]
            const statement = gq.statement || exp?.statement || ""
            const explanation = gq.explanation || exp?.explanation || ""
            const options = gq.options ?? exp?.options ?? []
            return (
              <Card
                key={gq.questionId}
                className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs"
              >
                <CardHeader className="px-3.5 pb-1.5 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                        Q{gq.position}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="rounded-sm text-xs font-bold"
                      >
                        {gq.confidence}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tabular-nums">
                        {gq.isCorrect === true && (
                          <CheckCircle2
                            className="size-4 text-success"
                            aria-hidden="true"
                          />
                        )}
                        {gq.isCorrect === false && (
                          <XCircle
                            className="size-4 text-destructive-text"
                            aria-hidden="true"
                          />
                        )}
                        {gq.isCorrect === null && (
                          <HelpCircle
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        {formatCentiMarks(gq.awardedMarksCenti)} pts
                      </span>
                      <AddToDeckButton questionId={gq.questionId} />
                      <FavoriteQuestionButton
                        saved={isBookmarked(gq.questionId)}
                        onToggle={() => toggleBookmark(gq.questionId)}
                      />
                    </div>
                  </div>
                  <CardTitle className="pt-1.5 text-base leading-relaxed font-extrabold tracking-normal text-pretty wrap-anywhere sm:text-lg">
                    {statement}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2.5 px-3.5 text-sm sm:px-4">
                  {options.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {options.map((opt) => {
                        const isSelected =
                          gq.selectedOptionKey === opt.optionKey
                        const isRight =
                          opt.isCorrect || opt.optionKey === gq.correctOptionKey
                        return (
                          <div
                            key={opt.optionKey}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm",
                              isRight
                                ? "border-success/50 bg-success-subtle font-bold text-success"
                                : isSelected && !isRight
                                  ? "border-destructive/50 bg-destructive-subtle font-bold text-destructive-text"
                                  : "border-border bg-muted/35 text-foreground"
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-xs font-extrabold">
                                {opt.optionKey}.
                              </span>
                              <span className="leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                            </span>
                            {isRight && (
                              <span className="shrink-0 text-xs font-extrabold">
                                Correct
                              </span>
                            )}
                            {isSelected && !isRight && (
                              <span className="shrink-0 text-xs font-extrabold">
                                Your pick
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  <p className="text-xs font-bold text-muted-foreground sm:text-sm">
                    Your choice:{" "}
                    <span className="font-extrabold text-foreground">
                      {gq.selectedOptionKey ?? "Skipped"}
                    </span>{" "}
                    · Correct:{" "}
                    <span className="font-extrabold text-foreground">
                      {gq.correctOptionKey}
                    </span>
                  </p>
                  {explanation && (
                    <div className="rounded-md border border-primary/20 bg-accent/45 p-3.5 leading-relaxed text-pretty wrap-anywhere text-foreground">
                      <SafeRichText as="div" content={explanation} />
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    )
  }

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0")
  const secs = String(remainingSec % 60).padStart(2, "0")
  const progressPct = Math.round(
    (answeredCount / Math.max(1, questions.length)) * 100
  )
  const isLowTime = remainingSec <= 60
  const activeQuestion = questions[activeIdx] ?? null
  const activeIsReviewed = activeQuestion
    ? markedForReview.has(activeQuestion.questionId)
    : false
  const markingRuleLabel = `+${formatCentiMarks(marksPerCorrectCenti)} / -${formatCentiMarks(negativeMarkCenti)}`

  return (
    <div
      data-fullscreen={isFullscreen ? "true" : "false"}
      className={cn(
        "flex min-w-0 flex-col gap-3.5 pb-24",
        isFullscreen &&
          "fixed inset-0 z-50 overflow-y-auto bg-background px-3.5 pt-4 pb-28 sm:px-5"
      )}
    >
      {/* Top Exam Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 shadow-2xs sm:px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-2.5">
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-extrabold text-foreground">
            <FileText
              className="size-4 text-accent-text"
              strokeWidth={2.2}
              aria-hidden="true"
            />
            Exam Room
          </span>

          {examCategory && (
            <Badge className="shrink-0 gap-1.5 rounded-sm border border-category-badge-bg/25 bg-category-badge-subtle text-xs font-extrabold text-category-badge-subtle-fg">
              <CategoryBrandIcon
                iconKey={examCategory.brandIcon}
                className="size-3.5"
              />
              {examCategory.name}
            </Badge>
          )}

          <Separator
            orientation="vertical"
            className="hidden h-5 sm:block"
          />

          <h1 className="min-w-0 flex-1 truncate font-display text-base leading-snug font-extrabold text-foreground sm:text-lg">
            {examTitle}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Badge
            variant="outline"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-sm font-extrabold tabular-nums lg:hidden",
              isLowTime
                ? "border-destructive/40 bg-destructive-subtle text-destructive-text"
                : "text-foreground"
            )}
          >
            <Timer className="size-3.5" aria-hidden="true" />
            {mins}:{secs}
          </Badge>

          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            className="rounded-md"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" />
            ) : (
              <Maximize2 aria-hidden="true" />
            )}
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="font-bold">{error}</AlertDescription>
        </Alert>
      )}

      {/* 2-Column Exam Workspace: Full Vertical Question Feed + Sticky Navigator Sidebar */}
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        {/* Left: All Questions Vertical List */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8 xl:col-span-9">
          {questions.map((q, idx) => {
            const isAnswered = q.selectedOptionKey !== null
            const isActive = idx === activeIdx
            const isReviewed = markedForReview.has(q.questionId)

            return (
              <article
                key={q.questionId}
                id={`exam-question-${idx}`}
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  "scroll-mt-24 rounded-lg border bg-surface-elevated p-3.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out sm:p-4",
                  isActive ? "border-primary/50" : "border-border"
                )}
              >
                {/* Question Card Top Meta Row */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={isAnswered ? "default" : "accent"}
                      className={cn(
                        "rounded-sm font-extrabold tabular-nums",
                        !isAnswered && "text-accent-text"
                      )}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </Badge>
                    {q.examSourceNames[0] && (
                      <Badge
                        variant="outline"
                        className="rounded-sm font-bold text-foreground"
                      >
                        {q.examSourceNames[0]}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className="rounded-sm font-bold text-muted-foreground tabular-nums"
                    >
                      {markingRuleLabel}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isAnswered && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="rounded-md font-bold text-muted-foreground hover:text-foreground"
                        onClick={(e) => {
                          e.stopPropagation()
                          clearSelectionForQuestion(idx)
                        }}
                      >
                        <RotateCcw data-icon="inline-start" aria-hidden="true" />
                        Clear
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant={isReviewed ? "warning" : "outline"}
                      size="xs"
                      aria-pressed={isReviewed}
                      className="rounded-md font-bold"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActiveIdx(idx)
                        toggleReviewMark(q.questionId)
                      }}
                    >
                      <Bookmark
                        data-icon="inline-start"
                        className={cn(isReviewed && "fill-current")}
                        aria-hidden="true"
                      />
                      রিভিউ
                    </Button>
                    <AddToDeckButton questionId={q.questionId} />
                    <FavoriteQuestionButton
                      saved={isBookmarked(q.questionId)}
                      onToggle={() => toggleBookmark(q.questionId)}
                    />
                  </div>
                </div>

                {/* Question Statement */}
                <h2 className="mb-3 text-base leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground sm:text-lg">
                  {q.statement}
                </h2>

                {/* 2-Column Options Grid */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                  {q.optionOrder.map((opt) => {
                    const selected = q.selectedOptionKey === opt.optionKey
                    return (
                      <button
                        key={opt.optionKey}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          selectOptionForQuestion(idx, opt.optionKey)
                        }}
                        aria-pressed={selected}
                        className={cn(
                          "flex min-h-12 w-full items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-sm transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-base",
                          selected
                            ? "border-primary bg-accent/55 font-bold text-foreground"
                            : "border-border bg-surface-elevated font-semibold text-foreground hover:border-primary/45 hover:bg-muted/45"
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-sm text-xs font-extrabold transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-foreground"
                          )}
                        >
                          {opt.optionKey}
                        </span>
                        <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                          {opt.label}
                        </span>
                        {selected && (
                          <CheckCircle2
                            className="size-4.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </div>

        {/* Right: Sticky Timer, Progress, Question Navigator & Live Legend */}
        <aside
          aria-label="Exam status and question navigator"
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs sm:p-4 lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3"
        >
          {/* Countdown Timer Panel */}
          <div
            aria-label="Remaining time"
            className={cn(
              "flex items-center gap-3 rounded-md border px-3.5 py-2.5",
              isLowTime
                ? "border-destructive/35 bg-destructive-subtle text-destructive-text"
                : "border-primary/20 bg-accent/60 text-foreground"
            )}
          >
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md",
                isLowTime
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-background text-accent-text"
              )}
            >
              <Timer className="size-4.5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-muted-foreground">
                সময় বাকি
              </p>
              <p
                className={cn(
                  "font-display text-2xl leading-tight font-extrabold tracking-tight tabular-nums",
                  isLowTime ? "text-destructive-text" : "text-foreground"
                )}
              >
                {mins}:{secs}
              </p>
            </div>
          </div>

          {/* Progress Summary */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-extrabold text-foreground">
                প্রশ্নের অগ্রগতি
              </span>
              <span className="text-xs font-bold text-muted-foreground tabular-nums">
                {answeredCount} / {questions.length} সম্পন্ন
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Progress
                value={progressPct}
                label="Exam completion progress"
                className="h-2 flex-1"
              />
              <span className="shrink-0 text-xs font-extrabold text-foreground tabular-nums">
                {progressPct}%
              </span>
            </div>
          </div>

          <Separator />

          {/* Question Navigator Grid */}
          <div className="flex flex-col gap-2.5">
            <h2 className="text-sm font-extrabold text-foreground">
              প্রশ্ন নেভিগেটর
            </h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-4">
              {questions.map((q, idx) => {
                const isAnswered = q.selectedOptionKey !== null
                const isCurrent = idx === activeIdx
                const isReviewed = markedForReview.has(q.questionId)

                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => jumpToQuestion(idx)}
                    aria-label={`Question ${idx + 1}${isAnswered ? ", answered" : ""}${isReviewed ? ", marked for review" : ""}`}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "rounded-md relative flex h-10 items-center justify-center border text-sm font-extrabold tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isCurrent
                        ? "border-primary bg-primary text-primary-foreground"
                        : isReviewed
                          ? "border-warning/45 bg-warning-subtle text-warning"
                          : isAnswered
                            ? "border-success/35 bg-success-subtle text-success"
                            : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/50"
                    )}
                  >
                    {idx + 1}
                    {isAnswered && !isCurrent && (
                      <Check
                        className="absolute top-1 right-1 size-2.5"
                        strokeWidth={3}
                        aria-hidden="true"
                      />
                    )}
                    {isReviewed && !isCurrent && (
                      <Bookmark
                        className="absolute top-1 right-1 size-2.5 fill-current"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <Separator />

          {/* Live Status Legend with Counts */}
          <ul className="flex flex-col gap-2 text-xs font-bold text-foreground">
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <span className="rounded-sm flex size-4 items-center justify-center bg-success text-success-subtle">
                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                </span>
                উত্তর দেওয়া হয়েছে
              </span>
              <span className="font-extrabold tabular-nums">
                {answeredCount}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="rounded-sm size-4 border-2 border-primary bg-accent"
                />
                বর্তমান প্রশ্ন
              </span>
              <span className="font-extrabold tabular-nums">1</span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <Bookmark
                  className="size-4 text-warning"
                  aria-hidden="true"
                />
                রিভিউ করা হয়েছে
              </span>
              <span className="font-extrabold tabular-nums">
                {reviewedCount}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="rounded-sm size-4 border border-border bg-surface-elevated"
                />
                উত্তর দেওয়া হয়নি
              </span>
              <span className="font-extrabold tabular-nums">
                {unansweredCount}
              </span>
            </li>
          </ul>
        </aside>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-elevated/95 px-3.5 py-2.5 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={activeIdx <= 0}
            onClick={() => jumpToQuestion(Math.max(0, activeIdx - 1))}
            className="h-9 rounded-md font-bold"
          >
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            <span className="hidden sm:inline">পূর্ববর্তী প্রশ্ন</span>
            <span className="sm:hidden">পূর্ববর্তী</span>
          </Button>

          <span className="text-xs font-extrabold text-foreground tabular-nums sm:text-sm">
            প্রশ্ন {Math.min(questions.length, activeIdx + 1)} /{" "}
            {questions.length}
          </span>

          <div className="flex items-center gap-2">
            {activeQuestion && (
              <Button
                type="button"
                variant={activeIsReviewed ? "warning" : "outline"}
                size="sm"
                aria-pressed={activeIsReviewed}
                onClick={() => toggleReviewMark(activeQuestion.questionId)}
                className="hidden h-9 rounded-md font-bold md:inline-flex"
              >
                <Bookmark
                  data-icon="inline-start"
                  className={cn(activeIsReviewed && "fill-current")}
                  aria-hidden="true"
                />
                রিভিউ করুন
              </Button>
            )}

            <Button
              type="button"
              variant="outline-primary"
              size="sm"
              disabled={activeIdx >= questions.length - 1}
              onClick={() =>
                jumpToQuestion(Math.min(questions.length - 1, activeIdx + 1))
              }
              className="h-9 rounded-md font-bold text-accent-text hover:text-accent-text"
            >
              <span className="hidden sm:inline">পরবর্তী প্রশ্ন</span>
              <span className="sm:hidden">পরবর্তী</span>
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>

            <Separator
              orientation="vertical"
              className="hidden h-6 sm:block"
            />

            <Button
              type="button"
              size="sm"
              onClick={handleRequestSubmit}
              disabled={submitting}
              className="h-9 rounded-md font-extrabold"
            >
              {submitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" aria-hidden="true" />
              )}
              {submitting ? "Submitting..." : "Submit"}
            </Button>
          </div>
        </div>
      </div>

      {/* Unanswered Questions Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="rounded-lg border border-border bg-surface-elevated p-4 sm:max-w-md sm:p-5">
          <DialogHeader>
            <DialogTitle className="font-display font-extrabold">
              Submit exam with unanswered questions?
            </DialogTitle>
            <DialogDescription>
              You have answered {answeredCount} of {questions.length} questions
              ({unansweredCount} still unanswered). Once submitted, your answers
              are locked and graded immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-2 py-1.5 text-center">
            <div className="rounded-md border border-success/25 bg-success-subtle p-2.5">
              <p className="text-lg font-extrabold text-success tabular-nums">
                {answeredCount}
              </p>
              <p className="text-xs font-bold text-success">Answered</p>
            </div>
            <div className="rounded-md border border-warning/25 bg-warning-subtle p-2.5">
              <p className="text-lg font-extrabold text-warning tabular-nums">
                {unansweredCount}
              </p>
              <p className="text-xs font-bold text-warning">Unanswered</p>
            </div>
            <div className="rounded-md border border-border bg-muted/40 p-2.5">
              <p className="text-lg font-extrabold text-foreground tabular-nums">
                {guessedCount}
              </p>
              <p className="text-xs font-bold text-muted-foreground">Guessed</p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
              onClick={jumpToFirstUnanswered}
            >
              Review Unanswered
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-md font-extrabold"
              disabled={submitting}
              onClick={() => void performSubmit("SUBMITTED")}
            >
              {submitting && <Spinner data-icon="inline-start" />}
              {submitting ? "Submitting..." : "Confirm & Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
