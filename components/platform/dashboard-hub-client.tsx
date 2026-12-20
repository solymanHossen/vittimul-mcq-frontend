"use client"

import { Fragment, useMemo, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  DailyOutputPoint,
  Exam,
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
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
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
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  GraduationCap,
  History,
  Layers,
  ListChecks,
  Pencil,
  Radio,
  RefreshCw,
  Swords,
  Target,
  Trophy,
  Zap,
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

interface RecentActivityItem {
  id: string
  type: "EXAM" | "BATTLE"
  title: string
  detail: string
  timestampMs: number
  href: string
}

interface WorkspaceSummaryData {
  xp?: number
  streakDays?: number
  accuracy?: number
  rank?: number
  liveExamCount?: number
  dailyOutput?: DailyOutputPoint[]
  topLeaderboard?: LeaderboardEntry[]
  currentUserEntry?: LeaderboardEntry
  recentActivities?: RecentActivityItem[]
}

const EMPTY_ATTEMPTS: AttemptSummary[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_SUMMARY: WorkspaceSummaryData = {}

const DAILY_GOAL_STORAGE_KEY = "vittimul_daily_question_goal"
const DAILY_GOAL_EVENT = "vittimul-daily-goal-change"
const DAILY_GOAL_PRESETS = [15, 25, 50, 100] as const
const SPRINT_PRESETS = [5, 10, 25] as const
const DEFAULT_DAILY_GOAL = 25

function readStoredDailyGoal(): number {
  if (typeof window === "undefined") return DEFAULT_DAILY_GOAL
  try {
    const raw = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY))
    return DAILY_GOAL_PRESETS.includes(
      raw as (typeof DAILY_GOAL_PRESETS)[number]
    )
      ? raw
      : DEFAULT_DAILY_GOAL
  } catch {
    return DEFAULT_DAILY_GOAL
  }
}

function subscribeDailyGoal(callback: () => void) {
  if (typeof window === "undefined") return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === DAILY_GOAL_STORAGE_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(DAILY_GOAL_EVENT, callback)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(DAILY_GOAL_EVENT, callback)
  }
}

function persistDailyGoal(nextGoal: number) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(nextGoal))
    window.dispatchEvent(new Event(DAILY_GOAL_EVENT))
  } catch {
    // Ignore storage quota / private-mode errors safely.
  }
}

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
  const router = useRouter()
  const { selectedCode: selectedTrack, activeCategory } = useWorkspaceCategory()

  const dailyGoal = useSyncExternalStore(
    subscribeDailyGoal,
    readStoredDailyGoal,
    () => DEFAULT_DAILY_GOAL
  )

  const [goalPopoverOpen, setGoalPopoverOpen] = useState(false)
  const [outputDays, setOutputDays] = useState<"7" | "14" | "30">("7")
  const [chartMetric, setChartMetric] = useState<"questions" | "minutes">(
    "questions"
  )
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null)
  const [selectedWeakTopicId, setSelectedWeakTopicId] = useState<string | null>(
    null
  )
  const [sprintCount, setSprintCount] = useState<number>(10)
  const [launchingKey, setLaunchingKey] = useState<string | null>(null)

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
    const wrong = attempts.reduce((sum, a) => sum + a.totalWrong, 0)
    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0
    return { totalAttempts, bestScore, answered, correct, wrong, accuracy }
  }, [attempts])

  const unfinishedAttempt = useMemo(
    () =>
      attempts.find((a) => a.status === "IN_PROGRESS" && Boolean(a.examId)) ??
      null,
    [attempts]
  )

  const latestCompletedAttempt = useMemo(
    () =>
      attempts.find((a) => a.status !== "IN_PROGRESS" && Boolean(a.examId)) ??
      null,
    [attempts]
  )

  const weakTopics = useMemo(() => {
    return mastery
      .filter((m) => m.totalAnswered > 0 && m.masteryScore < 70)
      .sort((a, b) => a.masteryScore - b.masteryScore)
      .slice(0, 3)
  }, [mastery])

  const activeWeakTopic = useMemo(() => {
    if (weakTopics.length === 0) return null
    return (
      weakTopics.find((t) => t.topicId === selectedWeakTopicId) ?? weakTopics[0]
    )
  }, [weakTopics, selectedWeakTopicId])

  const recentFeed = useMemo<RecentActivityItem[]>(() => {
    if (summary.recentActivities && summary.recentActivities.length > 0) {
      return summary.recentActivities.slice(0, 4)
    }
    return attempts
      .filter((a) => Boolean(a.examId))
      .slice(0, 4)
      .map((a, index) => ({
        id: a.id,
        type: "EXAM" as const,
        title: a.examTitle,
        detail: `${a.totalCorrect}/${a.totalCorrect + a.totalWrong + a.totalSkipped} correct · ${formatCentiMarks(a.finalScoreCenti)} pts`,
        timestampMs: index,
        href: `/exams/${a.examId}`,
      }))
  }, [summary.recentActivities, attempts])

  const handleLaunchPractice = async (
    key: string,
    payload: {
      topicId?: string
      maxQuestions: number
      title: string
    }
  ) => {
    setLaunchingKey(key)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        topicId: payload.topicId,
        maxQuestions: payload.maxQuestions,
        title: payload.title,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Unable to launch practice session right now."
      )
    } finally {
      setLaunchingKey(null)
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading your learning workspace…</span>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-lg" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-6 w-48 rounded-sm" />
              <Skeleton className="h-4 w-56 rounded-sm" />
            </div>
          </div>
          <Skeleton className="h-9 w-44 rounded-md" />
        </div>
        <Skeleton className="h-16 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-18 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-44 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-56 rounded-lg bg-surface-elevated shadow-2xs lg:col-span-7" />
          <Skeleton className="h-56 rounded-lg bg-surface-elevated shadow-2xs lg:col-span-5" />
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

  const latestPoint = dailyOutput[dailyOutput.length - 1]
  const todaySolved = latestPoint?.questionsSolved ?? 0
  const goalPct = Math.min(100, Math.round((todaySolved / dailyGoal) * 100))
  const goalReached = todaySolved >= dailyGoal

  const activePoint =
    dailyOutput.find((point) => point.dateIso === selectedDateIso) ??
    latestPoint
  const activePointIsToday = activePoint?.dateIso === latestPoint?.dateIso

  const totalWindowSolved = dailyOutput.reduce(
    (sum, point) => sum + point.questionsSolved,
    0
  )
  const totalWindowMinutes = dailyOutput.reduce(
    (sum, point) => sum + point.minutesStudied,
    0
  )
  const avgWindowSolved = Math.round(totalWindowSolved / dailyOutput.length)

  const metricValues = dailyOutput.map((point) =>
    chartMetric === "questions" ? point.questionsSolved : point.minutesStudied
  )
  const peakMetricValue = Math.max(0, ...metricValues)
  const maxChartScale = Math.max(
    1,
    peakMetricValue,
    chartMetric === "questions" ? dailyGoal : 0
  )
  const goalLineBottomPct =
    chartMetric === "questions"
      ? Math.min(95, Math.max(12, Math.round((dailyGoal / maxChartScale) * 100)))
      : null

  const topThree = summary.topLeaderboard ?? []
  const displayXp = summary.xp ?? 0
  const streakDays = summary.streakDays ?? summary.currentUserEntry?.streakDays ?? 0
  const liveExamCount = summary.liveExamCount ?? 0
  const displayAccuracy =
    metrics.totalAttempts > 0 ? metrics.accuracy : (summary.accuracy ?? 0)
  const accuracyTone = getAccuracyTone(displayAccuracy)
  const hasDueReviews = dueCount > 0

  const practicedToday = todaySolved > 0
  const mistakesCleared = metrics.answered > 0 && metrics.wrong === 0
  const reviewsCleared = !hasDueReviews && metrics.answered > 0
  const completedCycleCount = [
    practicedToday,
    mistakesCleared,
    reviewsCleared,
  ].filter(Boolean).length

  const learningCycleSteps = [
    {
      step: "1",
      label: "Practice",
      href: "/quick-practice",
      icon: Pencil,
      iconTone: "bg-accent text-accent-text",
      done: practicedToday,
      badge: practicedToday ? `${todaySolved}Q` : undefined,
    },
    {
      step: "2",
      label: "Check mistakes",
      href: "/practice?mode=MISTAKES",
      icon: ListChecks,
      iconTone: "bg-warning-subtle text-warning",
      done: mistakesCleared,
      badge: metrics.wrong > 0 ? `${metrics.wrong}` : undefined,
    },
    {
      step: "3",
      label: "Review again",
      href: "/practice",
      icon: RefreshCw,
      iconTone: "bg-success-subtle text-success",
      done: reviewsCleared,
      badge: hasDueReviews ? `${dueCount}` : undefined,
    },
  ]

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
      meta: metrics.totalAttempts > 0 ? "Best" : "Start",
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

  const leaderGap =
    topThree[0] &&
    summary.currentUserEntry &&
    topThree[0].points > summary.currentUserEntry.points
      ? topThree[0].points - summary.currentUserEntry.points
      : 0

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {hasLoadError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-bold">
              Some dashboard metrics could not be loaded. Please try again.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="font-extrabold"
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

      {/* Compact Student Cockpit Header */}
      <header className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-category-badge-bg text-category-badge-fg shadow-2xs">
            {activeCategory ? (
              <CategoryBrandIcon
                iconKey={activeCategory.brandIcon}
                className="size-5.5"
              />
            ) : (
              <GraduationCap className="size-5.5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                {dashboardTitle}
              </h1>
              {activeCategory && (
                <Badge className="border border-category-badge-bg/25 bg-category-badge-subtle text-xs font-extrabold text-category-badge-subtle-fg">
                  {activeCategory.code}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground sm:text-sm">
              {dashboardSubtitle}
            </p>
          </div>
        </div>

        {/* Live Student Status Strip: Streak + Live Exams + Interactive Daily Goal */}
        <div className="flex flex-wrap items-center gap-2">
          {streakDays > 0 && (
            <Badge
              variant="outline"
              className="h-8 gap-1.5 border-warning/30 bg-warning-subtle px-2.5 text-xs font-extrabold text-warning tabular-nums"
            >
              <Flame className="size-3.5" aria-hidden="true" />
              {streakDays}d streak
            </Badge>
          )}

          {liveExamCount > 0 && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 border-destructive/30 bg-destructive-subtle/70 px-2.5 text-xs font-extrabold text-destructive-text hover:bg-destructive-subtle hover:text-destructive-text"
            >
              <Link href="/exams">
                <Radio data-icon="inline-start" aria-hidden="true" />
                {liveExamCount} Live
              </Link>
            </Button>
          )}

          <Popover open={goalPopoverOpen} onOpenChange={setGoalPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Adjust daily question goal"
                className={cn(
                  "h-8 gap-2 border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground shadow-2xs hover:border-primary/40 hover:bg-muted/40",
                  goalReached && "border-success/35 bg-success-subtle/60"
                )}
              >
                {goalReached ? (
                  <CheckCircle2
                    data-icon="inline-start"
                    className="text-success"
                    aria-hidden="true"
                  />
                ) : (
                  <Target
                    data-icon="inline-start"
                    className="text-accent-text"
                    aria-hidden="true"
                  />
                )}
                <span className="tabular-nums">
                  Goal {todaySolved}/{dailyGoal}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-1.5 w-10 overflow-hidden rounded-sm bg-muted sm:inline-block"
                >
                  <span
                    className={cn(
                      "block h-full rounded-sm transition-[width] duration-200 ease-out",
                      goalReached ? "bg-success" : "bg-primary"
                    )}
                    style={{ width: `${goalPct}%` }}
                  />
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3">
              <PopoverHeader className="gap-1">
                <PopoverTitle className="text-sm font-extrabold text-foreground">
                  Daily Question Goal
                </PopoverTitle>
                <PopoverDescription className="text-xs font-semibold">
                  Choose how many MCQs you want to solve every day.
                </PopoverDescription>
              </PopoverHeader>

              <ToggleGroup
                type="single"
                value={String(dailyGoal)}
                onValueChange={(value) => {
                  if (!value) return
                  const next = Number(value)
                  persistDailyGoal(next)
                  toast.success(`Daily goal set to ${next} questions`)
                  setGoalPopoverOpen(false)
                }}
                aria-label="Daily question target"
                className="grid w-full grid-cols-4 gap-1.5"
              >
                {DAILY_GOAL_PRESETS.map((preset) => (
                  <ToggleGroupItem
                    key={preset}
                    value={String(preset)}
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-md px-0 text-xs font-extrabold tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {preset}Q
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <div className="flex flex-col gap-1 pt-0.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-muted-foreground">Today&apos;s progress</span>
                  <span
                    className={cn(
                      "font-extrabold tabular-nums",
                      goalReached ? "text-success" : "text-foreground"
                    )}
                  >
                    {goalPct}%
                  </span>
                </div>
                <Progress
                  value={goalPct}
                  label="Daily goal progress"
                  className="h-1.5"
                  indicatorClassName={goalReached ? "bg-success" : "bg-primary"}
                />
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {/* Row 1: Compact Today's Priority Action Strip */}
      <section
        aria-label="Today's priority"
        className={cn(
          "flex flex-col gap-2.5 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 shadow-2xs sm:px-4 xl:flex-row xl:items-center xl:gap-4",
          hasDueReviews
            ? "border-l-4 border-l-warning bg-linear-to-r from-warning-subtle/45 via-surface-elevated to-surface-elevated"
            : "border-l-4 border-l-success bg-linear-to-r from-success-subtle/45 via-surface-elevated to-surface-elevated"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5 xl:shrink-0">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-md",
              hasDueReviews
                ? "bg-warning-subtle text-warning"
                : "bg-success-subtle text-success"
            )}
          >
            <CalendarCheck
              className="size-4.5"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </span>
          <h2 className="font-display text-base leading-tight font-extrabold tracking-tight text-foreground sm:text-lg">
            Today&apos;s Priority
          </h2>
        </div>

        <Separator
          orientation="vertical"
          className="hidden h-7 bg-border xl:block"
        />

        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug font-extrabold text-foreground sm:text-base">
            {hasDueReviews ? (
              <>
                <span className="text-lg font-extrabold text-warning tabular-nums sm:text-xl">
                  {dueCount.toLocaleString()}
                </span>{" "}
                questions due for review.
              </>
            ) : (
              "You’re caught up on reviews."
            )}
          </p>
          <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
            {hasDueReviews
              ? "Review now to strengthen long-term memory."
              : "Keep your streak sharp with a quick practice sprint."}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center xl:shrink-0">
          <Button
            asChild
            size="sm"
            className="h-9 w-full px-3.5 text-sm font-extrabold sm:w-auto"
          >
            <Link href="/practice">
              <Layers data-icon="inline-start" aria-hidden="true" />
              {hasDueReviews
                ? `Review ${dueCount.toLocaleString()} Questions`
                : "Open Spaced Review"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 w-full border-border px-3 text-sm font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/50 sm:w-auto"
          >
            <Link href="/quick-practice">
              Quick Practice
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Row 2: 4 Compact Bold KPI Tiles */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
      >
        {performanceMetrics.map(
          ({
            label,
            value,
            unit,
            meta,
            metaClass,
            iconClass,
            href,
            icon: Icon,
          }) => (
            <Link
              key={label}
              href={href}
              className="group flex min-w-0 items-center gap-3 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  iconClass
                )}
              >
                <Icon
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <h2 className="truncate text-xs font-bold text-muted-foreground">
                    {label}
                  </h2>
                  {meta && (
                    <span
                      className={cn(
                        "inline-flex shrink-0 rounded-sm px-1.5 py-0.5 text-xs leading-none font-extrabold tabular-nums",
                        metaClass
                      )}
                    >
                      {meta}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <div className="flex items-baseline gap-1">
                    <p className="text-xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-2xl">
                      {value}
                    </p>
                    {unit && (
                      <span className="text-xs font-extrabold text-muted-foreground">
                        {unit}
                      </span>
                    )}
                  </div>
                  <ChevronRight
                    className="size-3.5 shrink-0 text-muted-foreground opacity-60 transition-opacity duration-150 group-hover:text-foreground group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </Link>
          )
        )}
      </section>

      {/* Row 3: 3 Compact Interactive Student Action Cards */}
      <section
        aria-label="Learning overview"
        className="grid grid-cols-1 gap-3 lg:grid-cols-3"
      >
        {/* Card 1: Continue Learning */}
        <Card className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BookOpen
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <h2>Continue Learning</h2>
              </CardTitle>
            </div>
            {unfinishedAttempt ? (
              <CardAction className="shrink-0 self-center">
                <Badge className="border border-primary/25 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                  In progress
                </Badge>
              </CardAction>
            ) : metrics.totalAttempts > 0 ? (
              <CardAction className="shrink-0 self-center">
                <Badge
                  variant="outline"
                  className="px-2 py-0.5 text-xs font-extrabold tabular-nums"
                >
                  {metrics.totalAttempts} done
                </Badge>
              </CardAction>
            ) : null}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 sm:px-4">
            {unfinishedAttempt ? (
              <div className="flex flex-1 flex-col justify-center gap-1 rounded-md border border-primary/20 bg-accent/40 px-3 py-2.5 text-left">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-accent-text">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Active session
                  </span>
                  {unfinishedAttempt.totalCorrect +
                    unfinishedAttempt.totalWrong >
                    0 && (
                    <span className="font-extrabold tabular-nums">
                      {unfinishedAttempt.totalCorrect +
                        unfinishedAttempt.totalWrong}{" "}
                      answered
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-sm leading-snug font-extrabold text-foreground sm:text-base">
                  {unfinishedAttempt.examTitle}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Pick up right where you paused.
                </p>
              </div>
            ) : latestCompletedAttempt ? (
              <Link
                href={`/exams/${latestCompletedAttempt.examId}`}
                className="flex flex-1 flex-col justify-center gap-1 rounded-md border border-border bg-muted/35 px-3 py-2.5 text-left transition-colors duration-150 hover:border-primary/40 hover:bg-muted/60"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-muted-foreground">
                  <span>Last completed</span>
                  <span className="font-extrabold text-foreground tabular-nums">
                    {formatCentiMarks(latestCompletedAttempt.finalScoreCenti)}{" "}
                    pts
                  </span>
                </div>
                <p className="line-clamp-1 text-sm leading-snug font-extrabold text-foreground">
                  {latestCompletedAttempt.examTitle}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  {latestCompletedAttempt.totalCorrect} right ·{" "}
                  {latestCompletedAttempt.totalWrong} wrong · Retake or review
                </p>
              </Link>
            ) : (
              <div className="flex flex-1 items-center gap-2.5 rounded-md border border-dashed border-border bg-muted/30 px-3 py-2.5 text-left">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground">
                  <BookOpen
                    className="size-4"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-foreground">
                    No unfinished lessons
                  </p>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Start a topic from Study Materials.
                  </p>
                </div>
              </div>
            )}

            <Button
              asChild
              variant="outline-primary"
              size="sm"
              className="mt-auto h-9 w-full text-sm font-extrabold text-accent-text hover:text-accent-text"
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

        {/* Card 2: Improve Accuracy (Interactive Weak-Topic Selector + 1-Click Practice) */}
        <Card className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-md",
                  accuracyTone.iconClass
                )}
              >
                <Target
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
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

          <CardContent className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 sm:px-4">
            <div className="flex flex-1 flex-col justify-center gap-2 text-left">
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={cn(
                        "text-2xl leading-none font-extrabold tabular-nums",
                        accuracyTone.valueClass
                      )}
                    >
                      {displayAccuracy}%
                    </span>
                    <span className="text-xs font-bold text-muted-foreground">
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

              {activeWeakTopic ? (
                <div className="flex flex-col gap-1.5">
                  {weakTopics.length > 1 && (
                    <div
                      className="flex flex-wrap items-center gap-1"
                      role="group"
                      aria-label="Weak topics to inspect"
                    >
                      {weakTopics.map((topic, index) => {
                        const isSelected =
                          topic.topicId === activeWeakTopic.topicId
                        return (
                          <button
                            key={topic.topicId}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedWeakTopicId(topic.topicId)}
                            className={cn(
                              "inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-xs font-extrabold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                              isSelected
                                ? "border-primary/40 bg-accent text-accent-text"
                                : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            <span>#{index + 1}</span>
                            <span className="tabular-nums">
                              {topic.masteryScore}%
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                        <span>Weakest topic</span>
                        <span className="tabular-nums">
                          · {activeWeakTopic.totalCorrect}/
                          {activeWeakTopic.totalAnswered}
                        </span>
                      </div>
                      <p className="truncate text-sm leading-snug font-extrabold text-foreground">
                        {activeWeakTopic.topicName}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-sm px-1.5 py-0.5 text-xs font-extrabold tabular-nums",
                          getAccuracyTone(activeWeakTopic.masteryScore)
                            .badgeClass
                        )}
                      >
                        {activeWeakTopic.masteryScore}%
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={launchingKey !== null}
                        aria-label={`Practice 10 questions on ${activeWeakTopic.topicName}`}
                        onClick={() =>
                          void handleLaunchPractice(
                            `weak_${activeWeakTopic.topicId}`,
                            {
                              topicId: activeWeakTopic.topicId,
                              maxQuestions: 10,
                              title: `${activeWeakTopic.topicName} (10 Qs)`,
                            }
                          )
                        }
                        className="h-7 px-2 text-xs font-extrabold"
                      >
                        {launchingKey === `weak_${activeWeakTopic.topicId}` ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Zap data-icon="inline-start" aria-hidden="true" />
                        )}
                        10Q
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-semibold text-muted-foreground">
                  Practice more to unlock weak-topic insights.
                </p>
              )}
            </div>

            <Button
              asChild
              size="sm"
              className="mt-auto h-9 w-full text-sm font-extrabold"
            >
              <Link href="/quick-practice">
                Start Practice
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Card 3: Learning Cycle + One-Click Instant Sprint */}
        <Card className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-muted/35 py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <RefreshCw
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <h2>Learning Cycle</h2>
              </CardTitle>
            </div>
            <CardAction className="shrink-0 self-center">
              <Badge
                variant="outline"
                className={cn(
                  "px-2 py-0.5 text-xs font-extrabold tabular-nums",
                  completedCycleCount === 3 &&
                    "border-success/30 bg-success-subtle text-success"
                )}
              >
                {completedCycleCount}/3 today
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 sm:px-4">
            <div className="flex items-center justify-between gap-1.5">
              {learningCycleSteps.map(
                ({ step, label, href, icon: Icon, iconTone, done, badge }, index) => (
                  <Fragment key={label}>
                    <Link
                      href={href}
                      className="relative flex min-h-18 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-md border border-border bg-surface-elevated px-1.5 py-2 text-center shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {done ? (
                        <span
                          aria-label="Completed today"
                          className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-sm bg-success-subtle text-success"
                        >
                          <Check className="size-3" strokeWidth={2.8} aria-hidden="true" />
                        </span>
                      ) : badge ? (
                        <span className="absolute top-1 right-1 rounded-sm bg-muted px-1 py-0.5 text-xs leading-none font-extrabold text-foreground tabular-nums">
                          {badge}
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "flex size-7 items-center justify-center rounded-md",
                          iconTone
                        )}
                      >
                        <Icon
                          className="size-3.5"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="text-xs leading-tight font-extrabold text-foreground">
                        <span className="sr-only">Step {step}: </span>
                        {label}
                      </span>
                    </Link>
                    {index < learningCycleSteps.length - 1 && (
                      <ArrowRight
                        className="size-3 shrink-0 text-muted-foreground"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    )}
                  </Fragment>
                )
              )}
            </div>

            {/* Instant Timed Sprint Launcher */}
            <div className="mt-auto flex items-center justify-between gap-2 rounded-md border border-border bg-surface-elevated px-2.5 py-1.5">
              <ToggleGroup
                type="single"
                value={String(sprintCount)}
                onValueChange={(value) => {
                  if (value) setSprintCount(Number(value))
                }}
                aria-label="Instant sprint question count"
                className="flex items-center gap-1"
              >
                {SPRINT_PRESETS.map((count) => (
                  <ToggleGroupItem
                    key={count}
                    value={String(count)}
                    size="sm"
                    className="h-7 rounded-sm px-2 text-xs font-extrabold tabular-nums text-muted-foreground hover:text-foreground data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                  >
                    {count}Q
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Button
                type="button"
                size="xs"
                disabled={launchingKey !== null}
                onClick={() =>
                  void handleLaunchPractice("instant_sprint", {
                    maxQuestions: sprintCount,
                    title: `Instant ${sprintCount}-Question Sprint`,
                  })
                }
                className="h-7 px-2.5 text-xs font-extrabold"
              >
                {launchingKey === "instant_sprint" ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Zap data-icon="inline-start" aria-hidden="true" />
                )}
                {launchingKey === "instant_sprint" ? "Starting..." : "Sprint"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Row 4: Interactive Daily Output Chart + Tabbed Leaderboard / Recent Activity */}
      <section
        className="grid grid-cols-1 gap-3 lg:grid-cols-12"
        aria-label="Activity and rankings"
      >
        {/* Daily Output Chart */}
        <Card className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BarChart2
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <h2>Daily Output</h2>
              </CardTitle>
            </div>

            <CardAction className="flex flex-wrap items-center gap-1.5 self-center">
              <ToggleGroup
                type="single"
                value={chartMetric}
                onValueChange={(value) => {
                  if (value) setChartMetric(value as "questions" | "minutes")
                }}
                aria-label="Daily output metric"
                className="rounded-md border border-border bg-muted/40 p-0.5"
              >
                <ToggleGroupItem
                  value="questions"
                  size="sm"
                  className="h-6 rounded-sm px-2 text-xs font-extrabold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                >
                  Qs
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="minutes"
                  size="sm"
                  className="h-6 rounded-sm px-2 text-xs font-extrabold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                >
                  Min
                </ToggleGroupItem>
              </ToggleGroup>

              <ToggleGroup
                type="single"
                value={outputDays}
                onValueChange={(value) => {
                  if (!value) return
                  setOutputDays(value as "7" | "14" | "30")
                  setSelectedDateIso(null)
                }}
                aria-label="Select daily output range"
                className="rounded-md border border-border bg-muted/40 p-0.5"
              >
                {(["7", "14", "30"] as const).map((days) => (
                  <ToggleGroupItem
                    key={days}
                    value={days}
                    size="sm"
                    className="h-6 rounded-sm px-2 text-xs font-extrabold tabular-nums text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {days}D
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
            {/* Live Selected-Day Inspector Bar */}
            {activePoint && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-extrabold text-foreground tabular-nums">
                  <span>
                    {activePoint.dateIso}
                    {activePointIsToday ? " · Today" : ""}
                  </span>
                  <Separator orientation="vertical" className="h-3.5 bg-border" />
                  <span className="text-accent-text">
                    {activePoint.questionsSolved} Qs
                  </span>
                  <span className="text-muted-foreground">
                    {activePoint.minutesStudied} min
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 font-bold text-muted-foreground tabular-nums">
                  {chartMetric === "questions" && (
                    <span className="inline-flex items-center gap-1.5 text-success">
                      <span
                        aria-hidden="true"
                        className="inline-block w-3 border-t-2 border-dashed border-success"
                      />
                      Goal {dailyGoal}Q
                    </span>
                  )}
                  <span>
                    {chartMetric === "questions"
                      ? `${totalWindowSolved.toLocaleString()} total · ${avgWindowSolved}/d`
                      : `${totalWindowMinutes.toLocaleString()} min total`}
                  </span>
                </div>
              </div>
            )}

            <div
              className="relative grid h-38 grid-cols-12 gap-1.5 sm:h-42 sm:gap-2"
              role="group"
              aria-label={`Daily ${chartMetric} chart for last ${outputDays} days`}
            >
              {/* Y-Axis Scale */}
              <div
                className="col-span-1 flex flex-col justify-between pb-5 text-right text-xs font-extrabold text-muted-foreground tabular-nums"
                aria-hidden="true"
              >
                <span>{maxChartScale}</span>
                <span>{Math.round(maxChartScale / 2)}</span>
                <span>0</span>
              </div>

              {/* Interactive Bars Area */}
              <div className="relative col-span-11 flex items-end gap-1 sm:gap-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between"
                >
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="bg-border" />
                </div>

                {goalLineBottomPct !== null && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-5 top-5"
                  >
                    <div
                      className="absolute inset-x-0 border-t border-dashed border-success/75"
                      style={{ bottom: `${goalLineBottomPct}%` }}
                    />
                  </div>
                )}

                <TooltipProvider delayDuration={120}>
                  {dailyOutput.map((point, index) => {
                    const value =
                      chartMetric === "questions"
                        ? point.questionsSolved
                        : point.minutesStudied
                    const isToday = index === dailyOutput.length - 1
                    const isSelected = activePoint?.dateIso === point.dateIso
                    const isPeak = peakMetricValue > 0 && value === peakMetricValue
                    const barPct =
                      value > 0
                        ? Math.max(8, Math.round((value / maxChartScale) * 100))
                        : 0
                    const showValueLabel =
                      dailyOutput.length <= 14 || isPeak || isSelected

                    return (
                      <Tooltip key={point.dateIso}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={`${point.dateIso}: ${point.questionsSolved} questions, ${point.minutesStudied} minutes`}
                            onClick={() => setSelectedDateIso(point.dateIso)}
                            className={cn(
                              "relative flex h-full min-w-0 flex-1 flex-col items-center gap-1 rounded-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                              isSelected && "bg-accent/35"
                            )}
                          >
                            <div className="flex w-full flex-1 items-end justify-center pt-5">
                              <div
                                className={cn(
                                  "relative w-full rounded-t-sm transition-colors duration-150 ease-out",
                                  dailyOutput.length <= 7
                                    ? "max-w-12"
                                    : "max-w-8",
                                  value === 0
                                    ? "h-0.5 bg-border"
                                    : isSelected || isPeak
                                      ? "bg-primary"
                                      : "bg-primary/35 hover:bg-primary/60"
                                )}
                                style={
                                  value > 0
                                    ? { height: `${barPct}%` }
                                    : undefined
                                }
                              >
                                {showValueLabel && (
                                  <span
                                    className={cn(
                                      "absolute -top-4.5 left-1/2 -translate-x-1/2 text-xs font-extrabold tabular-nums",
                                      value === 0
                                        ? "text-muted-foreground"
                                        : isSelected
                                          ? "text-accent-text"
                                          : "text-foreground"
                                    )}
                                  >
                                    {value}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={cn(
                                "flex h-4 items-center text-xs font-bold tabular-nums",
                                isSelected || isToday
                                  ? "font-extrabold text-accent-text"
                                  : "text-muted-foreground"
                              )}
                            >
                              {point.dayLabel}
                            </span>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-extrabold">{point.dateIso}</p>
                          <p className="text-xs font-semibold opacity-90">
                            {point.questionsSolved} Qs · {point.minutesStudied}{" "}
                            min studied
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

        {/* Leaderboard + Recent Activity Tabs Card */}
        <Card className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-5">
          <Tabs defaultValue="ranks" className="flex flex-1 flex-col gap-2.5">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Trophy
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  <h2>Leaderboard</h2>
                </CardTitle>
              </div>

              <CardAction className="flex items-center gap-1.5 self-center">
                <TabsList className="min-h-7 rounded-md border border-border bg-muted/45 p-0.5">
                  <TabsTrigger
                    value="ranks"
                    className="min-h-6 rounded-sm px-2 py-0.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                  >
                    Top 3
                  </TabsTrigger>
                  <TabsTrigger
                    value="recent"
                    className="min-h-6 rounded-sm px-2 py-0.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                  >
                    Recent
                  </TabsTrigger>
                </TabsList>

                <Button
                  asChild
                  variant="outline"
                  size="xs"
                  className="h-7 px-2 text-xs font-extrabold text-foreground"
                >
                  <Link href="/leaderboard">
                    Full
                    <ChevronRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col px-3.5 sm:px-4">
              <TabsContent
                value="ranks"
                className="flex flex-1 flex-col justify-between gap-2.5"
              >
                {topThree.length === 0 ? (
                  <Empty className="border-0 py-3">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-extrabold">
                        No rankings yet
                      </EmptyTitle>
                      <EmptyDescription className="text-xs font-semibold">
                        Complete a practice test or live exam to appear here.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ol className="flex flex-col">
                    {topThree.slice(0, 3).map((entry, index) => {
                      const visual = getRankVisual(index)
                      return (
                        <Fragment key={entry.userId}>
                          <li className="flex items-center gap-2.5 py-2">
                            <span
                              className={cn(
                                "w-5 shrink-0 text-xs font-extrabold tabular-nums sm:text-sm",
                                visual.numberClass
                              )}
                            >
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <Avatar className="size-8 shrink-0 rounded-md after:rounded-md">
                              <AvatarFallback
                                className={cn(
                                  "rounded-md text-xs font-extrabold",
                                  visual.avatarClass
                                )}
                              >
                                {getInitials(entry.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold text-foreground">
                                {entry.name}
                              </p>
                              <p className="text-xs font-bold text-muted-foreground tabular-nums">
                                {entry.accuracy}% acc
                                {entry.streakDays > 0
                                  ? ` · ${entry.streakDays}d`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-extrabold text-foreground tabular-nums">
                              {entry.points.toLocaleString()}
                              <span className="ml-0.5 text-xs font-bold text-muted-foreground">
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
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/20 bg-accent/65 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-foreground">
                        Your position
                      </span>
                      <span className="text-base font-extrabold text-accent-text tabular-nums">
                        #{summary.rank ?? "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      {leaderGap > 0 && (
                        <span className="hidden text-xs font-bold text-muted-foreground sm:inline">
                          {leaderGap.toLocaleString()} to top
                        </span>
                      )}
                      <span className="text-base font-extrabold text-accent-text">
                        {summary.currentUserEntry.points.toLocaleString()} pts
                      </span>
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent
                value="recent"
                className="flex flex-1 flex-col justify-between gap-2"
              >
                {recentFeed.length === 0 ? (
                  <Empty className="border-0 py-3">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-extrabold">
                        No recent activity
                      </EmptyTitle>
                      <EmptyDescription className="text-xs font-semibold">
                        Your latest exams and 1v1 battles will appear here.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {recentFeed.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          className="flex items-center gap-2.5 rounded-md border border-border bg-muted/30 px-2.5 py-2 transition-colors duration-150 hover:border-primary/40 hover:bg-muted/60"
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-md",
                              item.type === "BATTLE"
                                ? "bg-warning-subtle text-warning"
                                : "bg-accent text-accent-text"
                            )}
                          >
                            {item.type === "BATTLE" ? (
                              <Swords className="size-3.5" aria-hidden="true" />
                            ) : (
                              <History className="size-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-extrabold text-foreground sm:text-sm">
                              {item.title}
                            </p>
                            <p className="truncate text-xs font-semibold text-muted-foreground">
                              {item.detail}
                            </p>
                          </div>
                          <ChevronRight
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>
      </section>
    </div>
  )
}
