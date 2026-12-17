"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { DailyOutputPoint, Exam, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowRight } from "lucide-react"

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

const EMPTY_ATTEMPTS: AttemptRow[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_DAILY: DailyOutputPoint[] = []

export function AnalyticsClient() {
  const router = useRouter()
  const [launching, setLaunching] = useState(false)

  const attemptsQuery = useQuery({
    queryKey: queryKeys.attempts.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ attempts: AttemptRow[] }>("/attempts", {
        signal,
      })
      return res.data.attempts ?? []
    },
  })

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ topicMastery: TopicMastery[] }>(
        "/curriculum",
        { signal }
      )
      return res.data
    },
  })

  const reviewsQuery = useQuery({
    queryKey: queryKeys.reviews.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ dueCount: number }>("/reviews", { signal })
      return res.data
    },
  })

  const summaryQuery = useQuery({
    queryKey: queryKeys.workspaceSummary(false),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ dailyOutput: DailyOutputPoint[] }>(
        "/workspace/summary",
        { signal }
      )
      return res.data
    },
  })

  const attempts = attemptsQuery.data ?? EMPTY_ATTEMPTS
  const mastery = curriculumQuery.data?.topicMastery ?? EMPTY_MASTERY
  const dailyOutput = summaryQuery.data?.dailyOutput ?? EMPTY_DAILY
  const dueCount = reviewsQuery.data?.dueCount ?? 0
  const loading =
    (attemptsQuery.isPending && !attemptsQuery.data) ||
    (curriculumQuery.isPending && !curriculumQuery.data)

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
        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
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
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Analytics" />
      <section
        aria-label="Performance"
        className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4"
      >
        <StatCard
          label="Accuracy"
          value={attempts.length > 0 ? `${stats.accuracy}%` : "—"}
        />
        <StatCard
          label="Average Score"
          unit={attempts.length > 0 ? "pts" : undefined}
          value={
            attempts.length > 0 ? formatCentiMarks(stats.avgScoreCenti) : "—"
          }
        />
        <StatCard
          label="Guess Loss"
          value={formatCentiMarks(stats.totalGuessGainCenti)}
          unit="pts"
        />
        <StatCard label="Due Reviews" value={dueCount} />
      </section>

      <section
        aria-label="Activity and score diagnostics"
        className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]"
      >
        <Card className="min-w-0 border-border/50">
          <CardHeader>
            <CardTitle>Daily Output</CardTitle>
          </CardHeader>
          <CardContent>
            {dailyOutput.length === 0 ? (
              <EmptyState
                title="No activity yet"
                action={
                  <Button asChild variant="outline">
                    <Link href="/quick-practice">Start practice</Link>
                  </Button>
                }
              />
            ) : (
              <div
                className="relative flex h-64 items-end gap-2 border-b border-border/60 pt-6 sm:gap-4"
                role="img"
                aria-label={dailyOutput
                  .map(
                    (point) =>
                      `${point.dayLabel}: ${point.questionsSolved} questions`
                  )
                  .join(", ")}
              >
                {dailyOutput.map((point, idx) => (
                  <div
                    key={point.dateIso}
                    className="flex h-full min-w-0 flex-1 flex-col items-center gap-2"
                    aria-hidden="true"
                  >
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        style={{
                          height:
                            point.questionsSolved > 0
                              ? `${Math.max(3, (point.questionsSolved / maxDaily) * 100)}%`
                              : "0%",
                        }}
                        className={cn(
                          "relative w-full max-w-11 rounded-t-xl",
                          idx === dailyOutput.length - 1
                            ? "bg-primary"
                            : "bg-primary/20"
                        )}
                      >
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs text-muted-foreground tabular-nums">
                          {point.questionsSolved}
                        </span>
                      </div>
                    </div>
                    <span className="flex h-7 items-center text-xs text-muted-foreground sm:text-sm">
                      {point.dayLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0 border-border/50">
          <CardHeader>
            <CardTitle>Score Diagnostics</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-6">
            <dl className="flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <dt className="text-sm text-muted-foreground">
                  Loss from low-confidence guesses
                </dt>
                <dd className="text-3xl font-medium tracking-tight tabular-nums">
                  {formatCentiMarks(stats.totalGuessGainCenti)}{" "}
                  <span className="text-base text-muted-foreground">pts</span>
                </dd>
              </div>
              <div className="flex flex-col gap-2">
                <dt className="text-sm text-muted-foreground">
                  Loss from changed answers
                </dt>
                <dd className="text-3xl font-medium tracking-tight tabular-nums">
                  {formatCentiMarks(stats.totalSecondThoughtLossCenti)}{" "}
                  <span className="text-base text-muted-foreground">pts</span>
                </dd>
              </div>
            </dl>
            <Button
              className="mt-auto w-full"
              disabled={launching}
              onClick={() => void launchFixIt()}
            >
              {launching ? "Building..." : "Launch Fix-It Drill"}
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </section>
      <section
        className="grid gap-5 xl:grid-cols-2"
        aria-label="Topics and attempts"
      >
        <Card className="min-w-0 border-border/50">
          <CardHeader>
            <CardTitle>Topic Mastery</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {stats.weakest.length === 0 && (
              <EmptyState title="No topic results yet" />
            )}
            {stats.weakest.map((m) => (
              <div key={m.topicId} className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-base font-medium">{m.topicName}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {m.subjectName}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {m.masteryScore}%
                  </span>
                </div>
                <Progress value={m.masteryScore} label={m.topicName} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="min-w-0 border-border/50">
          <CardHeader>
            <CardTitle>Recent Attempts</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {attempts.length === 0 ? (
              <EmptyState
                title="No completed attempts"
                action={
                  <Button asChild variant="outline">
                    <Link href="/exams">Browse exams</Link>
                  </Button>
                }
              />
            ) : (
              attempts.slice(0, 6).map((att) => (
                <Link
                  key={att.id}
                  href={`/exams/${att.examId}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/50 p-4 transition-colors hover:bg-secondary/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium wrap-anywhere">
                      {att.examTitle}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {att.totalCorrect} correct · {att.totalWrong} wrong ·{" "}
                      {att.totalSkipped} skipped
                    </p>
                  </div>
                  <Badge variant="secondary">
                    {formatCentiMarks(att.finalScoreCenti)} pts
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
