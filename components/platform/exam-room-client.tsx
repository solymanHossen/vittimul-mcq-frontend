"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useTheme } from "next-themes"
import { useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { applyBrandColorToDocument } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks, recordOptionSelection } from "@/lib/engine/scoring"
import type {
  ExamAttempt,
  GradedAttemptQuestion,
  LiveAttemptQuestion,
  OptionKey,
} from "@/types/domain"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  examCategory,
}: {
  examId: string
  challengeId?: string
  examCategory?: {
    name: string
    code: string
    brandColor: string
    brandIcon: string
  }
}) {
  const queryClient = useQueryClient()
  const { resolvedTheme } = useTheme()
  const { activeCategory } = useWorkspaceCategory()
  const isDark = resolvedTheme === "dark"

  // Auto-brand the Exam Room to this specific exam's category brandColor
  useEffect(() => {
    if (!examCategory?.brandColor) return
    applyBrandColorToDocument(examCategory.brandColor, isDark)
    return () => {
      applyBrandColorToDocument(activeCategory?.brandColor ?? null, isDark)
    }
  }, [examCategory?.brandColor, activeCategory?.brandColor, isDark])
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
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="flex flex-col gap-4 xl:col-span-9">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
          <Skeleton className="h-72 rounded-2xl xl:col-span-3" />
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
        <PageHeader title={attempt.examTitle}>
          <Badge variant="outline">
            Tab switches: {attempt.tabSwitchCount}
          </Badge>
        </PageHeader>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
          <StatCard
            label="Final Score"
            value={formatCentiMarks(attempt.finalScoreCenti)}
            unit="pts"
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
          />
          <StatCard
            label="Accuracy"
            value={`${accuracyPct}%`}
            hint={`Time: ${attempt.durationSec}s`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <ToggleGroup
            type="single"
            value={resultFilter}
            onValueChange={(value) => {
              if (value) setResultFilter(value as ResultFilter)
            }}
            className="flex-wrap"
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
              <ToggleGroupItem key={tab.key} value={tab.key}>
                {tab.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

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
          ? "fixed inset-0 z-50 overflow-y-auto bg-background px-4 pt-6 pb-28 sm:px-6"
          : "pb-24"
      }
    >
      {/* Whisper-thin progress indicator (never looks like a second navbar) */}
      <div
        aria-hidden="true"
        className={
          isFullscreen
            ? "fixed inset-x-0 top-0 z-50 h-1 bg-secondary/70"
            : "sticky top-16 z-20 -mx-4 mb-5 h-1 bg-secondary/70 sm:-mx-6 lg:-mx-8"
        }
      >
        <div
          className="h-full bg-primary transition-[width] duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
        {/* Clean Editorial Exam Paper Header (scrolls naturally) */}
        <header className="flex items-start justify-between gap-4 px-1">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground sm:text-sm">
              {examCategory && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: `${examCategory.brandColor}16`,
                    color: examCategory.brandColor,
                  }}
                >
                  <CategoryBrandIcon
                    iconKey={examCategory.brandIcon}
                    className="size-3.5"
                  />
                  {examCategory.name}
                </span>
              )}
              <span className="tabular-nums">
                {questions.length} Questions · +
                {formatCentiMarks(marksPerCorrectCenti)} / -
                {formatCentiMarks(negativeMarkCenti)}
              </span>
            </div>
            <h1 className="text-xl leading-snug font-semibold tracking-tight wrap-anywhere text-foreground sm:text-2xl">
              {examTitle}
            </h1>
          </div>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Mode"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen Mode"}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
            className="size-10 shrink-0 rounded-full bg-card text-muted-foreground shadow-sm transition-all hover:bg-card hover:text-foreground hover:shadow-md"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4.5" />
            ) : (
              <Maximize2 className="size-4.5" />
            )}
          </Button>
        </header>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Pure Centered Vertical Question List */}
        <div className="flex flex-col gap-4">
          {questions.map((q, idx) => {
            const isAnswered = q.selectedOptionKey !== null
            return (
              <article
                key={q.questionId}
                id={`exam-question-${idx}`}
                onClick={() => setActiveIdx(idx)}
                className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm transition-shadow sm:p-7"
              >
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                        isAnswered
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary/12 text-primary"
                      }`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    {q.examSourceNames[0] && (
                      <span className="rounded-full bg-secondary/75 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        {q.examSourceNames[0]}
                      </span>
                    )}
                  </div>

                  {isAnswered && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      onClick={(e) => {
                        e.stopPropagation()
                        clearSelectionForQuestion(idx)
                      }}
                    >
                      <RotateCcw className="size-3" />
                      Clear
                    </button>
                  )}
                </div>

                <h2 className="study-copy mb-5 text-lg leading-relaxed font-medium text-foreground sm:text-[20px]">
                  {q.statement}
                </h2>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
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
                        className={`flex min-h-13 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[15px] transition-all duration-150 active:scale-[0.98] sm:text-base ${
                          selected
                            ? "bg-primary/12 font-semibold text-foreground ring-2 ring-primary"
                            : "bg-secondary/55 font-normal text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span
                          className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-card text-foreground shadow-xs"
                          }`}
                        >
                          {opt.optionKey}
                        </span>
                        <span className="study-copy flex-1 leading-snug">
                          {opt.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* Minimal Floating Bottom Focus Dock (Thumb-Friendly, Zero Top-Menu Clutter) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:bottom-6">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-card/95 p-1.5 pl-3.5 shadow-xl ring-1 ring-border/50 backdrop-blur-xl sm:gap-2.5 sm:pl-4">
          <span
            aria-label="Remaining time"
            className={`inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums sm:text-base ${
              remainingSec <= 60 ? "text-destructive" : "text-foreground"
            }`}
          >
            <Timer className="size-4 shrink-0 text-primary" />
            {mins}:{secs}
          </span>

          <span
            aria-hidden="true"
            className="h-4 w-px bg-border/80"
          />

          <span className="text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
            {answeredCount}/{questions.length}
          </span>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
            className="size-9 rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            className="h-9 rounded-full px-4 text-sm font-medium shadow-xs sm:px-5"
            onClick={handleRequestSubmit}
            disabled={submitting}
          >
            <Send className="size-3.5" />
            {submitting ? "Submitting..." : "Submit"}
          </Button>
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
