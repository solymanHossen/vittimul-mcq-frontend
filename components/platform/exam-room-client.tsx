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
  CheckCircle2,
  XCircle,
  ArrowLeft,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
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
      <div className="space-y-6" aria-label="Loading exam">
        <Skeleton className="h-24 w-full rounded-3xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 rounded-3xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-3xl" />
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
      <div className="space-y-8">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="default">Result</Badge>
              <Badge variant="outline">
                Tab Switches: {attempt.tabSwitchCount}
              </Badge>
            </div>
            <CardTitle className="pt-2 text-2xl font-semibold tracking-tight">
              {attempt.examTitle}
            </CardTitle>
            <CardDescription>
              Summary of your score and answers.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            className="flex flex-wrap gap-2"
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
                className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  resultFilter === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-accent"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link href="/exams">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back to Exams
            </Button>
          </Link>
        </div>

        <div className="space-y-4">
          {filteredGraded.map((gq) => {
            const exp = explanations[gq.questionId]
            return (
              <Card key={gq.questionId}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">Q{gq.position}</Badge>
                      <Badge variant="secondary">{gq.confidence}</Badge>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      {gq.isCorrect === true && (
                        <CheckCircle2 className="h-4 w-4 text-foreground" />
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
                  <CardTitle className="pt-2 text-lg leading-relaxed">
                    {exp?.statement}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    Your choice:{" "}
                    <span className="font-semibold text-foreground">
                      {gq.selectedOptionKey ?? "Skipped"}
                    </span>{" "}
                    · Correct:{" "}
                    <span className="font-semibold text-foreground">
                      {gq.correctOptionKey}
                    </span>
                  </p>
                  {exp?.explanation && (
                    <div className="rounded-2xl border border-border bg-secondary/40 p-4 leading-relaxed text-foreground">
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

  return (
    <div className="space-y-8">
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Live Exam</Badge>
              <Badge variant="outline">Tab Switches: {tabSwitches}</Badge>
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              {examTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-base font-semibold ${
                remainingSec <= 30
                  ? "border-destructive text-destructive"
                  : "border-border bg-secondary text-foreground"
              }`}
            >
              <Timer className="h-4 w-4" />
              {mins}:{secs}
            </span>
            <Button
              size="lg"
              onClick={() => void handleSubmit()}
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Submit Exam"}
            </Button>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex justify-between text-xs font-medium text-muted-foreground">
            <span>
              Answered {answeredCount} of {questions.length}
            </span>
            <span>
              {Math.round(
                (answeredCount / Math.max(1, questions.length)) * 100
              )}
              %
            </span>
          </div>
          <Progress
            value={answeredCount}
            max={Math.max(1, questions.length)}
            label="Exam progress"
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {currentQuestion && (
          <Card className="lg:col-span-2">
            <CardHeader className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
                >
                  Confidence: {currentQuestion.confidence}
                </Button>
              </div>
              <CardTitle className="text-xl leading-relaxed font-semibold">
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
                      className={`flex flex-1 items-center gap-3.5 rounded-2xl border p-4 text-left text-base transition-colors ${
                        selected
                          ? "border-primary bg-secondary font-semibold text-foreground"
                          : "border-border bg-background hover:bg-secondary/50"
                      } ${eliminated ? "line-through opacity-45" : ""}`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {opt.optionKey}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                      <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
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

              <div className="flex items-center justify-between pt-6">
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={currentIdx === questions.length - 1}
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                  }
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Questions</CardTitle>
            <CardDescription>Select a number to jump directly.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIdx
                const isAnswered = q.selectedOptionKey !== null
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    aria-label={`Jump to question ${idx + 1}`}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-10 rounded-xl text-sm font-semibold transition-colors ${
                      isCurrent
                        ? "bg-primary text-primary-foreground"
                        : isAnswered
                          ? "border border-primary/40 bg-secondary text-foreground"
                          : "bg-muted text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
