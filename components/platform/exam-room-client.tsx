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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ArrowLeft,
  ArrowRight,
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
  SlidersHorizontal,
  Target,
  Timer,
  Unlock,
  X,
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
type LiveQuestionFilter = "ALL" | "UNANSWERED" | "ANSWERED" | "SAVED"

const LIVE_FILTER_LABELS: Record<LiveQuestionFilter, string> = {
  ALL: "All",
  UNANSWERED: "Unanswered",
  ANSWERED: "Answered",
  SAVED: "Saved",
}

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
  const [questions, setQuestions] = useState<LiveAttemptQuestion[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [remainingSec, setRemainingSec] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [loading, setLoading] = useState(!shouldShowPreExamVideo)
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<SubmitAttemptResponse | null>(null)
  const [resultFilter, setResultFilter] = useState<ResultFilter>("ALL")
  const [liveFilter, setLiveFilter] = useState<LiveQuestionFilter>("ALL")
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false)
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
  const savedCount = useMemo(
    () => questions.filter((q) => isBookmarked(q.questionId)).length,
    [questions, isBookmarked]
  )
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const visibleQuestions = useMemo(
    () =>
      questions
        .map((question, originalIdx) => ({ question, originalIdx }))
        .filter(({ question }) => {
          if (liveFilter === "UNANSWERED")
            return question.selectedOptionKey === null
          if (liveFilter === "ANSWERED")
            return question.selectedOptionKey !== null
          if (liveFilter === "SAVED") return isBookmarked(question.questionId)
          return true
        }),
    [questions, liveFilter, isBookmarked]
  )

  const handleRequestSubmit = () => {
    if (unansweredCount === 0) {
      void performSubmit("SUBMITTED")
      return
    }
    setConfirmOpen(true)
  }

  const jumpToFirstUnanswered = () => {
    setConfirmOpen(false)
    setLiveFilter("UNANSWERED")
    const firstIdx = questions.findIndex((q) => q.selectedOptionKey === null)
    if (firstIdx >= 0) {
      setTimeout(() => jumpToQuestion(firstIdx), 50)
    }
  }

  if (loading) {
    return (
      <div
        className="mx-auto flex w-full max-w-3xl flex-col gap-3"
        role="status"
        aria-label="Loading exam"
        aria-busy="true"
      >
        <Skeleton className="h-14 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-36 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-36 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-36 w-full rounded-lg bg-surface-elevated shadow-2xs" />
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
      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-3.5">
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
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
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
      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-3.5">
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
                className="rounded-lg border border-border/55 bg-surface-elevated py-3 shadow-2xs"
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
                  <CardTitle className="pt-1.5 text-sm leading-relaxed font-bold tracking-normal text-pretty wrap-anywhere sm:text-base">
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
                                ? "border-success/40 bg-success-subtle/85 font-bold text-success"
                                : isSelected && !isRight
                                  ? "border-destructive/40 bg-destructive-subtle/85 font-bold text-destructive-text"
                                  : "border-border/40 bg-muted/35 text-foreground"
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
                    <div className="rounded-md border border-primary/15 bg-accent/35 p-3.5 leading-relaxed text-pretty wrap-anywhere text-foreground">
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
  const isLowTime = remainingSec <= 60

  return (
    <div
      data-fullscreen={isFullscreen ? "true" : "false"}
      className={cn(
        "min-w-0",
        isFullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-background px-4 py-4"
          : "pb-8"
      )}
    >
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-3">
        {/* Minimal Sticky Top Bar: Title + Timer + Submit Only */}
        <header
          className={cn(
            "sticky z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border/60 bg-surface-elevated/95 px-3.5 py-2 shadow-2xs backdrop-blur-md",
            isFullscreen ? "top-0" : "top-16"
          )}
        >
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <h1 className="min-w-0 truncate font-display text-sm leading-snug font-bold tracking-tight text-foreground sm:text-base">
              {examTitle}
            </h1>
            <span className="shrink-0 text-xs font-bold text-muted-foreground tabular-nums">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Simple Filter & Quick-Jump Popover */}
            <Popover
              open={filterPopoverOpen}
              onOpenChange={setFilterPopoverOpen}
            >
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant={liveFilter !== "ALL" ? "outline-primary" : "outline"}
                  aria-label="Filter exam questions"
                  className="h-9 gap-1.5 rounded-md border-border/60 bg-surface-elevated px-2.5 text-sm font-bold shadow-2xs"
                >
                  <SlidersHorizontal
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">
                    {liveFilter === "ALL"
                      ? "Filter"
                      : LIVE_FILTER_LABELS[liveFilter]}
                  </span>
                  {liveFilter !== "ALL" && (
                    <Badge className="rounded-sm bg-primary px-1.5 py-0 text-xs font-bold text-primary-foreground tabular-nums">
                      {visibleQuestions.length}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-76 gap-3 rounded-lg border border-border/70 bg-popover p-3.5 shadow-lg sm:w-80"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-foreground">
                    Filter Questions
                  </span>
                  {liveFilter !== "ALL" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-7 rounded-md px-2 text-xs font-bold text-accent-text"
                      onClick={() => setLiveFilter("ALL")}
                    >
                      Reset
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        value: "ALL",
                        label: "All",
                        count: questions.length,
                      },
                      {
                        value: "UNANSWERED",
                        label: "Unanswered",
                        count: unansweredCount,
                      },
                      {
                        value: "ANSWERED",
                        label: "Answered",
                        count: answeredCount,
                      },
                      {
                        value: "SAVED",
                        label: "Saved",
                        count: savedCount,
                      },
                    ] as const
                  ).map((item) => {
                    const active = liveFilter === item.value
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setLiveFilter(item.value)
                          setFilterPopoverOpen(false)
                        }}
                        className={cn(
                          "flex items-center justify-between rounded-md border px-2.5 py-2 text-xs font-bold transition-colors",
                          active
                            ? "border-primary/50 bg-accent/65 text-accent-text"
                            : "border-border/50 bg-muted/35 text-foreground hover:border-primary/35 hover:bg-muted/65"
                        )}
                      >
                        <span>{item.label}</span>
                        <span className="tabular-nums opacity-80">
                          {item.count}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {questions.length > 1 && (
                  <>
                    <Separator />
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold text-muted-foreground">
                        Jump to Question
                      </span>
                      <div className="grid max-h-40 grid-cols-6 gap-1.5 overflow-y-auto pr-0.5">
                        {questions.map((q, idx) => {
                          const isAns = q.selectedOptionKey !== null
                          const isSaved = isBookmarked(q.questionId)
                          return (
                            <button
                              key={q.questionId}
                              type="button"
                              onClick={() => {
                                setLiveFilter("ALL")
                                setFilterPopoverOpen(false)
                                setTimeout(() => jumpToQuestion(idx), 40)
                              }}
                              aria-label={`Jump to question ${idx + 1}`}
                              className={cn(
                                "flex h-8 items-center justify-center rounded-sm border text-xs font-bold tabular-nums transition-colors",
                                isAns
                                  ? "border-success/35 bg-success-subtle text-success"
                                  : isSaved
                                    ? "border-warning/35 bg-warning-subtle text-warning"
                                    : "border-border/50 bg-muted/30 text-foreground hover:border-primary/40 hover:bg-muted/60"
                              )}
                            >
                              {idx + 1}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </>
                )}
              </PopoverContent>
            </Popover>

            <div
              aria-label="Remaining time"
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-bold tabular-nums",
                isLowTime
                  ? "border-destructive/40 bg-destructive-subtle text-destructive-text"
                  : "border-primary/25 bg-accent/60 text-foreground"
              )}
            >
              <Timer
                className={cn(
                  "size-4 shrink-0",
                  isLowTime ? "text-destructive-text" : "text-accent-text"
                )}
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span>
                {mins}:{secs}
              </span>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleRequestSubmit}
              disabled={submitting}
              className="h-9 rounded-md px-3.5 text-sm font-bold"
            >
              {submitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" aria-hidden="true" />
              )}
              {submitting ? "Submitting..." : "Submit"}
            </Button>

            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-9 rounded-md"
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
            <AlertDescription className="text-sm font-semibold">
              {error}
            </AlertDescription>
          </Alert>
        )}

        {/* Active Filter Pill Indicator */}
        {liveFilter !== "ALL" && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-primary/20 bg-accent/40 px-3.5 py-2 text-xs font-bold text-foreground sm:text-sm">
            <span>
              Showing{" "}
              <strong className="tabular-nums">{visibleQuestions.length}</strong>{" "}
              {LIVE_FILTER_LABELS[liveFilter].toLowerCase()}{" "}
              {visibleQuestions.length === 1 ? "question" : "questions"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-7 rounded-md px-2 text-xs font-bold text-accent-text"
              onClick={() => setLiveFilter("ALL")}
            >
              <X data-icon="inline-start" aria-hidden="true" />
              Show all
            </Button>
          </div>
        )}

        {/* Eye-Comfort, Clean, Compact Vertical Question Sheet */}
        {visibleQuestions.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-lg border border-border/55 bg-surface-elevated p-8 text-center shadow-2xs">
            <p className="text-sm font-bold text-foreground sm:text-base">
              No {LIVE_FILTER_LABELS[liveFilter].toLowerCase()} questions.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md text-sm font-bold"
              onClick={() => setLiveFilter("ALL")}
            >
              Show All Questions
            </Button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            {visibleQuestions.map(({ question: q, originalIdx: idx }) => (
              <article
                key={q.questionId}
                id={`exam-question-${idx}`}
                onClick={() => setActiveIdx(idx)}
                className="scroll-mt-32 rounded-lg border border-border/55 bg-surface-elevated p-4 shadow-2xs"
              >
                <div className="mb-3 flex items-start justify-between gap-2.5">
                  <h2 className="flex min-w-0 flex-1 items-baseline gap-2 text-sm leading-relaxed font-bold text-pretty wrap-anywhere text-foreground sm:text-base">
                    <span className="shrink-0 text-xs font-extrabold text-accent-text tabular-nums sm:text-sm">
                      {String(idx + 1).padStart(2, "0")}.
                    </span>
                    <span>{q.statement}</span>
                  </h2>
                  <FavoriteQuestionButton
                    saved={isBookmarked(q.questionId)}
                    onToggle={() => toggleBookmark(q.questionId)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                          "flex min-h-9.5 w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          selected
                            ? "border-primary/55 bg-accent/65 font-bold text-foreground"
                            : "border-border/35 bg-muted/35 font-medium text-foreground hover:border-primary/30 hover:bg-muted/65"
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-sm text-xs font-bold transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-surface-elevated text-muted-foreground shadow-2xs"
                          )}
                        >
                          {opt.optionKey}
                        </span>
                        <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                          {opt.label}
                        </span>
                        {selected && (
                          <CheckCircle2
                            className="size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Unanswered Questions Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="rounded-lg border border-border bg-surface-elevated p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              Submit exam with unanswered questions?
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
              You answered {answeredCount} of {questions.length} questions (
              {unansweredCount} remaining). Submitting locks your answers for
              immediate grading.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2.5 py-1.5 text-center">
            <div className="rounded-md border border-success/25 bg-success-subtle p-3">
              <p className="text-xl font-extrabold text-success tabular-nums">
                {answeredCount}
              </p>
              <p className="text-xs font-bold text-success">Answered</p>
            </div>
            <div className="rounded-md border border-warning/25 bg-warning-subtle p-3">
              <p className="text-xl font-extrabold text-warning tabular-nums">
                {unansweredCount}
              </p>
              <p className="text-xs font-bold text-warning">Unanswered</p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-md px-4 text-sm font-bold"
              onClick={jumpToFirstUnanswered}
            >
              Review Unanswered
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-md px-4 text-sm font-extrabold"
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
