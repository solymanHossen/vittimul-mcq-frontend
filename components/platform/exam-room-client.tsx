"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import api, { ApiError } from "@/lib/api"
import {
  formatCentiMarks,
  recordOptionSelection,
} from "@/lib/engine/scoring"
import type {
  ExamAttempt,
  LiveAttemptQuestion,
  OptionKey,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Timer,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Sparkles,
  ArrowLeft,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Keyboard,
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

interface SubmitAttemptResponse {
  attempt: ExamAttempt
  explanations: Record<
    string,
    { statement: string; explanation: string; correctOptionKey: string }
  >
}

type ResultFilter = "ALL" | "CORRECT" | "WRONG" | "SKIPPED"

export function ExamRoomClient({
  examId,
  challengeId,
}: {
  examId: string
  challengeId?: string
}) {
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [examTitle, setExamTitle] = useState("")
  const [questions, setQuestions] = useState<LiveAttemptQuestion[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [remainingSec, setRemainingSec] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<SubmitAttemptResponse | null>(null)
  const [resultFilter, setResultFilter] = useState<ResultFilter>("ALL")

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

  useEffect(() => {
    if (!attemptId || result || remainingSec <= 0) return
    const timer = setInterval(() => {
      setRemainingSec((s) => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [attemptId, result, remainingSec])

  const selectOption = useCallback(
    (key: OptionKey) => {
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === currentIdx ? recordOptionSelection(q, key) : q
        )
      )
    },
    [currentIdx]
  )

  const toggleConfidence = useCallback(() => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === currentIdx
          ? { ...q, confidence: q.confidence === "SURE" ? "GUESSED" : "SURE" }
          : q
      )
    )
  }, [currentIdx])

  const toggleEliminate = (key: OptionKey) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== currentIdx) return q
        const exists = q.eliminatedOptionKeys.includes(key)
        return {
          ...q,
          eliminatedOptionKeys: exists
            ? q.eliminatedOptionKeys.filter((k) => k !== key)
            : [...q.eliminatedOptionKeys, key],
        }
      })
    )
  }

  // Smooth keyboard navigation during live exam
  useEffect(() => {
    if (!attemptId || result || questions.length === 0) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return
      }
      if (e.key === "ArrowRight") {
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
      } else if (e.key === "ArrowLeft") {
        setCurrentIdx((i) => Math.max(0, i - 1))
      } else if (e.key.toLowerCase() === "g") {
        toggleConfidence()
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        const option = questions[currentIdx]?.optionOrder[Number(e.key) - 1]
        if (option) selectOption(option.optionKey)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [attemptId, result, questions, currentIdx, selectOption, toggleConfidence])

  const answeredCount = useMemo(
    () => questions.filter((q) => q.selectedOptionKey !== null).length,
    [questions]
  )

  const handleSubmit = async () => {
    if (!attemptId) return
    setSubmitting(true)
    setError("")
    try {
      const { data } = await api.post<SubmitAttemptResponse>(
        `/attempts/${attemptId}/submit`,
        {
          status: "SUBMITTED",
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
      setResult(data)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to submit exam."
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Preparing exam room">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  if (error && !attemptId) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  if (result) {
    const { attempt, explanations } = result
    const totalAnswered = attempt.totalCorrect + attempt.totalWrong
    const accuracyPct =
      totalAnswered > 0
        ? Math.round((attempt.totalCorrect / totalAnswered) * 100)
        : 0

    const filteredGraded = attempt.gradedQuestions.filter((gq) => {
      if (resultFilter === "CORRECT") return gq.isCorrect === true
      if (resultFilter === "WRONG") return gq.isCorrect === false
      if (resultFilter === "SKIPPED") return gq.isCorrect === null
      return true
    })

    return (
      <div className="space-y-6">
        <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card shadow-sm">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="success" dot>
                Server-Graded · Centi-Mark Precision
              </Badge>
              <Badge variant="outline">
                Tab Switches: {attempt.tabSwitchCount}
              </Badge>
            </div>
            <CardTitle className="flex items-center gap-2 pt-2 text-2xl font-black tracking-tight">
              <Sparkles className="h-5 w-5 text-primary" />
              {attempt.examTitle}
            </CardTitle>
            <CardDescription className="text-xs">
              Behavioral diagnostics comparing your final score against pure
              certainty and first-instinct selections.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Final Score"
              value={`${formatCentiMarks(attempt.finalScoreCenti)} pts`}
              hint={`${attempt.totalCorrect} right · ${attempt.totalWrong} wrong · ${attempt.totalSkipped} skip`}
              tone="primary"
            />
            <StatCard
              label="What-If No Guess"
              value={`${formatCentiMarks(attempt.whatIfNoGuessScoreCenti)} pts`}
              hint="Score if GUESSED answers were skipped"
              tone="success"
            />
            <StatCard
              label="Second-Thought Loss"
              value={`-${formatCentiMarks(attempt.secondThoughtLossCenti)} pts`}
              hint="Lost by switching from right instinct"
              tone={attempt.secondThoughtLossCenti > 0 ? "warning" : "default"}
            />
            <StatCard
              label="Accuracy"
              value={`${accuracyPct}%`}
              hint={`Completed in ${attempt.durationSec}s`}
              tone={accuracyPct >= 75 ? "success" : "default"}
            />
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter graded questions"
          >
            {(
              [
                { key: "ALL", label: `All (${attempt.gradedQuestions.length})` },
                { key: "CORRECT", label: `Correct (${attempt.totalCorrect})` },
                { key: "WRONG", label: `Wrong (${attempt.totalWrong})` },
                { key: "SKIPPED", label: `Skipped (${attempt.totalSkipped})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setResultFilter(tab.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  resultFilter === tab.key
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link href="/exams">
            <Button variant="outline" size="sm" className="gap-1.5 font-bold">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Exam Catalog
            </Button>
          </Link>
        </div>

        <div className="space-y-3">
          {filteredGraded.map((gq) => {
            const exp = explanations[gq.questionId]
            return (
              <Card key={gq.questionId} className="border-border/70 shadow-xs">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">Q{gq.position}</Badge>
                      <Badge
                        variant={
                          gq.confidence === "GUESSED" ? "warning" : "secondary"
                        }
                      >
                        {gq.confidence}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                      {gq.isCorrect === true && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {gq.isCorrect === false && (
                        <XCircle className="h-4 w-4 text-destructive" />
                      )}
                      {gq.isCorrect === null && (
                        <HelpCircle className="h-4 w-4 text-muted-foreground" />
                      )}
                      {formatCentiMarks(gq.awardedMarksCenti)} pts
                    </span>
                  </div>
                  <CardTitle className="pt-1 text-base leading-relaxed font-bold">
                    {exp?.statement}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  <p className="text-muted-foreground">
                    Your choice:{" "}
                    <span className="font-bold text-foreground">
                      {gq.selectedOptionKey ?? "Skipped"}
                    </span>{" "}
                    · Correct answer:{" "}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {gq.correctOptionKey}
                    </span>
                    {gq.changedCount > 0 && (
                      <>
                        {" "}
                        · Changed {gq.changedCount}× (first:{" "}
                        {gq.firstSelectedOptionKey})
                      </>
                    )}
                  </p>
                  {exp?.explanation && (
                    <div className="rounded-xl border border-border/60 bg-secondary/40 p-3.5 leading-relaxed text-foreground">
                      {exp.explanation}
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

  const currentQuestion = questions[currentIdx]
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0")
  const secs = String(remainingSec % 60).padStart(2, "0")
  const timerTone =
    remainingSec <= 30
      ? "border-destructive/40 bg-destructive/10 text-destructive animate-pulse"
      : remainingSec <= 120
        ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
        : "border-primary/25 bg-primary/10 text-primary"

  return (
    <div className="space-y-6">
      {/* Sticky Exam Status Header */}
      <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="live" dot>
                Anti-Cheat Live Session
              </Badge>
              <Badge variant={tabSwitches > 0 ? "warning" : "outline"}>
                Tab Switches: {tabSwitches}
              </Badge>
            </div>
            <h1 className="text-lg font-extrabold tracking-tight">
              {examTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-mono text-sm font-bold ${timerTone}`}
            >
              <Timer className="h-4 w-4" />
              {mins}:{secs}
            </span>
            <Button
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="px-5 font-bold shadow-sm"
            >
              {submitting ? "Grading..." : "Submit Exam"}
            </Button>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
            <span>
              Answered {answeredCount} of {questions.length}
            </span>
            <span>
              {Math.round(
                (answeredCount / Math.max(1, questions.length)) * 100
              )}
              % complete
            </span>
          </div>
          <Progress
            value={answeredCount}
            max={Math.max(1, questions.length)}
            label="Exam completion progress"
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* 2-Column Exam Workspace: Question Stage + OMR Palette */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {currentQuestion && (
          <Card className="border-border/70 shadow-xs lg:col-span-2">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="default">
                    Question {currentIdx + 1} / {questions.length}
                  </Badge>
                  <Badge variant="outline">
                    Difficulty {currentQuestion.difficulty}/5
                  </Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    currentQuestion.confidence === "GUESSED"
                      ? "destructive"
                      : "outline"
                  }
                  onClick={toggleConfidence}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Confidence: {currentQuestion.confidence}
                </Button>
              </div>
              <CardTitle className="text-lg leading-relaxed font-bold">
                {currentQuestion.statement}
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">
              {currentQuestion.optionOrder.map((opt, optIdx) => {
                const selected =
                  currentQuestion.selectedOptionKey === opt.optionKey
                const eliminated =
                  currentQuestion.eliminatedOptionKeys.includes(opt.optionKey)
                return (
                  <div key={opt.optionKey} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectOption(opt.optionKey)}
                      aria-pressed={selected}
                      className={`flex flex-1 items-center gap-3 rounded-xl border p-4 text-left text-sm transition-all duration-150 ${
                        selected
                          ? "border-primary bg-primary/10 font-semibold text-foreground shadow-xs"
                          : "border-border/70 bg-background/60 hover:border-primary/40 hover:bg-card"
                      } ${eliminated ? "line-through opacity-45" : ""}`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {opt.optionKey}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                      <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                        [{optIdx + 1}]
                      </span>
                    </button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title={`Eliminate option ${opt.optionKey}`}
                      aria-label={`Eliminate option ${opt.optionKey}`}
                      onClick={() => toggleEliminate(opt.optionKey)}
                    >
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                )
              })}

              <div className="flex items-center justify-between pt-5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="gap-1.5 font-semibold"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={currentIdx === questions.length - 1}
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="gap-1.5 font-semibold"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* OMR Question Navigator Sidebar */}
        <Card className="h-fit border-border/70 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-extrabold">
              OMR Question Palette
            </CardTitle>
            <CardDescription className="text-xs">
              Jump directly to any question.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIdx
                const isAnswered = q.selectedOptionKey !== null
                const isGuessed = isAnswered && q.confidence === "GUESSED"
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    aria-label={`Jump to question ${idx + 1}`}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-lg text-xs font-bold transition-all ${
                      isCurrent
                        ? "bg-primary text-primary-foreground ring-2 ring-primary/30"
                        : isGuessed
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-400"
                          : isAnswered
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                            : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Current
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40" />{" "}
                Sure
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/40" />{" "}
                Guessed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-secondary" /> Unseen
              </span>
            </div>

            <div className="rounded-xl bg-secondary/50 p-3 text-[11px] text-muted-foreground">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Keyboard className="h-3.5 w-3.5" /> Shortcuts
              </p>
              <p className="mt-1">
                Keys <kbd className="font-mono font-bold">1–4</kbd> pick option,{" "}
                <kbd className="font-mono font-bold">←/→</kbd> navigate,{" "}
                <kbd className="font-mono font-bold">G</kbd> toggle guess.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
