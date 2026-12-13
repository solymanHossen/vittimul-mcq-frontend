"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import api, { ApiError } from "@/lib/api"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks, recordOptionSelection } from "@/lib/engine/scoring"
import type {
  ExamAttempt,
  GradedAttemptQuestion,
  LiveAttemptQuestion,
  OptionKey,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Timer,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  EyeOff,
  HelpCircle,
  Maximize2,
  Minimize2,
  ListChecks,
  RotateCcw,
  Flag,
  Send,
  Database,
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
type QuestionFilter = "ALL" | "UNANSWERED" | "ANSWERED" | "GUESSED"

export function ExamRoomClient({
  examId,
  challengeId,
}: {
  examId: string
  challengeId?: string
}) {
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [examTitle, setExamTitle] = useState("")
  const [marksPerCorrectCenti, setMarksPerCorrectCenti] = useState(100)
  const [negativeMarkCenti, setNegativeMarkCenti] = useState(25)
  const [questions, setQuestions] = useState<LiveAttemptQuestion[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [remainingSec, setRemainingSec] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [questionFilter, setQuestionFilter] = useState<QuestionFilter>("ALL")
  const [error, setError] = useState("")
  const [result, setResult] = useState<SubmitAttemptResponse | null>(null)
  const [resultFilter, setResultFilter] = useState<ResultFilter>("ALL")
  const autoSubmittedRef = useRef(false)

  useEffect(() => {
    let active = true
    async function start() {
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
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to start exam."
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void start()
    return () => {
      active = false
    }
  }, [examId, challengeId])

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
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to submit exam."
        )
      } finally {
        setSubmitting(false)
      }
    },
    [attemptId, submitting, tabSwitches, questions, exitNativeFullscreen]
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

  const toggleConfidenceForQuestion = useCallback((qIndex: number) => {
    setActiveIdx(qIndex)
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex
          ? { ...q, confidence: q.confidence === "SURE" ? "GUESSED" : "SURE" }
          : q
      )
    )
  }, [])

  const toggleEliminateForQuestion = useCallback(
    (qIndex: number, key: OptionKey) => {
      setActiveIdx(qIndex)
      setQuestions((prev) =>
        prev.map((q, idx) => {
          if (idx !== qIndex) return q
          const exists = q.eliminatedOptionKeys.includes(key)
          return {
            ...q,
            eliminatedOptionKeys: exists
              ? q.eliminatedOptionKeys.filter((k) => k !== key)
              : [...q.eliminatedOptionKeys, key],
          }
        })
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
  const guessedCount = useMemo(
    () => questions.filter((q) => q.confidence === "GUESSED").length,
    [questions]
  )
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const visibleQuestionEntries = useMemo(
    () =>
      questions
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => {
          if (questionFilter === "ANSWERED") return q.selectedOptionKey !== null
          if (questionFilter === "UNANSWERED")
            return q.selectedOptionKey === null
          if (questionFilter === "GUESSED") return q.confidence === "GUESSED"
          return true
        }),
    [questions, questionFilter]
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
    setQuestionFilter("ALL")
    const firstIdx = questions.findIndex((q) => q.selectedOptionKey === null)
    if (firstIdx >= 0) {
      setTimeout(() => jumpToQuestion(firstIdx), 50)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6" aria-label="Loading exam">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-9">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
          <Skeleton className="h-72 rounded-2xl lg:col-span-3" />
        </div>
      </div>
    )
  }

  if (error && !attemptId) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/exams">
            <ArrowLeft className="size-4" />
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
      <div className="flex flex-col gap-8">
        <PageHeader
          eyebrow="Your exam review"
          title={attempt.examTitle}
          description="Take a closer look at your score, understand each answer, and discover what to practice next."
        >
          <Badge variant="outline">
            Tab switches: {attempt.tabSwitchCount}
          </Badge>
        </PageHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Final Score"
            value={`${formatCentiMarks(attempt.finalScoreCenti)} pts`}
            hint={`${attempt.totalCorrect} right · ${attempt.totalWrong} wrong · ${attempt.totalSkipped} skip`}
          />
          <StatCard
            label="Without Guesses"
            value={`${formatCentiMarks(attempt.whatIfNoGuessScoreCenti)} pts`}
          />
          <StatCard
            label="Changed Answer Loss"
            value={`-${formatCentiMarks(attempt.secondThoughtLossCenti)} pts`}
          />
          <StatCard
            label="Accuracy"
            value={`${accuracyPct}%`}
            hint={`Time: ${attempt.durationSec}s`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter graded questions"
          >
            {(
              [
                {
                  key: "ALL",
                  label: `All (${gradedList.length})`,
                },
                {
                  key: "CORRECT",
                  label: `Correct (${attempt.totalCorrect})`,
                },
                { key: "WRONG", label: `Wrong (${attempt.totalWrong})` },
                {
                  key: "SKIPPED",
                  label: `Skipped (${attempt.totalSkipped})`,
                },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                type="button"
                variant={resultFilter === tab.key ? "default" : "secondary"}
                size="sm"
                className="rounded-full px-4"
                onClick={() => setResultFilter(tab.key)}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/question-bank">
                <Database className="size-4" />
                Question Bank
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/exams">
                <ArrowLeft className="size-4" />
                Back to Exams
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {filteredGraded.map((gq) => {
            const exp = explanations[gq.questionId]
            const statement = gq.statement || exp?.statement || ""
            const explanation = gq.explanation || exp?.explanation || ""
            const options = gq.options ?? exp?.options ?? []
            return (
              <Card key={gq.questionId} className="rounded-2xl">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="rounded-full">
                        Q{gq.position}
                      </Badge>
                      <Badge variant="secondary" className="rounded-full">
                        {gq.confidence}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                      {gq.isCorrect === true && (
                        <CheckCircle2 className="size-4 text-success" />
                      )}
                      {gq.isCorrect === false && (
                        <XCircle className="size-4 text-destructive" />
                      )}
                      {gq.isCorrect === null && (
                        <HelpCircle className="size-4 text-muted-foreground" />
                      )}
                      {formatCentiMarks(gq.awardedMarksCenti)} pts
                    </span>
                  </div>
                  <CardTitle className="pt-2 text-lg study-copy tracking-normal">
                    {statement}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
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
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                              isRight
                                ? "border-success/50 bg-success-subtle font-medium text-success"
                                : isSelected && !isRight
                                  ? "border-destructive bg-destructive/10 text-destructive"
                                  : "border-border bg-secondary/40 text-foreground"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-xs font-medium">
                                {opt.optionKey}.
                              </span>
                              <span className="study-copy">{opt.label}</span>
                            </span>
                            {isRight && (
                              <span className="text-xs font-medium">
                                Correct
                              </span>
                            )}
                            {isSelected && !isRight && (
                              <span className="text-xs font-medium">
                                Your pick
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  <p className="text-muted-foreground">
                    Your choice:{" "}
                    <span className="font-medium text-foreground">
                      {gq.selectedOptionKey ?? "Skipped"}
                    </span>{" "}
                    · Correct:{" "}
                    <span className="font-medium text-foreground">
                      {gq.correctOptionKey}
                    </span>
                  </p>
                  {explanation && (
                    <div className="rounded-xl border border-border bg-secondary/40 p-4 study-copy text-foreground">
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

  return (
    <div
      data-fullscreen={isFullscreen ? "true" : "false"}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background"
          : "space-y-6"
      }
    >
      {/* Sticky Exam Header Bar */}
      <div
        className={
          isFullscreen
            ? "sticky top-0 z-30 border-b border-border bg-card"
            : "sticky top-20 z-20 rounded-2xl border border-border bg-card shadow-xs"
        }
      >
        <div
          className={
            isFullscreen
              ? "mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6 lg:px-8"
              : "p-4 sm:p-5"
          }
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default" className="rounded-full text-xs">
                  Live Exam
                </Badge>
                <Badge variant="secondary" className="rounded-full text-xs">
                  <ListChecks className="mr-1 size-3" />
                  All {questions.length} Questions
                </Badge>
                <Badge variant="outline" className="rounded-full text-xs">
                  +{formatCentiMarks(marksPerCorrectCenti)} / -
                  {formatCentiMarks(negativeMarkCenti)}
                </Badge>
                <Badge variant="outline" className="rounded-full text-xs">
                  Tab Switches: {tabSwitches}
                </Badge>
              </div>
              <h1 className="truncate text-lg font-medium tracking-tight sm:text-xl">
                {examTitle}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                aria-label="Remaining time"
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-sm font-medium sm:text-base ${
                  remainingSec <= 60
                    ? "border-destructive bg-destructive/10 text-destructive"
                    : "border-border bg-secondary text-foreground"
                }`}
              >
                <Timer className="size-4" />
                {mins}:{secs}
              </span>

              <Button
                type="button"
                variant={isFullscreen ? "secondary" : "outline"}
                className="rounded-full"
                onClick={() => void toggleFullscreen()}
                aria-pressed={isFullscreen}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="size-4" />
                    Exit Fullscreen
                  </>
                ) : (
                  <>
                    <Maximize2 className="size-4" />
                    Fullscreen
                  </>
                )}
              </Button>

              <Button
                type="button"
                size="default"
                className="rounded-full px-5"
                onClick={handleRequestSubmit}
                disabled={submitting}
              >
                <Send className="size-4" />
                {submitting ? "Submitting..." : "Submit Exam"}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span>
                Answered {answeredCount} of {questions.length} ({progressPct}%)
                {guessedCount > 0 ? ` · ${guessedCount} guessed` : ""}
              </span>
              <span>{unansweredCount} remaining</span>
            </div>
            <Progress
              value={answeredCount}
              max={Math.max(1, questions.length)}
              label="Exam progress"
            />
          </div>
        </div>
      </div>

      {/* Main Content Area: Full Vertical Question List (NO Pagination!) + Sticky OMR Navigator */}
      <div
        className={
          isFullscreen
            ? "mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
            : ""
        }
      >
        {error && (
          <Alert variant="destructive" role="alert" className="mb-5">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left / Main: ALL Questions Displayed Together as a Full Vertical List */}
          <div className="flex flex-col gap-5 lg:col-span-8 xl:col-span-9">
            {/* Quick View Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "ALL", label: `All (${questions.length})` },
                    {
                      key: "UNANSWERED",
                      label: `Unanswered (${unansweredCount})`,
                    },
                    { key: "ANSWERED", label: `Answered (${answeredCount})` },
                    { key: "GUESSED", label: `Guessed (${guessedCount})` },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    size="sm"
                    variant={questionFilter === item.key ? "default" : "ghost"}
                    className="h-8 rounded-full px-3 text-xs"
                    onClick={() => setQuestionFilter(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>

              {!isFullscreen && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void toggleFullscreen()}
                  className="h-8 gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <Maximize2 className="size-3.5" />
                  Focus in Fullscreen
                </Button>
              )}
            </div>

            {/* All Questions Full Vertical List (Zero Pagination) */}
            {visibleQuestionEntries.length === 0 ? (
              <Card className="rounded-2xl">
                <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <p className="text-sm font-medium text-foreground">
                    No questions match this filter.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setQuestionFilter("ALL")}
                  >
                    Show All Questions
                  </Button>
                </CardContent>
              </Card>
            ) : (
              visibleQuestionEntries.map(({ q, idx }) => {
                const isAnswered = q.selectedOptionKey !== null
                const isFocused = idx === activeIdx
                return (
                  <Card
                    key={q.questionId}
                    id={`exam-question-${idx}`}
                    onClick={() => setActiveIdx(idx)}
                    className={`scroll-mt-40 rounded-2xl transition-all ${
                      isFocused
                        ? "border-primary/60 shadow-xs"
                        : "border-border"
                    }`}
                  >
                    <CardHeader className="flex flex-col gap-3 pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={isAnswered ? "default" : "secondary"}
                            className="rounded-full font-mono text-xs"
                          >
                            Q{idx + 1} / {questions.length}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="rounded-full text-xs"
                          >
                            Difficulty {q.difficulty}/5
                          </Badge>
                          {q.examSourceNames[0] && (
                            <Badge
                              variant="outline"
                              className="hidden rounded-full text-xs sm:inline-flex"
                            >
                              {q.examSourceNames[0]}
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isAnswered && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 rounded-full px-2.5 text-xs text-muted-foreground"
                              onClick={(e) => {
                                e.stopPropagation()
                                clearSelectionForQuestion(idx)
                              }}
                            >
                              <RotateCcw className="size-3.5" />
                              Clear
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 rounded-full text-xs"
                            variant={
                              q.confidence === "GUESSED" ? "warning" : "outline"
                            }
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleConfidenceForQuestion(idx)
                            }}
                          >
                            <Flag className="size-3" />
                            Confidence: {q.confidence}
                          </Button>
                        </div>
                      </div>

                      <CardTitle className="text-lg study-copy font-medium tracking-normal sm:text-xl">
                        {q.statement}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-2.5">
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {q.optionOrder.map((opt, optIdx) => {
                          const selected = q.selectedOptionKey === opt.optionKey
                          const eliminated = q.eliminatedOptionKeys.includes(
                            opt.optionKey
                          )
                          return (
                            <div
                              key={opt.optionKey}
                              className="flex items-center gap-1.5"
                            >
                              <Button
                                type="button"
                                variant={selected ? "secondary" : "outline"}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  selectOptionForQuestion(idx, opt.optionKey)
                                }}
                                aria-pressed={selected}
                                className={`h-auto flex-1 justify-start gap-3 rounded-xl px-3.5 py-3 text-left text-sm whitespace-normal sm:text-base ${
                                  selected
                                    ? "border-primary bg-accent font-medium text-accent-foreground hover:bg-accent"
                                    : "border-border bg-background font-normal hover:bg-secondary/50"
                                } ${eliminated ? "line-through opacity-45" : ""}`}
                              >
                                <span
                                  className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium ${
                                    selected
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-secondary text-secondary-foreground"
                                  }`}
                                >
                                  {opt.optionKey}
                                </span>
                                <span className="flex-1 study-copy">
                                  {opt.label}
                                </span>
                                <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
                                  [{optIdx + 1}]
                                </span>
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-9 shrink-0 rounded-full"
                                title={`Eliminate option ${opt.optionKey}`}
                                aria-label={`Eliminate option ${opt.optionKey}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggleEliminateForQuestion(idx, opt.optionKey)
                                }}
                              >
                                <EyeOff className="size-4 text-muted-foreground" />
                              </Button>
                            </div>
                          )
                        })}
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            )}

            {/* Bottom Submit Strip after completing the full list */}
            <Card className="rounded-2xl border-border bg-card">
              <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Finished reviewing all {questions.length} questions?
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {answeredCount} answered · {unansweredCount} unanswered ·{" "}
                    {guessedCount} marked as guessed
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  className="rounded-full px-6"
                  onClick={handleRequestSubmit}
                  disabled={submitting}
                >
                  <Send className="size-4" />
                  {submitting ? "Submitting..." : "Finish & Submit Exam"}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Sticky OMR / Quick Jump Navigator */}
          <div className="lg:col-span-4 xl:col-span-3">
            <Card
              className={`rounded-2xl lg:sticky ${
                isFullscreen ? "lg:top-36" : "lg:top-52"
              }`}
            >
              <CardHeader className="pb-3">
                <CardTitle className="text-base">OMR Navigator</CardTitle>
                <CardDescription className="text-sm">
                  Tap any number to scroll directly to that question.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ScrollArea className="max-h-80 pr-2">
                  <div className="grid grid-cols-5 gap-2">
                    {questions.map((q, idx) => {
                      const isCurrent = idx === activeIdx
                      const isAnswered = q.selectedOptionKey !== null
                      const isGuessed = q.confidence === "GUESSED"
                      return (
                        <Button
                          key={q.questionId}
                          type="button"
                          variant={
                            isAnswered
                              ? "default"
                              : isCurrent
                                ? "outline"
                                : "secondary"
                          }
                          aria-label={`Jump to question ${idx + 1}, ${isAnswered ? "answered" : "unanswered"}${isGuessed ? ", guessed" : ""}`}
                          aria-current={isCurrent ? "step" : undefined}
                          onClick={() => jumpToQuestion(idx)}
                          className={`relative h-10 rounded-xl px-0 text-sm font-medium ${
                            isCurrent && !isAnswered
                              ? "border-2 border-primary bg-secondary text-foreground"
                              : ""
                          }`}
                        >
                          {idx + 1}
                          {isGuessed && (
                            <span
                              className="absolute top-1 right-1 size-1.5 rounded-full bg-warning ring-2 ring-card"
                              aria-hidden="true"
                            />
                          )}
                        </Button>
                      )
                    })}
                  </div>
                </ScrollArea>

                <Separator />

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-primary" />
                    Answered ({answeredCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                    Skipped ({unansweredCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-warning" />
                    Guessed ({guessedCount})
                  </span>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full rounded-full"
                  onClick={() => void toggleFullscreen()}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="size-4" />
                      Exit Fullscreen
                    </>
                  ) : (
                    <>
                      <Maximize2 className="size-4" />
                      Switch to Fullscreen
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Unanswered Questions Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Submit exam with unanswered questions?</DialogTitle>
            <DialogDescription>
              You have answered {answeredCount} of {questions.length} questions
              ({unansweredCount} still unanswered). Once submitted, your answers
              are locked and graded immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-2 py-2 text-center">
            <div className="rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-lg font-medium text-foreground">
                {answeredCount}
              </p>
              <p className="text-xs text-muted-foreground">Answered</p>
            </div>
            <div className="rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-lg font-medium text-foreground">
                {unansweredCount}
              </p>
              <p className="text-xs text-muted-foreground">Unanswered</p>
            </div>
            <div className="rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-lg font-medium text-foreground">
                {guessedCount}
              </p>
              <p className="text-xs text-muted-foreground">Guessed</p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={jumpToFirstUnanswered}
            >
              Review Unanswered
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={submitting}
              onClick={() => void performSubmit("SUBMITTED")}
            >
              {submitting ? "Submitting..." : "Confirm & Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
