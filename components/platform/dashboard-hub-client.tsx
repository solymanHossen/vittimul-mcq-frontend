"use client"

import { Fragment, useMemo, useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  DailyOutputPoint,
  LeaderboardEntry,
  TopicMastery,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  ArrowRight,
  Award,
  BarChart2,
  BookOpen,
  CalendarCheck,
  ChevronRight,
  Clock,
  GraduationCap,
  Layers,
  ListChecks,
  Pencil,
  RefreshCw,
  Target,
  Trophy,
} from "lucide-react"

interface AttemptSummary {
  id: string
  examId?: string
  examTitle: string
  status?: string
  finalScoreCenti: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
}

interface WorkspaceSummaryData {
  xp?: number
  accuracy?: number
  rank?: number
  dailyOutput?: DailyOutputPoint[]
  topLeaderboard?: LeaderboardEntry[]
  currentUserEntry?: LeaderboardEntry
}

const EMPTY_ATTEMPTS: AttemptSummary[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_SUMMARY: WorkspaceSummaryData = {}

const LEARNING_CYCLE_STEPS = [
  {
    step: "1",
    label: "Practice",
    href: "/quick-practice",
    icon: Pencil,
    iconTone: "bg-accent text-accent-text",
  },
  {
    step: "2",
    label: "Check mistakes",
    href: "/practice?mode=MISTAKES",
    icon: ListChecks,
    iconTone: "bg-warning-subtle text-warning",
  },
  {
    step: "3",
    label: "Review again",
    href: "/practice",
    icon: RefreshCw,
    iconTone: "bg-success-subtle text-success",
  },
] as const

function getAccuracyTone(accuracy: number) {
  if (accuracy >= 70) {
    return {
      label: "Strong",
      iconClass: "bg-success-subtle text-success",
      badgeClass: "border border-success/25 bg-success-subtle text-success",
      valueClass: "text-success",
      barClass: "bg-success",
    }
  }
  if (accuracy >= 40) {
    return {
      label: "Building",
      iconClass: "bg-warning-subtle text-warning",
      badgeClass: "border border-warning/25 bg-warning-subtle text-warning",
      valueClass: "text-warning",
      barClass: "bg-warning",
    }
  }
  return {
    label: "Needs focus",
    iconClass: "bg-destructive-subtle text-destructive-text",
    badgeClass:
      "border border-destructive/25 bg-destructive-subtle text-destructive-text",
    valueClass: "text-destructive-text",
    barClass: "bg-destructive",
  }
}

function getRankVisual(index: number) {
  if (index === 0) {
    return {
      numberClass: "text-warning",
      avatarClass: "bg-warning-subtle text-warning",
    }
  }
  if (index === 1) {
    return {
      numberClass: "text-accent-text",
      avatarClass: "bg-accent text-accent-text",
    }
  }
  return {
    numberClass: "text-muted-foreground",
    avatarClass: "bg-muted text-foreground",
  }
}

export function DashboardHubClient() {
  const { selectedCode: selectedTrack, activeCategory } = useWorkspaceCategory()
  const [outputDays, setOutputDays] = useState<"7" | "14" | "30">("7")

  const attemptsQuery = useQuery({
    queryKey: queryKeys.attempts.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ attempts: AttemptSummary[] }>("/attempts", {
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
      const res = await api.get<{ dueCount?: number; cards?: unknown[] }>(
        "/reviews",
        { signal }
      )
      return res.data
    },
  })

  const summaryQuery = useQuery({
    queryKey: queryKeys.workspaceSummary(
      false,
      selectedTrack !== "ALL" ? selectedTrack : undefined,
      Number(outputDays)
    ),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedTrack !== "ALL") params.set("track", selectedTrack)
      if (outputDays !== "7") params.set("days", outputDays)
      const qs = params.toString()
      const res = await api.get<WorkspaceSummaryData>(
        qs ? `/workspace/summary?${qs}` : "/workspace/summary",
        { signal }
      )
      return res.data ?? EMPTY_SUMMARY
    },
    placeholderData: keepPreviousData,
  })

  const attempts = attemptsQuery.data ?? EMPTY_ATTEMPTS
  const mastery = curriculumQuery.data?.topicMastery ?? EMPTY_MASTERY
  const dueCount = reviewsQuery.data?.dueCount ?? 0
  const summary = summaryQuery.data ?? EMPTY_SUMMARY

  const loading =
    (attemptsQuery.isPending && !attemptsQuery.data) ||
    (reviewsQuery.isPending && !reviewsQuery.data)
  const hasLoadError = attemptsQuery.isError || summaryQuery.isError

  const metrics = useMemo(() => {
    const totalAttempts = attempts.length
    const bestScore =
      totalAttempts > 0
        ? Math.max(...attempts.map((a) => a.finalScoreCenti))
        : 0
    const answered = attempts.reduce(
      (sum, a) => sum + a.totalCorrect + a.totalWrong,
      0
    )
    const correct = attempts.reduce((sum, a) => sum + a.totalCorrect, 0)
    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0
    return { totalAttempts, bestScore, answered, accuracy }
  }, [attempts])

  const unfinishedAttempt = useMemo(
    () =>
      attempts.find((a) => a.status === "IN_PROGRESS" && Boolean(a.examId)) ??
      null,
    [attempts]
  )

  const weakestTopic = useMemo(() => {
    const practiced = mastery.filter((m) => m.totalAnswered > 0)
    if (practiced.length === 0) return null
    const sorted = [...practiced].sort(
      (a, b) => a.masteryScore - b.masteryScore
    )
    return sorted[0] && sorted[0].masteryScore < 70 ? sorted[0] : null
  }, [mastery])

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3.5 sm:gap-4"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading your learning workspace…</span>
        <div className="flex items-center gap-3.5">
          <Skeleton className="rounded-lg size-12 sm:size-13" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="rounded-sm h-7 w-52" />
            <Skeleton className="rounded-sm h-4 w-64" />
          </div>
        </div>
        <Skeleton className="rounded-lg bg-surface-elevated shadow-xs h-20 w-full" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="rounded-lg bg-surface-elevated shadow-xs h-20" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="rounded-lg bg-surface-elevated shadow-xs h-48" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          <Skeleton className="rounded-lg bg-surface-elevated shadow-xs h-64 lg:col-span-7" />
          <Skeleton className="rounded-lg bg-surface-elevated shadow-xs h-64 lg:col-span-5" />
        </div>
      </div>
    )
  }

  const requestedDays = Number(outputDays)
  const dailyOutput: DailyOutputPoint[] =
    summary.dailyOutput && summary.dailyOutput.length > 0
      ? summary.dailyOutput
      : Array.from({ length: requestedDays }, (_, index) => {
          const date = new Date()
          date.setDate(date.getDate() - (requestedDays - 1 - index))
          return {
            dayLabel: String(date.getDate()).padStart(2, "0"),
            dateIso: date.toISOString().slice(0, 10),
            questionsSolved: 0,
            accuracy: 0,
            minutesStudied: 0,
          }
        })

  const totalWindowSolved = dailyOutput.reduce(
    (sum, point) => sum + point.questionsSolved,
    0
  )
  const avgWindowSolved = Math.round(totalWindowSolved / dailyOutput.length)
  const maxDailySolved = Math.max(
    1,
    ...dailyOutput.map((d) => d.questionsSolved)
  )
  const peakSolvedValue = Math.max(
    0,
    ...dailyOutput.map((d) => d.questionsSolved)
  )

  const topThree = summary.topLeaderboard ?? []
  const displayXp = summary.xp ?? 0
  const displayAccuracy =
    metrics.totalAttempts > 0 ? metrics.accuracy : (summary.accuracy ?? 0)
  const accuracyTone = getAccuracyTone(displayAccuracy)
  const hasDueReviews = dueCount > 0

  const performanceMetrics = [
    {
      label: "Total Points",
      value: displayXp.toLocaleString(),
      meta: summary.rank ? `#${summary.rank}` : undefined,
      metaClass: "bg-accent text-accent-text",
      iconClass: "bg-accent text-accent-text",
      href: "/leaderboard",
      icon: Trophy,
    },
    {
      label: "Accuracy",
      value: `${displayAccuracy}%`,
      meta:
        metrics.answered > 0 ? `${metrics.answered} Qs` : accuracyTone.label,
      metaClass: accuracyTone.badgeClass,
      iconClass: accuracyTone.iconClass,
      href: "/analytics",
      icon: Target,
    },
    {
      label: "Best Score",
      value:
        metrics.totalAttempts > 0 ? formatCentiMarks(metrics.bestScore) : "—",
      unit: metrics.totalAttempts > 0 ? "pts" : undefined,
      meta: metrics.totalAttempts > 0 ? "Personal best" : undefined,
      metaClass: "bg-warning-subtle text-warning",
      iconClass: "bg-warning-subtle text-warning",
      href: "/exams",
      icon: Award,
    },
    {
      label: "Due Reviews",
      value: dueCount.toLocaleString(),
      meta: hasDueReviews ? "Due now" : "Caught up",
      metaClass: hasDueReviews
        ? "bg-warning-subtle text-warning"
        : "bg-success-subtle text-success",
      iconClass: hasDueReviews
        ? "bg-warning-subtle text-warning"
        : "bg-success-subtle text-success",
      href: "/practice",
      icon: Layers,
    },
  ]

  const dashboardTitle = activeCategory
    ? /\bpreparation\b/i.test(activeCategory.name)
      ? activeCategory.name
      : `${activeCategory.name} Preparation`
    : "BCS Preparation"
  const dashboardSubtitle =
    activeCategory?.code.toUpperCase() === "BCS" || !activeCategory
      ? "বাংলাদেশ সিভিল সার্ভিস পরীক্ষার প্রস্তুতি"
      : activeCategory.description || "আপনার পরীক্ষাভিত্তিক প্রস্তুতি"

  return (
    <div className="flex min-w-0 flex-col gap-3.5 sm:gap-4">
      {hasLoadError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Some dashboard metrics could not be loaded. Please try again.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="font-bold"
              onClick={() => {
                void attemptsQuery.refetch()
                void reviewsQuery.refetch()
                void summaryQuery.refetch()
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Category Hero Header */}
      <header className="flex min-w-0 items-center gap-3.5">
        <span className="bg-category-badge-bg text-category-badge-fg rounded-lg flex size-12 shrink-0 items-center justify-center shadow-2xs sm:size-13">
          {activeCategory ? (
            <CategoryBrandIcon
              iconKey={activeCategory.brandIcon}
              className="size-6 sm:size-6.5"
            />
          ) : (
            <GraduationCap className="size-6 sm:size-6.5" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
              {dashboardTitle}
            </h1>
            {activeCategory && (
              <Badge className="border border-category-badge-bg/25 bg-category-badge-subtle text-category-badge-subtle-fg text-xs font-extrabold">
                {activeCategory.code}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm font-semibold text-muted-foreground sm:text-base">
            {dashboardSubtitle}
          </p>
        </div>
      </header>

      {/* Row 1: Today's Priority Banner (Semantic Left-Rail Accent) */}
      <section
        aria-label="Today's priority"
        className={cn(
          "rounded-lg border border-border bg-surface-elevated shadow-xs flex flex-col gap-3 px-4 py-3.5 sm:px-5 sm:py-4 xl:flex-row xl:items-center xl:gap-5",
          hasDueReviews
            ? "border-l-4 border-l-warning bg-linear-to-r from-warning-subtle/55 via-surface-elevated to-surface-elevated"
            : "border-l-4 border-l-success bg-linear-to-r from-success-subtle/55 via-surface-elevated to-surface-elevated"
        )}
      >
        <div className="flex min-w-0 items-center gap-3 xl:shrink-0">
          <span
            className={cn(
              "rounded-md flex size-10 shrink-0 items-center justify-center",
              hasDueReviews
                ? "bg-warning-subtle text-warning"
                : "bg-success-subtle text-success"
            )}
          >
            <CalendarCheck
              className="size-5"
              strokeWidth={2.1}
              aria-hidden="true"
            />
          </span>
          <h2 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
            Today&apos;s Priority
          </h2>
        </div>

        <Separator
          orientation="vertical"
          className="hidden h-9 bg-border xl:block"
        />

        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-extrabold text-foreground sm:text-lg">
            {hasDueReviews ? (
              <>
                <span className="text-xl font-extrabold text-warning tabular-nums sm:text-2xl">
                  {dueCount.toLocaleString()}
                </span>{" "}
                questions due for review.
              </>
            ) : (
              "You’re caught up on reviews."
            )}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-muted-foreground">
            {hasDueReviews
              ? "Review now to strengthen your learning."
              : "Keep your momentum with a quick practice."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4 xl:shrink-0">
          <Button
            asChild
            size="default"
            className="w-full text-sm font-extrabold sm:w-auto sm:text-base"
          >
            <Link href="/practice">
              <Layers data-icon="inline-start" aria-hidden="true" />
              {hasDueReviews
                ? `Review ${dueCount.toLocaleString()} Questions`
                : "Open Spaced Review"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>

          <Separator
            orientation="vertical"
            className="hidden h-7 bg-border sm:block"
          />

          <Button
            asChild
            variant="link"
            size="sm"
            className="w-full justify-center px-1.5 text-sm font-extrabold text-accent-text underline decoration-accent-text/45 underline-offset-4 hover:text-foreground sm:w-auto sm:text-base"
          >
            <Link href="/quick-practice">
              Quick Practice
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Row 2: 4 Crisp Semantic Metric Cards */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {performanceMetrics.map(
          ({ label, value, unit, meta, metaClass, iconClass, href, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className="rounded-lg bg-surface-elevated shadow-xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm group flex min-w-0 items-center gap-3 border border-border px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-3.5"
            >
              <span
                className={cn(
                  "rounded-md flex size-10 shrink-0 items-center justify-center sm:size-11",
                  iconClass
                )}
              >
                <Icon
                  className="size-5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-xs font-bold text-muted-foreground sm:text-sm">
                    {label}
                  </h2>
                  {meta && (
                    <span
                      className={cn(
                        "rounded-sm hidden shrink-0 px-1.5 py-0.5 text-xs leading-none font-extrabold tabular-nums sm:inline-flex",
                        metaClass
                      )}
                    >
                      {meta}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-1">
                  <p className="text-2xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-3xl">
                    {value}
                  </p>
                  {unit && (
                    <span className="text-sm font-extrabold text-muted-foreground">
                      {unit}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          )
        )}
      </section>

      {/* Row 3: 3-Column Learning Overview */}
      <section
        aria-label="Learning overview"
        className="grid grid-cols-1 gap-3.5 lg:grid-cols-3"
      >
        {/* Card 1: Continue Learning */}
        <Card className="rounded-lg bg-surface-elevated shadow-xs flex flex-col justify-between gap-3 border border-border py-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="rounded-md flex size-8 shrink-0 items-center justify-center bg-accent text-accent-text">
                <BookOpen
                  className="size-4.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Continue Learning</h2>
              </CardTitle>
            </div>
            {unfinishedAttempt && (
              <CardAction className="shrink-0 self-center">
                <Badge className="border border-primary/25 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                  In progress
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-3 px-4 sm:px-5">
            {unfinishedAttempt ? (
              <div className="rounded-md flex flex-1 flex-col justify-center gap-1.5 border border-border bg-muted/40 px-3.5 py-3 text-left">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Active session
                  </span>
                  {unfinishedAttempt.totalCorrect +
                    unfinishedAttempt.totalWrong >
                    0 && (
                    <span className="tabular-nums">
                      {unfinishedAttempt.totalCorrect +
                        unfinishedAttempt.totalWrong}{" "}
                      answered
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-base leading-snug font-extrabold text-foreground">
                  {unfinishedAttempt.examTitle}
                </p>
                <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                  Pick up right where you paused.
                </p>
              </div>
            ) : (
              <div className="rounded-md flex flex-1 items-center gap-3 border border-dashed border-border bg-muted/30 px-3.5 py-3 text-left">
                <span className="rounded-md flex size-9 shrink-0 items-center justify-center bg-background text-muted-foreground">
                  <BookOpen
                    className="size-4.5"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-foreground sm:text-base">
                    No unfinished lessons
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground sm:text-sm">
                    Start a new topic from Study Materials.
                  </p>
                </div>
              </div>
            )}

            <Button
              asChild
              variant="outline-primary"
              size="sm"
              className="mt-auto w-full text-sm font-extrabold text-accent-text hover:text-accent-text sm:text-base"
            >
              <Link
                href={
                  unfinishedAttempt?.examId
                    ? `/exams/${unfinishedAttempt.examId}`
                    : "/study-materials"
                }
              >
                {unfinishedAttempt
                  ? "Resume Unfinished Exam"
                  : "Browse Study Materials"}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Card 2: Improve Accuracy */}
        <Card className="rounded-lg bg-surface-elevated shadow-xs flex flex-col justify-between gap-3 border border-border py-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  "rounded-md flex size-8 shrink-0 items-center justify-center",
                  accuracyTone.iconClass
                )}
              >
                <Target
                  className="size-4.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Improve Accuracy</h2>
              </CardTitle>
            </div>
            <CardAction className="shrink-0 self-center">
              <Badge
                className={cn(
                  "px-2 py-0.5 text-xs font-extrabold",
                  accuracyTone.badgeClass
                )}
              >
                {accuracyTone.label}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-3 px-4 sm:px-5">
            <div className="flex flex-1 flex-col justify-center gap-2.5 text-left">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={cn(
                        "text-2xl leading-none font-extrabold tabular-nums sm:text-3xl",
                        accuracyTone.valueClass
                      )}
                    >
                      {displayAccuracy}%
                    </span>
                    <span className="text-xs font-bold text-muted-foreground sm:text-sm">
                      accuracy
                    </span>
                  </div>
                  <span className="text-xs font-bold text-muted-foreground tabular-nums">
                    Target 70%
                  </span>
                </div>
                <Progress
                  value={displayAccuracy}
                  label="Current accuracy"
                  className="h-1.5"
                  indicatorClassName={accuracyTone.barClass}
                />
              </div>

              {weakestTopic ? (
                <div className="rounded-md flex items-center justify-between gap-3 border border-border bg-muted/40 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-muted-foreground">
                      Weakest topic
                    </p>
                    <p className="truncate text-sm leading-snug font-extrabold text-foreground">
                      {weakestTopic.topicName}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-sm shrink-0 px-2 py-0.5 text-xs font-extrabold tabular-nums",
                      getAccuracyTone(weakestTopic.masteryScore).badgeClass
                    )}
                  >
                    {weakestTopic.masteryScore}%
                  </span>
                </div>
              ) : (
                <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                  Practice more to unlock weak-topic insights.
                </p>
              )}
            </div>

            <Button
              asChild
              size="sm"
              className="mt-auto w-full text-sm font-extrabold sm:text-base"
            >
              <Link href="/quick-practice">
                Start Practice
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Card 3: Learning Cycle */}
        <Card className="rounded-lg border border-border bg-muted/45 shadow-xs flex flex-col justify-between gap-3 py-4">
          <CardHeader className="flex flex-row items-center gap-2.5 px-4 sm:px-5">
            <span className="rounded-md flex size-8 shrink-0 items-center justify-center bg-success-subtle text-success">
              <RefreshCw
                className="size-4.5"
                strokeWidth={2.1}
                aria-hidden="true"
              />
            </span>
            <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              <h2>Learning Cycle</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center justify-between gap-1.5 px-4 sm:px-5">
            {LEARNING_CYCLE_STEPS.map(
              ({ step, label, href, icon: Icon, iconTone }, index) => (
                <Fragment key={label}>
                  <Link
                    href={href}
                    className="rounded-md bg-surface-elevated shadow-xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm flex min-h-22 min-w-0 flex-1 flex-col items-center justify-center gap-2 border border-border px-2 py-2.5 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span
                      className={cn(
                        "rounded-md flex size-8 items-center justify-center",
                        iconTone
                      )}
                    >
                      <Icon
                        className="size-4"
                        strokeWidth={2.1}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="text-xs leading-tight font-extrabold text-foreground sm:text-sm">
                      <span className="sr-only">Step {step}: </span>
                      {label}
                    </span>
                  </Link>
                  {index < LEARNING_CYCLE_STEPS.length - 1 && (
                    <ArrowRight
                      className="size-3.5 shrink-0 text-muted-foreground"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  )}
                </Fragment>
              )
            )}
          </CardContent>
        </Card>
      </section>

      {/* Row 4: Daily Output & Leaderboard */}
      <section
        className="grid grid-cols-1 gap-3.5 lg:grid-cols-12"
        aria-label="Activity and rankings"
      >
        {/* Daily Output Chart */}
        <Card className="rounded-lg bg-surface-elevated shadow-xs border border-border py-4 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md flex size-8 shrink-0 items-center justify-center bg-accent text-accent-text">
                <BarChart2
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Daily Output</h2>
              </CardTitle>
              <Badge className="hidden border border-primary/20 bg-accent text-xs font-extrabold text-accent-text tabular-nums sm:inline-flex">
                {totalWindowSolved.toLocaleString()} solved
              </Badge>
              <Badge
                variant="outline"
                className="hidden text-xs font-bold tabular-nums md:inline-flex"
              >
                Avg {avgWindowSolved}/day
              </Badge>
            </div>
            <CardAction className="self-center">
              <Select
                value={outputDays}
                onValueChange={(value) =>
                  setOutputDays(value as "7" | "14" | "30")
                }
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Select daily output range"
                  className="border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectGroup>
                    <SelectItem value="7">7 Days</SelectItem>
                    <SelectItem value="14">14 Days</SelectItem>
                    <SelectItem value="30">30 Days</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="rounded-sm size-2.5 bg-primary"
                />
                Peak / Today
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="rounded-sm size-2.5 bg-primary/30"
                />
                Daily activity
              </span>
            </div>

            <div
              className="relative grid h-48 grid-cols-12 gap-2 sm:h-52"
              role="img"
              aria-label={dailyOutput
                .map(
                  (point) =>
                    `${point.dayLabel}: ${point.questionsSolved} questions`
                )
                .join(", ")}
            >
              {/* Y-Axis Scale */}
              <div
                className="col-span-1 flex flex-col justify-between pb-6 text-right text-sm font-bold text-muted-foreground tabular-nums"
                aria-hidden="true"
              >
                <span>{maxDailySolved}</span>
                <span>{Math.round(maxDailySolved / 2)}</span>
                <span>0</span>
              </div>

              {/* Bars Area */}
              <div className="relative col-span-11 flex items-end gap-1.5 sm:gap-3">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
                >
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="bg-border" />
                </div>

                <TooltipProvider delayDuration={150}>
                  {dailyOutput.map((point, index) => {
                    const isToday = index === dailyOutput.length - 1
                    const isPeak =
                      peakSolvedValue > 0 &&
                      point.questionsSolved === peakSolvedValue
                    const isHighlighted =
                      isPeak || (isToday && point.questionsSolved > 0)
                    const barPct =
                      point.questionsSolved > 0
                        ? Math.max(
                            8,
                            (point.questionsSolved / maxDailySolved) * 100
                          )
                        : 0
                    const showValueLabel =
                      dailyOutput.length <= 14 || isPeak || isToday

                    return (
                      <Tooltip key={point.dateIso}>
                        <TooltipTrigger asChild>
                          <div
                            tabIndex={0}
                            className="rounded-sm relative flex h-full min-w-0 flex-1 flex-col items-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <div className="flex w-full flex-1 items-end justify-center pt-6">
                              <div
                                className={cn(
                                  "rounded-t-sm relative w-full transition-colors duration-150 ease-out",
                                  dailyOutput.length <= 7
                                    ? "max-w-14"
                                    : "max-w-9",
                                  point.questionsSolved === 0
                                    ? "bg-transparent"
                                    : isHighlighted
                                      ? "bg-primary hover:bg-primary/85"
                                      : "bg-primary/30 hover:bg-primary/50"
                                )}
                                style={{ height: `${barPct}%` }}
                              >
                                {showValueLabel && (
                                  <span
                                    className={cn(
                                      "absolute -top-6 left-1/2 -translate-x-1/2 text-sm font-extrabold tabular-nums",
                                      point.questionsSolved === 0
                                        ? "text-muted-foreground"
                                        : "text-foreground"
                                    )}
                                  >
                                    {point.questionsSolved}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={cn(
                                "flex h-5 items-center text-sm font-bold tabular-nums",
                                isToday
                                  ? "font-extrabold text-accent-text"
                                  : "text-muted-foreground"
                              )}
                            >
                              {point.dayLabel}
                            </span>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-bold">{point.dateIso}</p>
                          <p className="text-xs font-semibold opacity-90">
                            {point.questionsSolved} questions ·{" "}
                            {point.minutesStudied} min studied
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    )
                  })}
                </TooltipProvider>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Leaderboard Card */}
        <Card className="rounded-lg bg-surface-elevated shadow-xs flex flex-col justify-between border border-border py-4 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="rounded-md flex size-8 shrink-0 items-center justify-center bg-warning-subtle text-warning">
                <Trophy
                  className="size-4.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Leaderboard</h2>
              </CardTitle>
            </div>
            <CardAction className="self-center">
              <Button
                asChild
                variant="outline"
                size="xs"
                className="text-xs font-bold text-foreground sm:text-sm"
              >
                <Link href="/leaderboard">
                  Full Leaderboard
                  <ChevronRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-3 px-4 sm:px-5">
            {topThree.length === 0 ? (
              <Empty className="border-0 py-4">
                <EmptyHeader>
                  <EmptyTitle className="text-base font-extrabold">
                    No rankings yet
                  </EmptyTitle>
                  <EmptyDescription className="text-sm font-semibold">
                    Complete a practice test or live exam to appear on the
                    leaderboard.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ol className="flex flex-col">
                {topThree.slice(0, 3).map((entry, index) => {
                  const visual = getRankVisual(index)
                  return (
                    <Fragment key={entry.userId}>
                      <li className="flex items-center gap-3 py-2.5">
                        <span
                          className={cn(
                            "w-6 shrink-0 text-sm font-extrabold tabular-nums sm:text-base",
                            visual.numberClass
                          )}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <Avatar className="size-9 shrink-0 rounded-md after:rounded-md">
                          <AvatarFallback
                            className={cn(
                              "rounded-md text-xs font-extrabold",
                              visual.avatarClass
                            )}
                          >
                            {getInitials(entry.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 flex-1 truncate text-base font-extrabold text-foreground">
                          {entry.name}
                        </span>
                        <span className="shrink-0 text-base font-extrabold text-foreground tabular-nums">
                          {entry.points.toLocaleString()}
                          <span className="ml-1 text-sm font-bold text-muted-foreground">
                            pts
                          </span>
                        </span>
                      </li>
                      {index < Math.min(topThree.length, 3) - 1 && (
                        <Separator />
                      )}
                    </Fragment>
                  )
                })}
              </ol>
            )}

            {summary.currentUserEntry && (
              <div className="rounded-md border border-primary/20 bg-accent/70 mt-auto flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-foreground">
                    Your position
                  </span>
                  <span className="text-lg font-extrabold text-accent-text tabular-nums">
                    #{summary.rank ?? "—"}
                  </span>
                </div>
                <span className="text-lg font-extrabold text-accent-text tabular-nums">
                  {summary.currentUserEntry.points.toLocaleString()} pts
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
