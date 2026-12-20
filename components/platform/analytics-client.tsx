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
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart2,
  ChevronRight,
  History,
  Layers,
  Target,
  TrendingDown,
  Zap,
} from "lucide-react"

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

function getMasteryTone(score: number) {
  if (score >= 70) {
    return {
      label: "Strong",
      badgeClass: "border-success/30 bg-success-subtle text-success",
      barClass: "bg-success",
    }
  }
  if (score >= 40) {
    return {
      label: "Building",
      badgeClass: "border-warning/30 bg-warning-subtle text-warning",
      barClass: "bg-warning",
    }
  }
  return {
    label: "Needs focus",
    badgeClass:
      "border-destructive/30 bg-destructive-subtle text-destructive-text",
    barClass: "bg-destructive",
  }
}

export function AnalyticsClient() {
  const router = useRouter()
  const [launching, setLaunching] = useState(false)
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null)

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
    const weakCount = weakest.filter((m) => m.masteryScore < 70).length
    return {
      accuracy,
      avgScoreCenti,
      totalGuessGainCenti,
      totalSecondThoughtLossCenti,
      weakest,
      weakCount,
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
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading analytics"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-40 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-18 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-56 rounded-lg lg:col-span-7" />
          <Skeleton className="h-56 rounded-lg lg:col-span-5" />
        </div>
      </div>
    )
  }

  const maxDaily = Math.max(1, ...dailyOutput.map((d) => d.questionsSolved))
  const totalSolved = dailyOutput.reduce((s, d) => s + d.questionsSolved, 0)
  const latestPoint = dailyOutput[dailyOutput.length - 1]
  const activePoint =
    dailyOutput.find((d) => d.dateIso === selectedDateIso) ?? latestPoint

  const accuracyCardTone =
    attempts.length === 0
      ? "default"
      : stats.accuracy >= 70
        ? "success"
        : stats.accuracy >= 40
          ? "warning"
          : "destructive"

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Analytics"
        subtitle="দুর্বল টপিক, নেগেটিভ মার্কিং লস ও প্রতিদিনের অনুশীলন অগ্রগতি"
        icon={<BarChart2 strokeWidth={2.2} />}
        actions={
          <Button
            type="button"
            size="sm"
            disabled={launching}
            className="h-9 rounded-md px-3.5 text-sm font-extrabold"
            onClick={() => void launchFixIt()}
          >
            {launching ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Zap data-icon="inline-start" aria-hidden="true" />
            )}
            {launching ? "Building..." : "Fix-It Drill"}
          </Button>
        }
      />

      <section
        aria-label="Performance"
        className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
      >
        <StatCard
          label="Accuracy"
          value={attempts.length > 0 ? `${stats.accuracy}%` : "—"}
          icon={<Target />}
          tone={accuracyCardTone}
        />
        <StatCard
          label="Average Score"
          unit={attempts.length > 0 ? "pts" : undefined}
          value={
            attempts.length > 0 ? formatCentiMarks(stats.avgScoreCenti) : "—"
          }
          icon={<Award />}
          tone="primary"
        />
        <StatCard
          label="Guess Loss"
          value={formatCentiMarks(stats.totalGuessGainCenti)}
          unit="pts"
          icon={<TrendingDown />}
          tone={stats.totalGuessGainCenti > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Due Reviews"
          value={dueCount}
          icon={<Layers />}
          tone={dueCount > 0 ? "warning" : "success"}
        />
      </section>

      <section
        aria-label="Activity and score diagnostics"
        className="grid grid-cols-1 gap-3 lg:grid-cols-12"
      >
        {/* Daily Output Chart */}
        <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BarChart2
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Daily Output
              </CardTitle>
            </div>
            {dailyOutput.length > 0 && (
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text tabular-nums"
                >
                  {totalSolved.toLocaleString()} Qs total
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
            {dailyOutput.length === 0 ? (
              <EmptyState
                icon={<BarChart2 />}
                title="No activity yet"
                description="Solve practice questions to unlock your daily output trend."
                action={
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-md font-extrabold"
                  >
                    <Link href="/quick-practice">Start practice</Link>
                  </Button>
                }
                className="py-5"
              />
            ) : (
              <>
                {activePoint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-1.5 text-xs">
                    <div className="flex items-center gap-2 font-extrabold text-foreground tabular-nums">
                      <span>{activePoint.dateIso}</span>
                      <Separator
                        orientation="vertical"
                        className="h-3.5 bg-border"
                      />
                      <span className="text-accent-text">
                        {activePoint.questionsSolved} Qs
                      </span>
                    </div>
                    <span className="font-bold text-muted-foreground tabular-nums">
                      {activePoint.minutesStudied} min studied ·{" "}
                      {activePoint.accuracy}% acc
                    </span>
                  </div>
                )}

                <div
                  className="relative grid h-40 grid-cols-12 gap-1.5 sm:h-44 sm:gap-2"
                  role="group"
                  aria-label="Daily questions solved chart"
                >
                  <div
                    className="col-span-1 flex flex-col justify-between pb-5 text-right text-xs font-extrabold text-muted-foreground tabular-nums"
                    aria-hidden="true"
                  >
                    <span>{maxDaily}</span>
                    <span>{Math.round(maxDaily / 2)}</span>
                    <span>0</span>
                  </div>

                  <div className="relative col-span-11 flex items-end gap-1 sm:gap-2">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between"
                    >
                      <Separator className="border-dashed bg-border/60" />
                      <Separator className="border-dashed bg-border/60" />
                      <Separator className="bg-border" />
                    </div>

                    <TooltipProvider delayDuration={120}>
                      {dailyOutput.map((point, idx) => {
                        const isSelected =
                          activePoint?.dateIso === point.dateIso
                        const isLatest = idx === dailyOutput.length - 1
                        const pct =
                          point.questionsSolved > 0
                            ? Math.max(
                                8,
                                Math.round(
                                  (point.questionsSolved / maxDaily) * 100
                                )
                              )
                            : 0
                        return (
                          <Tooltip key={point.dateIso}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                aria-label={`${point.dateIso}: ${point.questionsSolved} questions`}
                                onClick={() =>
                                  setSelectedDateIso(point.dateIso)
                                }
                                className={cn(
                                  "relative flex h-full min-w-0 flex-1 flex-col items-center gap-1 rounded-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  isSelected && "bg-accent/35"
                                )}
                              >
                                <div className="flex w-full flex-1 items-end justify-center pt-5">
                                  <div
                                    style={
                                      point.questionsSolved > 0
                                        ? { height: `${pct}%` }
                                        : undefined
                                    }
                                    className={cn(
                                      "relative w-full max-w-10 rounded-t-sm transition-colors duration-150 ease-out",
                                      point.questionsSolved === 0
                                        ? "h-0.5 bg-border"
                                        : isSelected || isLatest
                                          ? "bg-primary"
                                          : "bg-primary/35 hover:bg-primary/60"
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "absolute -top-4.5 left-1/2 -translate-x-1/2 text-xs font-extrabold tabular-nums",
                                        point.questionsSolved === 0
                                          ? "text-muted-foreground"
                                          : isSelected
                                            ? "text-accent-text"
                                            : "text-foreground"
                                      )}
                                    >
                                      {point.questionsSolved}
                                    </span>
                                  </div>
                                </div>
                                <span
                                  className={cn(
                                    "flex h-4 items-center text-xs font-bold tabular-nums",
                                    isSelected || isLatest
                                      ? "font-extrabold text-accent-text"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  {point.dayLabel}
                                </span>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="font-bold">{point.dateIso}</p>
                              <p className="text-xs font-bold opacity-90">
                                {point.questionsSolved} Qs ·{" "}
                                {point.minutesStudied} min
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        )
                      })}
                    </TooltipProvider>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Score Diagnostics Card */}
        <Card className="flex min-w-0 flex-col justify-between rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-5">
          <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
              <AlertTriangle
                className="size-4"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </span>
            <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
              Score Diagnostics
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-3 px-3.5 sm:px-4">
            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              <div className="flex flex-col gap-1 rounded-md border border-border bg-muted/35 p-3">
                <dt className="text-xs font-extrabold text-muted-foreground">
                  Loss from low-confidence guesses
                </dt>
                <dd className="flex items-baseline gap-1 text-2xl font-extrabold tracking-tight text-warning tabular-nums">
                  {formatCentiMarks(stats.totalGuessGainCenti)}
                  <span className="text-xs font-bold text-muted-foreground">
                    pts
                  </span>
                </dd>
              </div>
              <div className="flex flex-col gap-1 rounded-md border border-border bg-muted/35 p-3">
                <dt className="text-xs font-extrabold text-muted-foreground">
                  Loss from changed answers
                </dt>
                <dd className="flex items-baseline gap-1 text-2xl font-extrabold tracking-tight text-destructive-text tabular-nums">
                  {formatCentiMarks(stats.totalSecondThoughtLossCenti)}
                  <span className="text-xs font-bold text-muted-foreground">
                    pts
                  </span>
                </dd>
              </div>
            </dl>
            <Button
              type="button"
              size="sm"
              className="mt-auto h-10 w-full rounded-md text-sm font-extrabold"
              disabled={launching}
              onClick={() => void launchFixIt()}
            >
              {launching ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Zap data-icon="inline-start" aria-hidden="true" />
              )}
              {launching ? "Building..." : "Launch Fix-It Drill"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      </section>

      <section
        className="grid grid-cols-1 gap-3 lg:grid-cols-2"
        aria-label="Topics and attempts"
      >
        {/* Topic Mastery Card */}
        <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <Target
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Topic Mastery
              </CardTitle>
            </div>
            {stats.weakCount > 0 && (
              <CardAction className="self-center">
                <Badge
                  variant="warning"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  {stats.weakCount} need focus
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
            {stats.weakest.length === 0 ? (
              <EmptyState
                icon={<Target />}
                title="No topic results yet"
                description="Take an exam or quick practice to map your topic mastery."
                className="py-5"
              />
            ) : (
              stats.weakest.map((m) => {
                const tone = getMasteryTone(m.masteryScore)
                return (
                  <div
                    key={m.topicId}
                    className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-foreground">
                          {m.topicName}
                        </p>
                        <p className="text-xs font-bold text-muted-foreground tabular-nums">
                          {m.subjectName} · {m.totalCorrect}/{m.totalAnswered}{" "}
                          correct
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 rounded-sm text-xs font-extrabold tabular-nums",
                          tone.badgeClass
                        )}
                      >
                        {m.masteryScore}%
                      </Badge>
                    </div>
                    <Progress
                      value={m.masteryScore}
                      label={m.topicName}
                      className="h-1.5 rounded-sm"
                      indicatorClassName={tone.barClass}
                    />
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Recent Attempts Card */}
        <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <History
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Recent Attempts
              </CardTitle>
            </div>
            {attempts.length > 0 && (
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  {attempts.length} total
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
            {attempts.length === 0 ? (
              <EmptyState
                icon={<History />}
                title="No completed attempts"
                description="Completed model tests and drills will show up here for review."
                action={
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-md font-extrabold"
                  >
                    <Link href="/exams">Browse exams</Link>
                  </Button>
                }
                className="py-5"
              />
            ) : (
              attempts.slice(0, 6).map((att) => (
                <Link
                  key={att.id}
                  href={`/exams/${att.examId}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2.5 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-foreground">
                      {att.examTitle}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-muted-foreground tabular-nums">
                      {att.totalCorrect} correct · {att.totalWrong} wrong ·{" "}
                      {att.totalSkipped} skipped
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant="outline"
                      className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text tabular-nums"
                    >
                      {formatCentiMarks(att.finalScoreCenti)} pts
                    </Badge>
                    <ChevronRight
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
