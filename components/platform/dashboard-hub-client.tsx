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
import {
  DashboardStatusBar,
  MAX_DAILY_GOAL,
  MIN_DAILY_GOAL,
} from "@/components/platform/dashboard-status-bar"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  DailyOutputPoint,
  Exam,
  LeaderboardEntry,
  Topic,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  Archive,
  ArrowRight,
  Award,
  BarChart2,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  HelpCircle,
  History,
  Layers,
  ListChecks,
  Pencil,
  RefreshCw,
  Swords,
  Target,
  Timer,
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
const EMPTY_TOPICS: Topic[] = []
const EMPTY_SUMMARY: WorkspaceSummaryData = {}

const DAILY_GOAL_STORAGE_KEY = "vittimul_daily_question_goal"
const DAILY_GOAL_EVENT = "vittimul-daily-goal-change"
const SPRINT_PRESETS = [5, 10, 25] as const
const QUICK_TEST_COUNTS = [5, 10, 15, 25] as const
const DEFAULT_DAILY_GOAL = 25

function readStoredDailyGoal(): number {
  if (typeof window === "undefined") return DEFAULT_DAILY_GOAL
  try {
    const raw = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY))
    return Number.isFinite(raw) &&
      raw >= MIN_DAILY_GOAL &&
      raw <= MAX_DAILY_GOAL
      ? Math.round(raw)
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
  const {
    categories,
    selectedCode: selectedTrack,
    activeCategory,
    setSelectedCode,
  } = useWorkspaceCategory()

  const dailyGoal = useSyncExternalStore(
    subscribeDailyGoal,
    readStoredDailyGoal,
    () => DEFAULT_DAILY_GOAL
  )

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
  const [trackPopoverOpen, setTrackPopoverOpen] = useState(false)
  const [guidePopoverOpen, setGuidePopoverOpen] = useState(false)
  const [quickTestOpen, setQuickTestOpen] = useState(false)
  const [quickTestMode, setQuickTestMode] = useState<
    "MIXED" | "WEAKEST" | "TOPIC"
  >("MIXED")
  const [quickTestTopicId, setQuickTestTopicId] = useState<string>("")
  const [quickTestCount, setQuickTestCount] = useState<number>(10)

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
      const res = await api.get<{
        topics?: Topic[]
        topicMastery: TopicMastery[]
      }>("/curriculum", { signal })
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
  const availableTopics = curriculumQuery.data?.topics ?? EMPTY_TOPICS
  const dueCount = reviewsQuery.data?.dueCount ?? 0
  const summary = summaryQuery.data ?? EMPTY_SUMMARY

  const loading =
    (attemptsQuery.isPending && !attemptsQuery.data) ||
    (reviewsQuery.isPending && !reviewsQuery.data) ||
    (curriculumQuery.isPending && !curriculumQuery.data) ||
    (summaryQuery.isPending && !summaryQuery.data)
  const hasLoadError =
    attemptsQuery.isError ||
    summaryQuery.isError ||
    reviewsQuery.isError ||
    curriculumQuery.isError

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

  const inProgressExamIds = useMemo(() => {
    const ids = new Set<string>()
    for (const attempt of attempts) {
      if (attempt.status === "IN_PROGRESS" && attempt.examId) {
        ids.add(attempt.examId)
      }
    }
    return ids
  }, [attempts])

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
        className="flex flex-col gap-4"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading your learning workspace…</span>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-10 w-32 rounded-md" />
            <Skeleton className="h-10 w-40 rounded-md" />
            <Skeleton className="h-10 w-24 rounded-md" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-10 w-28 rounded-md" />
            <Skeleton className="h-10 w-24 rounded-md" />
            <Skeleton className="h-10 w-36 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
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
  const todayMinutes = latestPoint?.minutesStudied ?? 0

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
      ? Math.min(
          95,
          Math.max(12, Math.round((dailyGoal / maxChartScale) * 100))
        )
      : null

  const topThree = summary.topLeaderboard ?? []
  const displayXp = summary.xp ?? 0
  const streakDays =
    summary.streakDays ?? summary.currentUserEntry?.streakDays ?? 0
  const liveExamCount = summary.liveExamCount ?? 0
  const displayAccuracy =
    metrics.totalAttempts > 0 ? metrics.accuracy : (summary.accuracy ?? 0)
  const accuracyTone =
    metrics.answered > 0 || displayAccuracy > 0
      ? getAccuracyTone(displayAccuracy)
      : {
          label: "Start learning",
          iconClass: "bg-accent text-accent-text",
          badgeClass: "border border-border bg-muted text-muted-foreground",
          valueClass: "text-muted-foreground",
          barClass: "bg-primary",
        }
  const hasDueReviews = dueCount > 0

  const practicedToday = todaySolved > 0

  const learningCycleSteps = [
    {
      step: "1",
      label: "Practice",
      hint: "Solve MCQs daily to build speed and confidence.",
      href: "/quick-practice",
      icon: Pencil,
      iconTone: "bg-accent text-accent-text",
      done: practicedToday,
      badge: practicedToday ? `${todaySolved}Q` : undefined,
    },
    {
      step: "2",
      label: "Check mistakes",
      hint: "Review wrong answers so you don't repeat them.",
      href: "/practice?mode=MISTAKES",
      icon: ListChecks,
      iconTone: "bg-warning-subtle text-warning",
      done: practicedToday && metrics.wrong === 0,
      badge: metrics.wrong > 0 ? `${metrics.wrong}` : undefined,
    },
    {
      step: "3",
      label: "Review again",
      hint: "Spaced review resurfaces cards right before you forget.",
      href: "/practice",
      icon: RefreshCw,
      iconTone: "bg-success-subtle text-success",
      done: practicedToday && !hasDueReviews,
      badge: hasDueReviews ? `${dueCount}` : undefined,
    },
  ]

  const completedCycleCount = learningCycleSteps.filter((s) => s.done).length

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
    : "Your learning dashboard"
  const dashboardSubtitle =
    activeCategory?.code.toUpperCase() === "BCS"
      ? "বাংলাদেশ সিভিল সার্ভিস পরীক্ষার প্রস্তুতি"
      : activeCategory?.description || "আজকের পড়া, অনুশীলন ও অগ্রগতি—সব এক জায়গায়"

  const leaderGap =
    topThree[0] &&
    summary.currentUserEntry &&
    topThree[0].points > summary.currentUserEntry.points
      ? topThree[0].points - summary.currentUserEntry.points
      : 0

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {hasLoadError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold">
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
                void curriculumQuery.refetch()
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Single-Row Clean Student Command & Status Strip (no bulky heading block) */}
      <h1 className="sr-only">{dashboardTitle}</h1>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* 1. Quick Test Builder Modal Trigger */}
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setQuickTestMode(activeWeakTopic ? "WEAKEST" : "MIXED")
              if (!quickTestTopicId && availableTopics[0]) {
                setQuickTestTopicId(availableTopics[0].id)
              }
              setQuickTestOpen(true)
            }}
            className="h-10 rounded-md px-3.5 text-sm font-extrabold shadow-2xs"
          >
            <Zap data-icon="inline-start" aria-hidden="true" />
            Quick Test
          </Button>

          {/* 2. Compact Interactive Track Info & Quick Switcher Popover */}
          <Popover open={trackPopoverOpen} onOpenChange={setTrackPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="View or switch study track"
                className="h-10 gap-2 rounded-md border-border bg-surface-elevated pr-3 pl-2.5 text-sm font-extrabold text-foreground shadow-2xs hover:border-primary/40 hover:bg-muted/40"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-category-badge-bg text-category-badge-fg">
                  {activeCategory ? (
                    <CategoryBrandIcon
                      iconKey={activeCategory.brandIcon}
                      className="size-3.5"
                    />
                  ) : (
                    <GraduationCap className="size-3.5" aria-hidden="true" />
                  )}
                </span>
                <span className="max-w-44 truncate">
                  {activeCategory ? activeCategory.name : "All Tracks"}
                </span>
                <ChevronDown
                  data-icon="inline-end"
                  className="opacity-70"
                  aria-hidden="true"
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-84 gap-3 p-4 sm:w-96">
              <PopoverHeader className="gap-1">
                <div className="flex items-center justify-between gap-2">
                  <PopoverTitle className="font-display text-base font-extrabold text-foreground">
                    {dashboardTitle}
                  </PopoverTitle>
                  {activeCategory && (
                    <Badge className="rounded-sm border border-category-badge-bg/25 bg-category-badge-subtle px-2 py-0.5 text-xs font-extrabold text-category-badge-subtle-fg">
                      {activeCategory.code}
                    </Badge>
                  )}
                </div>
                <PopoverDescription className="text-sm font-medium">
                  {dashboardSubtitle}
                </PopoverDescription>
              </PopoverHeader>

              {categories.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                    Switch Track
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant={selectedTrack === "ALL" ? "default" : "outline"}
                      size="xs"
                      className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                      onClick={() => {
                        setSelectedCode("ALL")
                        setTrackPopoverOpen(false)
                      }}
                    >
                      All Tracks
                    </Button>
                    {categories.map((cat) => (
                      <Button
                        key={cat.id}
                        type="button"
                        variant={
                          activeCategory?.id === cat.id ? "default" : "outline"
                        }
                        size="xs"
                        className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                        onClick={() => {
                          setSelectedCode(cat.code)
                          setTrackPopoverOpen(false)
                        }}
                      >
                        {cat.name}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <Separator />

              <div className="grid grid-cols-3 gap-2">
                <Link
                  href="/study-materials"
                  onClick={() => setTrackPopoverOpen(false)}
                  className="flex flex-col items-center gap-1.5 rounded-md border border-border bg-muted/30 p-2.5 text-center transition-colors hover:border-primary/40 hover:bg-muted/60"
                >
                  <BookOpen
                    className="size-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-extrabold text-foreground">
                    Materials
                  </span>
                </Link>
                <Link
                  href="/exams"
                  onClick={() => setTrackPopoverOpen(false)}
                  className="flex flex-col items-center gap-1.5 rounded-md border border-border bg-muted/30 p-2.5 text-center transition-colors hover:border-primary/40 hover:bg-muted/60"
                >
                  <Timer
                    className="size-4 text-destructive-text"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-extrabold text-foreground">
                    Live Exams
                  </span>
                </Link>
                <Link
                  href="/archive"
                  onClick={() => setTrackPopoverOpen(false)}
                  className="flex flex-col items-center gap-1.5 rounded-md border border-border bg-muted/30 p-2.5 text-center transition-colors hover:border-primary/40 hover:bg-muted/60"
                >
                  <Archive
                    className="size-4 text-warning"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-extrabold text-foreground">
                    Archive
                  </span>
                </Link>
              </div>
            </PopoverContent>
          </Popover>

          {/* 3. Friendly 3-Step Study Guide Popover */}
          <Popover open={guidePopoverOpen} onOpenChange={setGuidePopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="How your dashboard works"
                className="h-10 rounded-md border-border bg-surface-elevated px-3 text-sm font-extrabold text-muted-foreground shadow-2xs hover:border-primary/40 hover:bg-muted/40 hover:text-foreground"
              >
                <HelpCircle data-icon="inline-start" aria-hidden="true" />
                <span>Guide</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-84 gap-3 p-4 sm:w-96">
              <PopoverHeader className="gap-1">
                <PopoverTitle className="font-display text-base font-extrabold text-foreground">
                  3 Steps to Score Higher
                </PopoverTitle>
                <PopoverDescription className="text-sm font-medium">
                  Follow this simple loop every day — everything on your
                  dashboard updates automatically.
                </PopoverDescription>
              </PopoverHeader>

              <ol className="flex flex-col gap-2.5">
                <li className="flex items-start gap-2.5 rounded-md border border-border bg-muted/25 p-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-foreground">
                      Clear Due Reviews First
                    </p>
                    <p className="text-xs font-medium text-muted-foreground">
                      Review scheduled cards before you forget them to lock
                      answers into long-term memory.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-md border border-border bg-muted/25 p-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-warning-subtle text-xs font-extrabold text-warning tabular-nums">
                    2
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-foreground">
                      Practice Weak Topics (Under 70%)
                    </p>
                    <p className="text-xs font-medium text-muted-foreground">
                      Use the 10Q button on your weakest chapter or launch a
                      Quick Test anytime.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-md border border-border bg-muted/25 p-2.5">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-success-subtle text-xs font-extrabold text-success tabular-nums">
                    3
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-foreground">
                      Hit Your Daily Goal &amp; Live Exams
                    </p>
                    <p className="text-xs font-medium text-muted-foreground">
                      Click Streak, Live, or Goal pills anytime to adjust your
                      target or join an exam.
                    </p>
                  </div>
                </li>
              </ol>

              <Button
                asChild
                size="sm"
                className="h-10 w-full rounded-md text-sm font-extrabold"
              >
                <Link
                  href={hasDueReviews ? "/practice" : "/quick-practice"}
                  onClick={() => setGuidePopoverOpen(false)}
                >
                  {hasDueReviews
                    ? `Start ${dueCount} Due Reviews`
                    : "Start Quick Practice"}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </PopoverContent>
          </Popover>
        </div>

        {/* Interactive Student Status Cockpit: Streak | Live Exams | Daily Goal */}
        <DashboardStatusBar
          streakDays={streakDays}
          liveExamCount={liveExamCount}
          todaySolved={todaySolved}
          todayMinutes={todayMinutes}
          dailyGoal={dailyGoal}
          dailyOutput={dailyOutput}
          selectedTrack={selectedTrack}
          inProgressExamIds={inProgressExamIds}
          launchingKey={launchingKey}
          onUpdateGoal={persistDailyGoal}
          onLaunchPractice={handleLaunchPractice}
        />
      </div>

      {/* Row 1: Clean Today's Priority Action Strip */}
      <section
        aria-label="Today's priority"
        className={cn(
          "flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated px-4 py-4 shadow-2xs sm:px-5 xl:flex-row xl:items-center xl:gap-5",
          hasDueReviews
            ? "border-l-4 border-l-warning"
            : "border-l-4 border-l-success"
        )}
      >
        <div className="flex min-w-0 items-center gap-3 xl:shrink-0">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-md",
              hasDueReviews
                ? "bg-warning-subtle text-warning"
                : "bg-success-subtle text-success"
            )}
          >
            <CalendarCheck
              className="size-5"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </span>
          <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
            Today&apos;s Priority
          </h2>
        </div>

        <Separator
          orientation="vertical"
          className="hidden h-8 bg-border xl:block"
        />

        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-extrabold text-foreground sm:text-lg">
            {reviewsQuery.isError ? (
              "Review status unavailable."
            ) : hasDueReviews ? (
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
          <p className="mt-0.5 text-sm leading-relaxed font-medium text-muted-foreground sm:text-base">
            {hasDueReviews
              ? "Review now to strengthen long-term memory."
              : "Keep your streak sharp with a quick practice sprint."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center xl:shrink-0">
          <Button
            asChild
            size="sm"
            className="h-11 w-full rounded-md px-4 text-sm font-extrabold sm:w-auto sm:text-base"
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
            className="h-11 w-full rounded-md border-border px-4 text-sm font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/50 sm:w-auto sm:text-base"
          >
            <Link href="/quick-practice">
              Quick Practice
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Row 2: 4 Clean Bold KPI Tiles */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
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
              className="group flex min-w-0 items-center gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
            >
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-md",
                  iconClass
                )}
              >
                <Icon
                  className="size-5.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-sm font-bold text-muted-foreground sm:text-base">
                    {label}
                  </h2>
                  {meta && (
                    <span
                      className={cn(
                        "hidden shrink-0 rounded-sm px-2 py-0.5 text-xs leading-none font-extrabold tabular-nums sm:inline-flex",
                        metaClass
                      )}
                    >
                      {meta}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-1.5">
                  <div className="flex items-baseline gap-1.5">
                    <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
                      {value}
                    </p>
                    {unit && (
                      <span className="text-sm font-bold text-muted-foreground">
                        {unit}
                      </span>
                    )}
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground opacity-60 transition-opacity duration-150 group-hover:text-foreground group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </Link>
          )
        )}
      </section>

      {/* Row 3: 3 Clean Interactive Student Action Cards */}
      <section
        aria-label="Learning overview"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {/* Card 1: Continue Learning */}
        <Card className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs sm:py-5">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BookOpen
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                <h2>Continue Learning</h2>
              </CardTitle>
            </div>
            {unfinishedAttempt ? (
              <CardAction className="shrink-0 self-center">
                <Badge className="rounded-sm border border-primary/25 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text">
                  In progress
                </Badge>
              </CardAction>
            ) : metrics.totalAttempts > 0 ? (
              <CardAction className="shrink-0 self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold tabular-nums"
                >
                  {metrics.totalAttempts} done
                </Badge>
              </CardAction>
            ) : null}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-3.5 px-4 sm:px-5">
            {unfinishedAttempt ? (
              <div className="flex flex-1 flex-col justify-center gap-1.5 rounded-md border border-primary/20 bg-accent/35 px-4 py-3.5 text-left">
                <div className="flex items-center justify-between gap-2 text-sm font-bold text-accent-text">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden="true" />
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
                <p className="line-clamp-2 font-display text-lg leading-snug font-extrabold text-foreground sm:text-xl">
                  {unfinishedAttempt.examTitle}
                </p>
                <p className="text-sm leading-relaxed font-medium text-muted-foreground sm:text-base">
                  Pick up right where you paused.
                </p>
              </div>
            ) : latestCompletedAttempt ? (
              <Link
                href={`/exams/${latestCompletedAttempt.examId}`}
                className="flex flex-1 flex-col justify-center gap-1.5 rounded-md border border-border bg-muted/30 px-4 py-3.5 text-left transition-colors duration-150 hover:border-primary/40 hover:bg-muted/55"
              >
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-muted-foreground">
                  <span>Last completed</span>
                  <span className="font-extrabold text-foreground tabular-nums">
                    {formatCentiMarks(latestCompletedAttempt.finalScoreCenti)}{" "}
                    pts
                  </span>
                </div>
                <p className="line-clamp-2 font-display text-lg leading-snug font-extrabold text-foreground">
                  {latestCompletedAttempt.examTitle}
                </p>
                <p className="text-sm font-semibold text-muted-foreground">
                  {latestCompletedAttempt.totalCorrect} right ·{" "}
                  {latestCompletedAttempt.totalWrong} wrong · Retake or review
                </p>
              </Link>
            ) : (
              <div className="flex flex-1 items-center gap-3 rounded-md border border-dashed border-border bg-muted/25 px-4 py-3.5 text-left">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground">
                  <BookOpen
                    className="size-5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-foreground">
                    No unfinished lessons
                  </p>
                  <p className="text-sm font-medium text-muted-foreground">
                    Start a topic from Study Materials.
                  </p>
                </div>
              </div>
            )}

            <Button
              asChild
              variant="outline-primary"
              size="sm"
              className="mt-auto h-11 w-full rounded-md text-base font-extrabold text-accent-text hover:text-accent-text"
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
        <Card className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs sm:py-5">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md",
                  accuracyTone.iconClass
                )}
              >
                <Target
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                <h2>Improve Accuracy</h2>
              </CardTitle>
            </div>
            <CardAction className="shrink-0 self-center">
              <Badge
                className={cn(
                  "rounded-sm px-2.5 py-0.5 text-xs font-extrabold",
                  accuracyTone.badgeClass
                )}
              >
                {accuracyTone.label}
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-3.5 px-4 sm:px-5">
            <div className="flex flex-1 flex-col justify-center gap-3 text-left">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={cn(
                        "font-display text-3xl leading-none font-extrabold tabular-nums sm:text-4xl",
                        accuracyTone.valueClass
                      )}
                    >
                      {displayAccuracy}%
                    </span>
                    <span className="text-sm font-bold text-muted-foreground">
                      accuracy
                    </span>
                  </div>
                  <span className="text-sm font-bold text-muted-foreground tabular-nums">
                    Target 70%
                  </span>
                </div>
                <Progress
                  value={displayAccuracy}
                  label="Current accuracy"
                  className="h-2"
                  indicatorClassName={accuracyTone.barClass}
                />
              </div>

              {activeWeakTopic ? (
                <div className="flex flex-col gap-2">
                  {weakTopics.length > 1 && (
                    <TooltipProvider delayDuration={150}>
                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        role="group"
                        aria-label="Weak topics to inspect"
                      >
                        {weakTopics.map((topic, index) => {
                          const isSelected =
                            topic.topicId === activeWeakTopic.topicId
                          return (
                            <Tooltip key={topic.topicId}>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={() =>
                                    setSelectedWeakTopicId(topic.topicId)
                                  }
                                  className={cn(
                                    "inline-flex h-7 items-center gap-1 rounded-sm border px-2.5 text-xs font-extrabold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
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
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs font-bold">
                                  {topic.topicName} ({topic.masteryScore}%)
                                </p>
                              </TooltipContent>
                            </Tooltip>
                          )
                        })}
                      </div>
                    </TooltipProvider>
                  )}

                  <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground sm:text-sm">
                        <span>Weakest topic</span>
                        <span className="tabular-nums">
                          · {activeWeakTopic.totalCorrect}/
                          {activeWeakTopic.totalAnswered}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 font-display text-base leading-snug font-extrabold text-foreground sm:text-lg">
                        {activeWeakTopic.topicName}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          "rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums",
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
                        className="h-8 rounded-md px-2.5 text-xs font-extrabold sm:text-sm"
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
                <p className="text-sm font-semibold text-muted-foreground">
                  Practice more to unlock weak-topic insights.
                </p>
              )}
            </div>

            <Button
              asChild
              size="sm"
              className="mt-auto h-11 w-full rounded-md text-base font-extrabold"
            >
              <Link href="/quick-practice">
                Start Practice
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Card 3: Learning Cycle + One-Click Instant Sprint */}
        <Card className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs sm:py-5">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <RefreshCw
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                <h2>Learning Cycle</h2>
              </CardTitle>
            </div>
            <CardAction className="shrink-0 self-center">
              <Badge
                variant="outline"
                className={cn(
                  "rounded-sm px-2.5 py-0.5 text-xs font-extrabold tabular-nums",
                  completedCycleCount === 3
                    ? "border-success/30 bg-success-subtle text-success"
                    : "border-border bg-muted/35 text-muted-foreground"
                )}
              >
                {completedCycleCount === 3
                  ? "All done!"
                  : `${completedCycleCount}/3 today`}
              </Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-3.5 px-4 sm:px-5">
            <TooltipProvider delayDuration={180}>
              <div className="flex items-center justify-between gap-2">
                {learningCycleSteps.map(
                  (
                    { step, label, hint, href, icon: Icon, iconTone, done, badge },
                    index
                  ) => (
                    <Fragment key={label}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link
                            href={href}
                            className="relative flex min-h-24 min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-md border border-border bg-muted/25 px-2 py-3 text-center transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            {done ? (
                              <span
                                aria-label="Completed today"
                                className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-sm bg-success-subtle text-success"
                              >
                                <Check
                                  className="size-3.5"
                                  strokeWidth={2.8}
                                  aria-hidden="true"
                                />
                              </span>
                            ) : badge ? (
                              <span className="absolute top-1.5 right-1.5 rounded-sm bg-surface-elevated px-1.5 py-0.5 text-xs leading-none font-extrabold text-foreground tabular-nums shadow-2xs">
                                {badge}
                              </span>
                            ) : null}
                            <span
                              className={cn(
                                "flex size-9 items-center justify-center rounded-md",
                                iconTone
                              )}
                            >
                              <Icon
                                className="size-4.5"
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            </span>
                            <span className="text-sm leading-tight font-extrabold text-foreground">
                              <span className="sr-only">Step {step}: </span>
                              {label}
                            </span>
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="text-xs font-bold">{hint}</p>
                        </TooltipContent>
                      </Tooltip>
                      {index < learningCycleSteps.length - 1 && (
                        <ArrowRight
                          className="size-3.5 shrink-0 text-muted-foreground"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                    </Fragment>
                  )
                )}
              </div>
            </TooltipProvider>

            {/* Instant Timed Sprint Launcher */}
            <div className="mt-auto flex h-11 items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5">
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
                    className="h-8 rounded-sm px-2.5 text-sm font-extrabold text-muted-foreground tabular-nums hover:text-foreground data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                  >
                    {count}Q
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Button
                type="button"
                size="sm"
                disabled={launchingKey !== null}
                onClick={() =>
                  void handleLaunchPractice("instant_sprint", {
                    maxQuestions: sprintCount,
                    title: `Instant ${sprintCount}-Question Sprint`,
                  })
                }
                className="h-8 rounded-md px-3.5 text-sm font-extrabold"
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
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        aria-label="Activity and rankings"
      >
        {/* Daily Output Chart */}
        <Card className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs sm:py-5 lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BarChart2
                  className="size-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                <h2>Daily Output</h2>
              </CardTitle>
            </div>

            <CardAction className="flex flex-wrap items-center gap-2 self-center">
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
                  className="h-7 rounded-sm px-2.5 text-xs font-extrabold text-muted-foreground sm:text-sm data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                >
                  Qs
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="minutes"
                  size="sm"
                  className="h-7 rounded-sm px-2.5 text-xs font-extrabold text-muted-foreground sm:text-sm data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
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
                    className="h-7 rounded-sm px-2.5 text-xs font-extrabold text-muted-foreground tabular-nums sm:text-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {days}D
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
            {/* Live Selected-Day Inspector Bar */}
            {activePoint && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-border bg-muted/30 px-3.5 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2.5 font-extrabold text-foreground tabular-nums">
                  <span>
                    {activePoint.dateIso}
                    {activePointIsToday ? " · Today" : ""}
                  </span>
                  <Separator
                    orientation="vertical"
                    className="h-4 bg-border"
                  />
                  <span className="text-accent-text">
                    {activePoint.questionsSolved} Qs
                  </span>
                  <span className="font-bold text-muted-foreground">
                    {activePoint.minutesStudied} min
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-semibold text-muted-foreground tabular-nums">
                  {chartMetric === "questions" && (
                    <span className="inline-flex items-center gap-1.5 font-bold text-success">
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
              className="relative grid h-44 grid-cols-12 gap-1.5 sm:h-48 sm:gap-2"
              role="group"
              aria-label={`Daily ${chartMetric} chart for last ${outputDays} days`}
            >
              {/* Y-Axis Scale */}
              <div
                className="col-span-1 flex flex-col justify-between pb-6 text-right text-xs font-extrabold text-muted-foreground tabular-nums sm:text-sm"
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
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
                >
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="bg-border" />
                </div>

                {goalLineBottomPct !== null && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-6 bottom-6"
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
                    const isPeak =
                      peakMetricValue > 0 && value === peakMetricValue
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
                              "relative flex h-full min-w-0 flex-1 flex-col items-center gap-1.5 rounded-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              isSelected && "bg-accent/35"
                            )}
                          >
                            <div className="flex w-full flex-1 items-end justify-center pt-6">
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
                                      "absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-extrabold tabular-nums sm:text-sm",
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
                                "flex h-4.5 items-center text-xs font-bold tabular-nums sm:text-sm",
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
                          <p className="text-sm font-extrabold">
                            {point.dateIso}
                          </p>
                          <p className="text-xs font-bold opacity-90">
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
        <Card className="flex flex-col justify-between gap-3.5 rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs sm:py-5 lg:col-span-5">
          <Tabs defaultValue="ranks" className="flex flex-1 flex-col gap-3">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Trophy
                    className="size-4.5"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  <h2>Leaderboard</h2>
                </CardTitle>
              </div>

              <CardAction className="flex items-center gap-2 self-center">
                <TabsList className="min-h-8 rounded-md border border-border bg-muted/45 p-0.5">
                  <TabsTrigger
                    value="ranks"
                    className="min-h-7 rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                  >
                    Top 3
                  </TabsTrigger>
                  <TabsTrigger
                    value="recent"
                    className="min-h-7 rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                  >
                    Recent
                  </TabsTrigger>
                </TabsList>

                <Button
                  asChild
                  variant="outline"
                  size="xs"
                  className="h-8 rounded-md px-2.5 text-xs font-extrabold text-foreground sm:text-sm"
                >
                  <Link href="/leaderboard">
                    Full
                    <ChevronRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col px-4 sm:px-5">
              <TabsContent
                value="ranks"
                className="flex flex-1 flex-col justify-between gap-3"
              >
                {topThree.length === 0 ? (
                  <Empty className="border-0 py-4">
                    <EmptyHeader>
                      <EmptyTitle className="text-base font-extrabold">
                        No rankings yet
                      </EmptyTitle>
                      <EmptyDescription className="text-sm font-medium">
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
                          <li className="flex items-center gap-3 py-2.5">
                            <span
                              className={cn(
                                "w-6 shrink-0 text-sm font-extrabold tabular-nums sm:text-base",
                                visual.numberClass
                              )}
                            >
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <Avatar className="size-10 shrink-0 rounded-md after:rounded-md">
                              <AvatarFallback
                                className={cn(
                                  "rounded-md text-sm font-extrabold",
                                  visual.avatarClass
                                )}
                              >
                                {getInitials(entry.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-base font-extrabold text-foreground">
                                {entry.name}
                              </p>
                              <p className="text-sm font-semibold text-muted-foreground tabular-nums">
                                {entry.accuracy}% acc
                                {entry.streakDays > 0
                                  ? ` · ${entry.streakDays}d`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 text-base font-extrabold text-foreground tabular-nums sm:text-lg">
                              {entry.points.toLocaleString()}
                              <span className="ml-1 text-xs font-bold text-muted-foreground sm:text-sm">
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
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/20 bg-accent/60 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-foreground sm:text-base">
                        Your position
                      </span>
                      <span className="text-base font-extrabold text-accent-text tabular-nums sm:text-lg">
                        #{summary.rank ?? "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      {leaderGap > 0 && (
                        <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">
                          {leaderGap.toLocaleString()} to top
                        </span>
                      )}
                      <span className="text-base font-extrabold text-accent-text sm:text-lg">
                        {summary.currentUserEntry.points.toLocaleString()} pts
                      </span>
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent
                value="recent"
                className="flex flex-1 flex-col justify-between gap-2.5"
              >
                {recentFeed.length === 0 ? (
                  <Empty className="border-0 py-4">
                    <EmptyHeader>
                      <EmptyTitle className="text-base font-extrabold">
                        No recent activity
                      </EmptyTitle>
                      <EmptyDescription className="text-sm font-medium">
                        Your latest exams and 1v1 battles will appear here.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {recentFeed.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          className="flex items-center gap-3 rounded-md border border-border bg-muted/25 px-3 py-2.5 transition-colors duration-150 hover:border-primary/40 hover:bg-muted/55"
                        >
                          <span
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-md",
                              item.type === "BATTLE"
                                ? "bg-warning-subtle text-warning"
                                : "bg-accent text-accent-text"
                            )}
                          >
                            {item.type === "BATTLE" ? (
                              <Swords className="size-4" aria-hidden="true" />
                            ) : (
                              <History className="size-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                              {item.title}
                            </p>
                            <p className="truncate text-sm font-medium text-muted-foreground">
                              {item.detail}
                            </p>
                          </div>
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground"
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
      {/* Quick Custom Test Builder Modal */}
      <Dialog open={quickTestOpen} onOpenChange={setQuickTestOpen}>
        <DialogContent className="max-w-md rounded-lg border border-border bg-surface-elevated p-5">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight text-foreground">
              Start a Quick Practice Test
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-muted-foreground">
              Pick what you want to practice and how many questions — jump right
              in.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-1">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                Practice Focus
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setQuickTestMode("MIXED")}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors",
                    quickTestMode === "MIXED"
                      ? "border-primary/45 bg-accent/60 text-foreground"
                      : "border-border bg-muted/25 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                >
                  <span className="text-sm font-extrabold">Smart Mix</span>
                  <span className="text-xs font-medium opacity-80">
                    All topics
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!activeWeakTopic}
                  onClick={() => setQuickTestMode("WEAKEST")}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors disabled:opacity-45",
                    quickTestMode === "WEAKEST"
                      ? "border-primary/45 bg-accent/60 text-foreground"
                      : "border-border bg-muted/25 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                >
                  <span className="text-sm font-extrabold">Weak Area</span>
                  <span className="truncate text-xs font-medium opacity-80">
                    {activeWeakTopic
                      ? `${activeWeakTopic.masteryScore}% acc`
                      : "None yet"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={availableTopics.length === 0}
                  onClick={() => setQuickTestMode("TOPIC")}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors disabled:opacity-45",
                    quickTestMode === "TOPIC"
                      ? "border-primary/45 bg-accent/60 text-foreground"
                      : "border-border bg-muted/25 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                >
                  <span className="text-sm font-extrabold">By Topic</span>
                  <span className="text-xs font-medium opacity-80">
                    Pick chapter
                  </span>
                </button>
              </div>

              {quickTestMode === "WEAKEST" && activeWeakTopic && (
                <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm font-bold text-foreground">
                  Target: {activeWeakTopic.topicName} (
                  {activeWeakTopic.masteryScore}%)
                </p>
              )}

              {quickTestMode === "TOPIC" && availableTopics.length > 0 && (
                <Select
                  value={quickTestTopicId || availableTopics[0]?.id}
                  onValueChange={setQuickTestTopicId}
                >
                  <SelectTrigger
                    aria-label="Choose practice topic"
                    className="h-11 w-full rounded-md border-border bg-background px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="Choose a chapter..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {availableTopics.map((topic) => (
                        <SelectItem key={topic.id} value={topic.id}>
                          {topic.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                Number of Questions
              </span>
              <ToggleGroup
                type="single"
                value={String(quickTestCount)}
                onValueChange={(value) => {
                  if (value) setQuickTestCount(Number(value))
                }}
                aria-label="Quick test question count"
                className="grid grid-cols-4 gap-2"
              >
                {QUICK_TEST_COUNTS.map((count) => (
                  <ToggleGroupItem
                    key={count}
                    value={String(count)}
                    size="sm"
                    className="h-10 rounded-md border border-border bg-muted/30 text-sm font-extrabold text-muted-foreground tabular-nums hover:text-foreground data-[state=on]:border-primary/45 data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                  >
                    {count} Qs
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuickTestOpen(false)}
              className="h-10 rounded-md px-4 text-sm font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={launchingKey !== null}
              onClick={() => {
                const chosenTopic =
                  quickTestMode === "WEAKEST" && activeWeakTopic
                    ? {
                        id: activeWeakTopic.topicId,
                        name: activeWeakTopic.topicName,
                      }
                    : quickTestMode === "TOPIC"
                      ? availableTopics.find(
                          (t) => t.id === (quickTestTopicId || availableTopics[0]?.id)
                        )
                      : undefined
                setQuickTestOpen(false)
                void handleLaunchPractice("modal_quick_test", {
                  topicId: chosenTopic?.id,
                  maxQuestions: quickTestCount,
                  title: chosenTopic
                    ? `${chosenTopic.name} (${quickTestCount} Qs)`
                    : `Quick Practice (${quickTestCount} Qs)`,
                })
              }}
              className="h-10 rounded-md px-5 text-sm font-extrabold"
            >
              {launchingKey === "modal_quick_test" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Zap data-icon="inline-start" aria-hidden="true" />
              )}
              Start Test Now
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
