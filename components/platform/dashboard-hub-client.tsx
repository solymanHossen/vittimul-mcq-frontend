"use client"

import { Fragment, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  ConfusionGroup,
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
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
  ChevronRight,
  Clock,
  Crosshair,
  Flame,
  GraduationCap,
  Layers,
  ListChecks,
  Pencil,
  RefreshCw,
  Search,
  Target,
  Trophy,
  X,
} from "lucide-react"

interface AttemptSummary {
  id: string
  examId?: string
  examTitle: string
  status?: string
  finalScoreCenti: number
  whatIfNoGuessScoreCenti: number
  secondThoughtLossCenti: number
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
  accuracy?: number
  rank?: number
  liveExamCount?: number
  totalQuestions?: number
  dailyOutput?: DailyOutputPoint[]
  topLeaderboard?: LeaderboardEntry[]
  currentUserEntry?: LeaderboardEntry
  recentActivities?: RecentActivityItem[]
}

const EMPTY_EXAMS: Exam[] = []
const EMPTY_ATTEMPTS: AttemptSummary[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_CONFUSION: ConfusionGroup[] = []
const EMPTY_SUMMARY: WorkspaceSummaryData = {}

const LEARNING_CYCLE_STEPS = [
  { label: "Practice", href: "/quick-practice", icon: Pencil },
  { label: "Check mistakes", href: "/practice?mode=MISTAKES", icon: ListChecks },
  { label: "Review again", href: "/practice", icon: RefreshCw },
] as const

export function DashboardHubClient() {
  const router = useRouter()
  const {
    categories: dbCategories,
    selectedCode: globalCategoryCode,
    activeCategory,
    setSelectedCode: setGlobalCategoryCode,
    getCategoryForExam,
  } = useWorkspaceCategory()
  const [creatingMode, setCreatingMode] = useState<string | null>(null)
  const [outputDays, setOutputDays] = useState<"7" | "14" | "30">("7")
  const selectedTrack = globalCategoryCode
  const setSelectedTrack = setGlobalCategoryCode
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)
  const [examPage, setExamPage] = useResettablePage(
    `${selectedTrack}::${debouncedSearch}`
  )

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({
      category: selectedTrack,
      q: debouncedSearch,
      page: examPage,
      pageSize: 6,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedTrack !== "ALL") params.set("track", selectedTrack)
      if (debouncedSearch) params.set("q", debouncedSearch)
      params.set("page", String(examPage))
      params.set("pageSize", "6")
      const res = await api.get<{
        exams: Exam[]
        pagination?: PaginationMeta
      }>(`/exams?${params.toString()}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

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
        topicMastery: TopicMastery[]
        confusionGroups: ConfusionGroup[]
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

  const exams = examsQuery.data?.exams ?? EMPTY_EXAMS
  const examPagination = examsQuery.data?.pagination ?? null
  const attempts = attemptsQuery.data ?? EMPTY_ATTEMPTS
  const mastery = curriculumQuery.data?.topicMastery ?? EMPTY_MASTERY
  const confusionGroups =
    curriculumQuery.data?.confusionGroups ?? EMPTY_CONFUSION
  const dueCount = reviewsQuery.data?.dueCount ?? 0
  const summary = summaryQuery.data ?? EMPTY_SUMMARY

  const loading =
    (examsQuery.isPending && !examsQuery.data) ||
    (attemptsQuery.isPending && !attemptsQuery.data)
  const filteringExams = examsQuery.isFetching && examsQuery.isPlaceholderData
  const hasLoadError = examsQuery.isError || attemptsQuery.isError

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
    return { totalAttempts, bestScore, accuracy }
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

  const launchCustomDrill = async (mode: "FIX_IT_CUSTOM" | "MICRO_DRILL") => {
    setCreatingMode(mode)
    try {
      const { data } = await api.post<{ exam: Exam }>("/exams", {
        mode,
        maxQuestions: 6,
      })
      router.push(`/exams/${data.exam.id}`)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Unable to create practice drill right now."
      )
    } finally {
      setCreatingMode(null)
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-5 sm:gap-6"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading your learning workspace…</span>
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-full sm:size-16" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-56 rounded-lg" />
            <Skeleton className="h-5 w-72 rounded-lg" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-72 rounded-2xl lg:col-span-5" />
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
  const recentActivities = summary.recentActivities ?? []

  const performanceMetrics = [
    {
      label: "Total Points",
      value: displayXp.toLocaleString(),
      href: "/leaderboard",
      icon: Trophy,
    },
    {
      label: "Accuracy",
      value: `${displayAccuracy}%`,
      href: "/analytics",
      icon: Target,
    },
    {
      label: "Best Score",
      value:
        metrics.totalAttempts > 0 ? formatCentiMarks(metrics.bestScore) : "—",
      unit: metrics.totalAttempts > 0 ? "pts" : undefined,
      href: "/exams",
      icon: Award,
    },
    {
      label: "Due Reviews",
      value: dueCount.toLocaleString(),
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
    <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
      {hasLoadError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Some dashboard metrics could not be loaded. Please try again.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                void examsQuery.refetch()
                void attemptsQuery.refetch()
                void summaryQuery.refetch()
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Page Category Hero Header */}
      <header className="flex min-w-0 items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm sm:size-16">
          {activeCategory ? (
            <CategoryBrandIcon
              iconKey={activeCategory.brandIcon}
              className="size-7 sm:size-8"
            />
          ) : (
            <GraduationCap className="size-7 sm:size-8" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
            {dashboardTitle}
          </h1>
          <p className="mt-0.5 truncate text-sm font-medium text-muted-foreground sm:text-base">
            {dashboardSubtitle}
          </p>
        </div>
      </header>

      {/* Row 1: Today's Priority Banner */}
      <section
        aria-label="Today's priority"
        className="dashboard-priority-surface flex flex-col gap-4 rounded-2xl p-4 sm:px-6 sm:py-5 xl:flex-row xl:items-center xl:gap-6"
      >
        <div className="flex min-w-0 items-center gap-3.5 xl:shrink-0">
          <CalendarCheck
            className="size-8 shrink-0 text-primary"
            strokeWidth={1.85}
            aria-hidden="true"
          />
          <h2 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
            Today&apos;s Priority
          </h2>
        </div>

        <Separator
          orientation="vertical"
          className="hidden h-11 bg-primary/20 xl:block"
        />

        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-bold text-foreground sm:text-lg">
            {dueCount > 0 ? (
              <>
                <span className="text-xl font-extrabold text-primary tabular-nums sm:text-2xl">
                  {dueCount.toLocaleString()}
                </span>{" "}
                questions due for review.
              </>
            ) : (
              "You’re caught up on reviews."
            )}
          </p>
          <p className="mt-0.5 text-sm font-medium text-muted-foreground">
            {dueCount > 0
              ? "Review now to strengthen your learning."
              : "Keep your momentum with a quick practice."}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 xl:shrink-0">
          <Button asChild size="lg" className="w-full font-bold shadow-xs sm:w-auto">
            <Link href="/practice">
              <Layers data-icon="inline-start" aria-hidden="true" />
              {dueCount > 0
                ? `Review ${dueCount.toLocaleString()} Questions`
                : "Open Spaced Review"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>

          <Separator
            orientation="vertical"
            className="hidden h-8 bg-primary/20 sm:block"
          />

          <Button
            asChild
            variant="link"
            size="sm"
            className="w-full justify-center px-2 font-bold text-accent-foreground underline decoration-primary/50 underline-offset-4 sm:w-auto"
          >
            <Link href="/quick-practice">
              Quick Practice
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Row 2: 4 Performance Metric Cards */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {performanceMetrics.map(({ label, value, unit, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="dashboard-surface-interactive group flex min-w-0 items-center gap-3.5 rounded-2xl border border-border p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-4 sm:p-5"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-transform duration-200 group-hover:scale-105 sm:size-14">
              <Icon
                className="size-6 sm:size-7"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xs font-semibold text-muted-foreground sm:text-sm">
                {label}
              </h2>
              <div className="mt-1 flex flex-wrap items-baseline gap-1">
                <p className="text-2xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-3xl">
                  {value}
                </p>
                {unit && (
                  <span className="text-sm font-bold text-foreground sm:text-base">
                    {unit}
                  </span>
                )}
              </div>
            </div>
          </Link>
        ))}
      </section>

      {/* Row 3: 3-Column Learning Overview */}
      <section
        aria-label="Learning overview"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {/* Card 1: Continue Learning */}
        <Card className="dashboard-surface flex flex-col justify-between gap-4 rounded-2xl border border-border py-5">
          <CardHeader className="flex flex-row items-center gap-2.5 px-5">
            <BookOpen
              className="size-6 shrink-0 text-primary"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
              <h2>Continue Learning</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col items-center justify-between gap-4 px-5 text-center">
            {unfinishedAttempt ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2">
                <Badge variant="accent">In progress</Badge>
                <p className="line-clamp-2 text-base font-bold text-foreground">
                  {unfinishedAttempt.examTitle}
                </p>
                <p className="text-sm text-muted-foreground">
                  Pick up right where you paused.
                </p>
              </div>
            ) : (
              <Empty className="gap-2 border-0 p-2">
                <EmptyHeader className="gap-1.5">
                  <EmptyMedia>
                    <BookOpen
                      className="size-8 text-muted-foreground"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </EmptyMedia>
                  <EmptyTitle className="text-base font-bold text-foreground">
                    No unfinished lessons
                  </EmptyTitle>
                  <EmptyDescription className="text-sm text-muted-foreground">
                    Start a new topic from Study Materials.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            <Button
              asChild
              variant="outline-primary"
              className="mt-auto w-full font-bold"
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
        <Card className="dashboard-surface flex flex-col justify-between gap-4 rounded-2xl border border-border py-5">
          <CardHeader className="flex flex-row items-center gap-2.5 px-5">
            <Target
              className="size-6 shrink-0 text-primary"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
              <h2>Improve Accuracy</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col items-center justify-between gap-4 px-5 text-center">
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-2">
              <Badge
                variant="accent"
                className="px-4 py-1.5 text-base font-bold tabular-nums"
              >
                <span className="font-extrabold text-primary">
                  {displayAccuracy}%
                </span>
                <span>accuracy</span>
              </Badge>
              <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
                {weakestTopic
                  ? `Focus on ${weakestTopic.topicName} (${weakestTopic.masteryScore}%) to raise your accuracy.`
                  : "Practice more to unlock weak-topic insights."}
              </p>
            </div>

            <Button asChild className="mt-auto w-full font-bold shadow-xs">
              <Link href="/quick-practice">
                Start Practice
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Card 3: Learning Cycle */}
        <Card className="dashboard-cycle-surface flex flex-col justify-between gap-4 rounded-2xl py-5">
          <CardHeader className="flex flex-row items-center gap-2.5 px-5">
            <RefreshCw
              className="size-6 shrink-0 text-primary"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
              <h2>Learning Cycle</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center justify-between gap-1.5 px-4 sm:px-5">
            {LEARNING_CYCLE_STEPS.map(({ label, href, icon: Icon }, index) => (
              <Fragment key={label}>
                <Link
                  href={href}
                  className="dashboard-surface-interactive group flex min-h-24 min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 px-2 py-3 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Icon
                    className="size-5 text-primary transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  <span className="text-xs leading-snug font-bold text-foreground sm:text-sm">
                    {label}
                  </span>
                </Link>
                {index < LEARNING_CYCLE_STEPS.length - 1 && (
                  <ArrowRight
                    className="size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                )}
              </Fragment>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* Row 4: Daily Output & Leaderboard */}
      <section
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        aria-label="Activity and rankings"
      >
        {/* Daily Output Chart */}
        <Card className="dashboard-surface rounded-2xl border border-border py-5 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-3 px-5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <BarChart2
                className="size-6 shrink-0 text-primary"
                strokeWidth={2}
                aria-hidden="true"
              />
              <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Daily Output</h2>
              </CardTitle>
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
                  className="rounded-full border-border bg-surface-elevated px-3.5 text-xs font-semibold text-foreground"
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
          <CardContent className="flex flex-col gap-4 px-5 sm:px-6">
            <div
              className="relative grid h-56 grid-cols-12 gap-2 sm:h-64"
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
                className="col-span-1 flex flex-col justify-between pb-7 text-right text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm"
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
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between"
                >
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="border-dashed bg-border/60" />
                  <Separator className="bg-border" />
                </div>

                <TooltipProvider delayDuration={200}>
                {dailyOutput.map((point, index) => {
                  const isToday = index === dailyOutput.length - 1
                  const isPeak =
                    peakSolvedValue > 0 &&
                    point.questionsSolved === peakSolvedValue
                  const isHighlighted = isPeak || (isToday && point.questionsSolved > 0)
                  const barPct =
                    point.questionsSolved > 0
                      ? Math.max(8, (point.questionsSolved / maxDailySolved) * 100)
                      : 0
                  const showValueLabel =
                    dailyOutput.length <= 14 || isPeak || isToday

                  return (
                    <Tooltip key={point.dateIso}>
                      <TooltipTrigger asChild>
                        <div className="relative flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
                          <div className="flex w-full flex-1 items-end justify-center pt-6">
                            <div
                              className={cn(
                                "relative w-full rounded-t-lg transition-colors duration-200",
                                dailyOutput.length <= 7
                                  ? "max-w-16"
                                  : "max-w-10",
                                point.questionsSolved === 0
                                  ? "bg-transparent"
                                  : isHighlighted
                                    ? "bg-primary hover:bg-primary/90"
                                    : "bg-primary/25 hover:bg-primary/45"
                              )}
                              style={{ height: `${barPct}%` }}
                            >
                              {showValueLabel && (
                                <span
                                  className={cn(
                                    "absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-extrabold tabular-nums sm:text-sm",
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
                              "flex h-5 items-center text-xs font-semibold tabular-nums sm:text-sm",
                              isToday
                                ? "font-bold text-primary"
                                : "text-muted-foreground"
                            )}
                          >
                            {point.dayLabel}
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="font-semibold">{point.dateIso}</p>
                        <p className="text-xs opacity-90">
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
        <Card className="dashboard-surface flex flex-col justify-between rounded-2xl border border-border py-5 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <Trophy
                className="size-6 shrink-0 text-primary"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                <h2>Leaderboard</h2>
              </CardTitle>
            </div>
            <CardAction className="self-center">
              <Button
                asChild
                variant="outline"
                size="xs"
                className="font-semibold text-foreground"
              >
                <Link href="/leaderboard">
                  Full Leaderboard
                  <ChevronRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4 px-5 sm:px-6">
            {topThree.length === 0 ? (
              <Empty className="border-0 py-6">
                <EmptyHeader>
                  <EmptyTitle>No rankings yet</EmptyTitle>
                  <EmptyDescription>
                    Complete a practice test or live exam to appear on the
                    leaderboard.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ol className="flex flex-col">
                {topThree.slice(0, 3).map((entry, index) => (
                  <Fragment key={entry.userId}>
                    <li className="flex items-center gap-3 py-3">
                      <span
                        className={cn(
                          "w-6 shrink-0 text-sm font-bold tabular-nums",
                          index === 0
                            ? "text-primary"
                            : "text-muted-foreground"
                        )}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback
                          className={cn(
                            "text-xs font-extrabold",
                            index === 0
                              ? "bg-accent text-accent-foreground"
                              : "bg-primary text-primary-foreground"
                          )}
                        >
                          {getInitials(entry.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1 truncate text-sm font-bold text-foreground sm:text-base">
                        {entry.name}
                      </span>
                      <span className="shrink-0 text-sm font-extrabold text-foreground tabular-nums sm:text-base">
                        {entry.points.toLocaleString()}
                        <span className="ml-1 text-xs font-semibold text-muted-foreground">
                          pts
                        </span>
                      </span>
                    </li>
                    {index < Math.min(topThree.length, 3) - 1 && <Separator />}
                  </Fragment>
                ))}
              </ol>
            )}

            {summary.currentUserEntry && (
              <div className="dashboard-rank-banner mt-auto flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground sm:text-base">
                    Your position
                  </span>
                  <span className="text-base font-extrabold text-primary tabular-nums sm:text-lg">
                    #{summary.rank ?? "—"}
                  </span>
                </div>
                <span className="text-base font-extrabold text-primary tabular-nums sm:text-lg">
                  {summary.currentUserEntry.points.toLocaleString()} pts
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Study Modes Quick-Launch Strip */}
      <section
        aria-label="Study modes"
        className="grid grid-cols-1 gap-3.5 sm:gap-4 xl:grid-cols-3"
      >
        <button
          type="button"
          disabled={creatingMode !== null}
          onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          className="dashboard-surface-interactive group flex items-center justify-between gap-4 rounded-2xl border border-border p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60 sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
              {creatingMode === "FIX_IT_CUSTOM" ? (
                <Spinner />
              ) : (
                <Crosshair
                  className="size-5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground">
                {creatingMode === "FIX_IT_CUSTOM"
                  ? "Building drill..."
                  : "Fix-It Drill"}
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                Weakest topics · 6 Qs
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          disabled={creatingMode !== null}
          onClick={() => void launchCustomDrill("MICRO_DRILL")}
          className="dashboard-surface-interactive group flex items-center justify-between gap-4 rounded-2xl border border-border p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60 sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
              {creatingMode === "MICRO_DRILL" ? (
                <Spinner />
              ) : (
                <Flame
                  className="size-5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground">
                {creatingMode === "MICRO_DRILL"
                  ? "Building sprint..."
                  : "Micro-Drill"}
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                5-min rapid sprint
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </button>

        <Link
          href="/practice"
          className="dashboard-surface-interactive group flex items-center justify-between gap-4 rounded-2xl border border-border p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success">
              <Layers
                className="size-5"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground">
                Review Deck
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                {dueCount > 0 ? `${dueCount} due today` : "Spaced revision"}
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* Exams Catalog Section */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col items-start justify-between gap-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              Exams
            </h2>
            <Badge variant="outline" className="tabular-nums">
              {examPagination?.total ?? exams.length}
            </Badge>
            {filteringExams && (
              <span className="text-xs font-medium text-muted-foreground">
                Updating...
              </span>
            )}
          </div>

          <InputGroup className="h-11 w-full rounded-full border-border bg-surface-elevated sm:w-80">
            <InputGroupAddon align="inline-start" className="pl-3.5">
              <Search className="text-muted-foreground" aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="h-full text-sm"
            />
            {searchQuery && (
              <InputGroupAddon align="inline-end" className="pr-1.5">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="rounded-full"
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>

        <ToggleGroup
          type="single"
          value={selectedTrack}
          onValueChange={(value) => {
            if (value) setSelectedTrack(value)
          }}
          spacing={2}
          className="flex-wrap"
          aria-label="Filter by exam category"
        >
          <ToggleGroupItem
            value="ALL"
            className="h-10 rounded-full border border-border bg-surface-elevated px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            All
          </ToggleGroupItem>
          {dbCategories.map((cat) => (
            <ToggleGroupItem
              key={cat.id}
              value={cat.code}
              className="h-10 gap-2 rounded-full border border-border bg-surface-elevated pr-4 pl-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full",
                  selectedTrack === cat.code
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-accent text-accent-foreground"
                )}
              >
                <CategoryBrandIcon
                  iconKey={cat.brandIcon}
                  className="size-3.5"
                />
              </span>
              {cat.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {exams.length === 0 ? (
          <Card className="dashboard-surface rounded-2xl border border-dashed border-border py-6">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>No matching exams found</EmptyTitle>
                <EmptyDescription>
                  Try switching the category filter or clearing your search.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedTrack("ALL")
                    setSearchQuery("")
                  }}
                >
                  Reset Filters
                </Button>
              </EmptyContent>
            </Empty>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {exams.map((exam) => {
              const examCat = getCategoryForExam(exam)
              const isLive = exam.type === "LIVE_MODEL_TEST"
              return (
                <Card
                  key={exam.id}
                  className="dashboard-surface-interactive group flex flex-col justify-between gap-4 rounded-2xl border border-border p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="accent">
                          <CategoryBrandIcon
                            iconKey={examCat?.brandIcon}
                            className="size-3.5"
                          />
                          {examCat?.name ??
                            exam.categoryName ??
                            exam.targetTrack}
                        </Badge>
                        <Badge
                          variant={isLive ? "default" : "outline"}
                          dot={isLive}
                        >
                          {isLive
                            ? "Live Test"
                            : exam.type.replaceAll("_", " ")}
                        </Badge>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground tabular-nums">
                        <Clock className="size-3.5" aria-hidden="true" />
                        {exam.durationMin} min
                      </span>
                    </div>

                    <h3 className="font-display text-lg leading-snug font-bold tracking-tight text-foreground sm:text-xl">
                      {exam.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <Badge variant="outline">
                        {exam.questionIds.length} Questions
                      </Badge>
                      <Badge variant="outline">
                        +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                        {formatCentiMarks(exam.negativeMarkCenti)}
                      </Badge>
                    </div>

                    <Button
                      asChild
                      size="sm"
                      className="w-full font-semibold sm:w-auto"
                    >
                      <Link href={`/exams/${exam.id}`}>
                        Enter Exam Room
                        <ArrowRight data-icon="inline-end" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}

        <PaginationBar
          pagination={examPagination}
          onPageChange={setExamPage}
          loading={filteringExams}
        />
      </section>

      {/* Topic Mastery & Comparison Notes */}
      {(mastery.length > 0 || confusionGroups.length > 0) && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="dashboard-surface rounded-2xl border border-border py-5">
            <CardHeader className="flex flex-row items-center justify-between gap-3 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <Target
                  className="size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                  Topic Mastery
                </CardTitle>
              </div>
              <Badge variant="outline" className="tabular-nums">
                {mastery.length}
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
              {mastery.length === 0 ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">
                  No topic mastery data yet.
                </p>
              ) : (
                mastery.map((m) => (
                  <div
                    key={m.topicId}
                    className="flex flex-col gap-2 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm leading-snug font-semibold text-foreground sm:text-base">
                        {m.topicName}
                      </span>
                      <Badge
                        variant={m.masteryScore > 0 ? "accent" : "outline"}
                        className="shrink-0 tabular-nums"
                      >
                        {m.masteryScore}%
                      </Badge>
                    </div>
                    <Progress
                      value={m.masteryScore}
                      label={`${m.topicName} mastery`}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="dashboard-surface rounded-2xl border border-border py-5">
            <CardHeader className="flex flex-row items-center justify-between gap-3 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <BookOpen
                  className="size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                  Comparison Notes
                </CardTitle>
              </div>
              <Badge variant="outline" className="tabular-nums">
                {confusionGroups.length}
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-5 sm:px-6">
              {confusionGroups.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  No comparison notes yet.
                </p>
              ) : (
                confusionGroups.map((cg) => (
                  <div
                    key={cg.id}
                    className="rounded-xl border border-border/60 bg-muted/40 p-4 transition-colors hover:bg-muted/70"
                  >
                    <p className="text-base leading-snug font-bold text-foreground">
                      {cg.title}
                    </p>
                    <p className="mt-1.5 text-sm study-copy text-muted-foreground">
                      {cg.comparisonNote}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Recent Activities */}
      {recentActivities.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground">
              Recent Activity
            </h2>
            <Button asChild variant="link" size="xs" className="px-0">
              <Link href="/analytics">
                Analytics
                <ChevronRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {recentActivities.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="dashboard-surface-interactive flex items-center justify-between gap-4 rounded-2xl border border-border p-4"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                    <Clock className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="shrink-0">
                  {item.type}
                </Badge>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
