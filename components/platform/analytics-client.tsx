"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import api from "@/lib/api"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { DailyOutputPoint, Exam, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight, Brain, ShieldAlert, TrendingUp } from "lucide-react"

interface AttemptRow {
  id: string
  examId: string
  examTitle: string
  finalScoreCenti: number
  whatIfNoGuessScoreCenti: number
  secondThoughtLossCenti: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
}

export function AnalyticsClient() {
  const router = useRouter()
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  const [dailyOutput, setDailyOutput] = useState<DailyOutputPoint[]>([])
  const [dueCount, setDueCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [launching, setLaunching] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [attRes, curRes, revRes, sumRes] = await Promise.all([
          api.get<{ attempts: AttemptRow[] }>("/attempts"),
          api.get<{ topicMastery: TopicMastery[] }>("/curriculum"),
          api.get<{ dueCount: number }>("/reviews"),
          api.get<{ dailyOutput: DailyOutputPoint[] }>("/workspace/summary"),
        ])
        if (!active) return
        setAttempts(attRes.data.attempts ?? [])
        setMastery(curRes.data.topicMastery ?? [])
        setDueCount(revRes.data.dueCount ?? 0)
        setDailyOutput(sumRes.data.dailyOutput ?? [])
      } catch {
        if (active) setAttempts([])
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const stats = useMemo(() => {
    const totalCorrect = attempts.reduce((s, a) => s + a.totalCorrect, 0)
    const totalWrong = attempts.reduce((s, a) => s + a.totalWrong, 0)
    const answered = totalCorrect + totalWrong
    const accuracy =
      answered > 0 ? Math.round((totalCorrect / answered) * 100) : 0
    const avgScoreCenti =
      attempts.length > 0
        ? Math.round(
            attempts.reduce((s, a) => s + a.finalScoreCenti, 0) /
              attempts.length
          )
        : 0
    const totalGuessGainCenti = attempts.reduce(
      (s, a) => s + Math.max(0, a.whatIfNoGuessScoreCenti - a.finalScoreCenti),
      0
    )
    const totalSecondThoughtLossCenti = attempts.reduce(
      (s, a) => s + Math.max(0, a.secondThoughtLossCenti),
      0
    )
    const weakest = [...mastery].sort((a, b) => a.masteryScore - b.masteryScore)
    return {
      accuracy,
      avgScoreCenti,
      totalGuessGainCenti,
      totalSecondThoughtLossCenti,
      weakest,
    }
  }, [attempts, mastery])

  const launchFixIt = async () => {
    setLaunching(true)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "FIX_IT_CUSTOM",
        maxQuestions: 6,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } finally {
      setLaunching(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    )
  }

  const maxDaily = Math.max(1, ...dailyOutput.map((d) => d.questionsSolved))

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Your progress"
        title="See what’s getting stronger."
        description="Understand your accuracy, spot the patterns, and give your next study session a clear direction."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Overall Accuracy"
          value={attempts.length > 0 ? `${stats.accuracy}%` : "—"}
        />
        <StatCard
          label="Average Exam Score"
          value={
            attempts.length > 0
              ? `${formatCentiMarks(stats.avgScoreCenti)} pts`
              : "—"
          }
        />
        <StatCard
          label="Avoidable Guess Loss"
          value={`${formatCentiMarks(stats.totalGuessGainCenti)} pts`}
        />
        <StatCard label="FSRS Due Cards" value={dueCount} />
      </div>

      {/* 7-Day Study Volume + Cognitive Diagnostics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="rounded-3xl lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4" />
              7-Day Output &amp; Volume
            </CardTitle>
            <CardDescription>
              Combined questions solved across live exams, practice drills, and
              1v1 battles.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex h-44 items-end justify-between gap-3 px-2 pt-6">
              {dailyOutput.length === 0 && (
                <p className="m-auto max-w-sm text-center text-sm leading-relaxed text-muted-foreground">
                  Your daily activity will appear here after you complete a
                  practice session or exam.
                </p>
              )}
              {dailyOutput.map((point, idx) => {
                const heightPct = Math.max(
                  10,
                  Math.round((point.questionsSolved / maxDaily) * 100)
                )
                return (
                  <div
                    key={point.dateIso}
                    className="flex flex-1 flex-col items-center gap-2"
                  >
                    <span className="font-mono text-xs text-muted-foreground">
                      {point.questionsSolved}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-8 rounded-full ${
                          idx === dailyOutput.length - 1
                            ? "bg-primary"
                            : "bg-foreground/25"
                        }`}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {point.dayLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between rounded-3xl lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="h-4 w-4" />
              Confidence &amp; Negative-Mark Diagnostics
            </CardTitle>
            <CardDescription>
              Vittimul&apos;s signature exam-temperament breakdown.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="rounded-2xl border border-border bg-secondary/40 p-4">
              <p className="text-xs font-medium text-foreground">
                What-If No-Guess Delta
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Skipping low-confidence guesses would have saved{" "}
                <strong className="font-mono text-foreground">
                  {formatCentiMarks(stats.totalGuessGainCenti)} pts
                </strong>{" "}
                across your recent attempts.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/40 p-4">
              <p className="text-xs font-medium text-foreground">
                Second-Thought Switch Cost
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Changing answers away from your first instinct cost{" "}
                <strong className="font-mono text-foreground">
                  {formatCentiMarks(stats.totalSecondThoughtLossCenti)} pts
                </strong>
                .
              </p>
            </div>

            <Button
              type="button"
              className="w-full rounded-full"
              disabled={launching}
              onClick={() => void launchFixIt()}
            >
              {launching
                ? "Building Drill..."
                : "Launch Fix-It Weak-Area Drill"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Topic Mastery & Weakest Areas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base">
              Subject &amp; Topic Mastery
            </CardTitle>
            <CardDescription>
              Ordered from lowest mastery so you know exactly what to revise
              next.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {stats.weakest.length === 0 && (
              <EmptyState
                title="Your progress starts with a question."
                description="Complete a practice session to discover your strongest topics and what to review next."
              />
            )}
            {stats.weakest.map((m) => (
              <div key={m.topicId} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-medium text-foreground">
                      {m.topicName}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      ({m.subjectName})
                    </span>
                  </div>
                  <span className="font-mono font-medium text-foreground">
                    {m.masteryScore}%
                  </span>
                </div>
                <Progress value={m.masteryScore} label={m.topicName} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4" />
              Recent Graded Attempts
            </CardTitle>
            <CardDescription>
              Detailed accuracy and net score history.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {attempts.length === 0 ? (
              <div className="flex flex-col gap-3 py-6 text-center">
                <p className="text-sm text-muted-foreground">
                  No completed exam attempts yet.
                </p>
                <Link href="/exams">
                  <Button variant="outline" className="rounded-full">
                    Take Your First Exam
                  </Button>
                </Link>
              </div>
            ) : (
              attempts.slice(0, 6).map((att) => (
                <Link
                  key={att.id}
                  href={`/exams/${att.examId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-4 py-3 transition-colors hover:bg-secondary"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {att.examTitle}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {att.totalCorrect} correct · {att.totalWrong} wrong ·{" "}
                      {att.totalSkipped} skipped
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="shrink-0 rounded-full font-mono"
                  >
                    {formatCentiMarks(att.finalScoreCenti)} pts
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
