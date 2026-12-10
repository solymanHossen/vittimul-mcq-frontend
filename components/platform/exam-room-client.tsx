"use client"

import { useEffect, useState } from "react"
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
          Math.max(1, Math.round((data.attempt.expiresAtMs - Date.now()) / 1000))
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

  // Proctoring tab-switch detector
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

  // Countdown timer
  useEffect(() => {
    if (!attemptId || result || remainingSec <= 0) return
    const timer = setInterval(() => {
      setRemainingSec((s) => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [attemptId, result, remainingSec])

  const currentQuestion = questions[currentIdx]

  const selectOption = (key: OptionKey) => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === currentIdx ? recordOptionSelection(q, key) : q
      )
    )
  }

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

  const toggleConfidence = () => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === currentIdx
          ? { ...q, confidence: q.confidence === "SURE" ? "GUESSED" : "SURE" }
          : q
      )
    )
  }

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
      setError(err instanceof ApiError ? err.message : "Failed to submit exam.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <Card className="animate-pulse p-8 text-center text-sm text-muted-foreground">
        Preparing anti-cheat exam sheet...
      </Card>
    )
  }

  if (error && !attemptId) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  if (result) {
    const { attempt, explanations } = result
    return (
      <div className="space-y-6">
        <Card className="border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl font-black">
              <Sparkles className="h-5 w-5 text-primary" />
              {attempt.examTitle} — Graded Result
            </CardTitle>
            <CardDescription>
              Exact integer centi-mark scoring with behavioral diagnostics
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-border/60 bg-background/70 p-4">
              <p className="text-xs text-muted-foreground">Final Score</p>
              <p className="text-2xl font-black text-primary">
                {formatCentiMarks(attempt.finalScoreCenti)}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background/70 p-4">
              <p className="text-xs text-muted-foreground">What-If No Guess</p>
              <p className="text-2xl font-black text-emerald-500">
                {formatCentiMarks(attempt.whatIfNoGuessScoreCenti)}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background/70 p-4">
              <p className="text-xs text-muted-foreground">Second-Thought Loss</p>
              <p className="text-2xl font-black text-amber-500">
                -{formatCentiMarks(attempt.secondThoughtLossCenti)}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background/70 p-4">
              <p className="text-xs text-muted-foreground">Correct / Wrong / Skip</p>
              <p className="text-xl font-black">
                {attempt.totalCorrect} / {attempt.totalWrong} /{" "}
                {attempt.totalSkipped}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {attempt.gradedQuestions.map((gq) => {
            const exp = explanations[gq.questionId]
            return (
              <Card key={gq.questionId} className="border-border/60">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-muted-foreground">
                      Question #{gq.position} ({gq.confidence})
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold">
                      {gq.isCorrect === true && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {gq.isCorrect === false && (
                        <XCircle className="h-4 w-4 text-destructive" />
                      )}
                      {formatCentiMarks(gq.awardedMarksCenti)} pts
                    </span>
                  </div>
                  <CardTitle className="text-base font-bold">
                    {exp?.statement}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p>
                    Your answer:{" "}
                    <span className="font-bold text-foreground">
                      {gq.selectedOptionKey ?? "Skipped"}
                    </span>{" "}
                    · Correct:{" "}
                    <span className="font-bold text-emerald-500">
                      {gq.correctOptionKey}
                    </span>
                  </p>
                  {exp?.explanation && (
                    <p className="rounded-lg bg-muted/50 p-3 text-foreground">
                      {exp.explanation}
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>

        <Link href="/exams">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to Exam Catalog
          </Button>
        </Link>
      </div>
    )
  }

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0")
  const secs = String(remainingSec % 60).padStart(2, "0")

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card p-4">
        <div>
          <h1 className="text-lg font-extrabold">{examTitle}</h1>
          <p className="text-xs text-muted-foreground">
            Anti-Cheat Mode Active · Tab switches: {tabSwitches}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 font-mono text-sm font-bold text-primary">
            <Timer className="h-4 w-4" />
            {mins}:{secs}
          </span>
          <Button onClick={handleSubmit} disabled={submitting} className="font-bold">
            {submitting ? "Grading..." : "Submit Exam"}
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {currentQuestion && (
        <Card className="border-border/60">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-primary">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <Button
                type="button"
                size="sm"
                variant={
                  currentQuestion.confidence === "GUESSED"
                    ? "destructive"
                    : "outline"
                }
                onClick={toggleConfidence}
                className="gap-1.5 text-xs"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Confidence: {currentQuestion.confidence}
              </Button>
            </div>
            <CardTitle className="pt-2 text-lg leading-relaxed">
              {currentQuestion.statement}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {currentQuestion.optionOrder.map((opt) => {
              const selected =
                currentQuestion.selectedOptionKey === opt.optionKey
              const eliminated = currentQuestion.eliminatedOptionKeys.includes(
                opt.optionKey
              )
              return (
                <div key={opt.optionKey} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => selectOption(opt.optionKey)}
                    className={`flex flex-1 items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                      selected
                        ? "border-primary bg-primary/10 font-semibold text-foreground"
                        : "border-border/60 hover:border-primary/40"
                    } ${eliminated ? "line-through opacity-45" : ""}`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold">
                      {opt.optionKey}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Eliminate option"
                    onClick={() => toggleEliminate(opt.optionKey)}
                  >
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              )
            })}

            <div className="flex items-center justify-between pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                Previous
              </Button>
              <div className="flex flex-wrap gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-8 w-8 rounded-lg text-xs font-bold ${
                      idx === currentIdx
                        ? "bg-primary text-primary-foreground"
                        : q.selectedOptionKey
                          ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={currentIdx === questions.length - 1}
                onClick={() =>
                  setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                }
              >
                Next
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
