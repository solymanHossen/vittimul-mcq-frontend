"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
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
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardAction,
} from "@/components/ui/card"
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Crosshair,
  Flame,
  GraduationCap,
  Layers,
  Search,
  RotateCcw,
  Target,
  TrendingUp,
  Zap,
  Trophy,
  ChevronRight,
  Clock,
  X,
} from "lucide-react"

interface AttemptSummary {
  id: string
  examTitle: string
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
    queryKey: queryKeys.workspaceSummary(false),
    queryFn: async ({ signal }) => {
      const res = await api.get<WorkspaceSummaryData>("/workspace/summary", {
        signal,
      })
      return res.data ?? EMPTY_SUMMARY
    },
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

  const filteredExams = exams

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

  const launchCustomDrill = async (mode: "FIX_IT_CUSTOM" | "MICRO_DRILL") => {
    setCreatingMode(mode)
    try {
      const { data } = await api.post<{ exam: Exam }>("/exams", {
        mode,
        maxQuestions: 6,
      })
      router.push(`/exams/${data.exam.id}`)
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
        <Skeleton className="h-16 w-72 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    )
  }

  const dailyOutput: DailyOutputPoint[] =
    summary.dailyOutput && summary.dailyOutput.length > 0
      ? summary.dailyOutput
      : Array.from({ length: 7 }, (_, index) => {
          const date = new Date()
          date.setDate(date.getDate() - (6 - index))
          return {
            dayLabel: date.toLocaleDateString("en-US", { weekday: "short" }),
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
      icon: TrendingUp,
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
      icon: RotateCcw,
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
      <header className="flex min-w-0 items-center gap-6">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
          {activeCategory ? (
            <CategoryBrandIcon
              iconKey={activeCategory.brandIcon}
              className="size-8"
            />
          ) : (
            <GraduationCap className="size-8" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-3xl leading-tight font-extrabold tracking-tight text-foreground sm:text-4xl">
            {dashboardTitle}
          </h1>
          <p className="mt-1 truncate text-lg font-semibold text-muted-foreground sm:text-xl">
            {dashboardSubtitle}
          </p>
        </div>
      </header>

      <section
        aria-label="Today's priority"
        className="flex flex-col gap-4 rounded-2xl border border-primary/15 bg-linear-to-r from-accent/70 via-accent/40 to-card p-4 sm:px-8 sm:py-5 xl:flex-row xl:items-center xl:gap-4"
      >
        <div className="flex min-w-0 items-center gap-3 xl:w-[336px] xl:shrink-0 xl:gap-8">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CalendarCheck className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
            Today&apos;s Priority
          </h2>
        </div>
        <span
          aria-hidden="true"
          className="hidden h-14 w-px shrink-0 bg-primary/20 xl:block"
        />
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-snug font-bold text-foreground sm:text-xl">
            {dueCount > 0 ? (
              <>
                <span className="text-2xl font-extrabold text-primary sm:text-3xl">
                  {dueCount.toLocaleString()}
                </span>{" "}
                questions due for review.
              </>
            ) : (
              "You’re caught up on reviews."
            )}
          </p>
          <p className="mt-1 text-base font-semibold text-muted-foreground sm:text-lg">
            {dueCount > 0
              ? "Review now to strengthen your learning."
              : "Keep your momentum with a quick practice."}
          </p>
        </div>
        <Button
          asChild
          className="h-12 w-full min-w-0 shrink-0 rounded-xl px-6 text-base font-bold sm:w-auto sm:min-w-[300px] sm:text-lg"
        >
          <Link href="/practice">
            {dueCount > 0
              ? `Review ${dueCount.toLocaleString()} Questions`
              : "Open Spaced Review"}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <span
          aria-hidden="true"
          className="hidden h-10 w-px shrink-0 bg-primary/20 xl:block"
        />
        <div className="flex flex-wrap items-center gap-3 xl:shrink-0">
          <Button
            asChild
            variant="link"
            className="h-12 gap-1 px-1 text-base font-bold text-primary sm:text-lg"
          >
            <Link href="/quick-practice">
              Quick Practice
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {performanceMetrics.map(({ label, value, unit, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="group relative flex min-h-24 min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-border/70 bg-linear-to-br from-card via-card to-primary/[0.045] p-4 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98] sm:gap-4 sm:p-5"
          >
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105">
              <Icon
                className="size-6 sm:size-7"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </span>
            <div className="relative min-w-0 flex-1">
              <h2 className="truncate text-base leading-tight font-bold text-muted-foreground sm:text-lg">
                {label}
              </h2>
              <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                <p className="text-2xl leading-none font-extrabold tracking-tight wrap-anywhere text-foreground tabular-nums sm:text-4xl">
                  {value}
                </p>
                {unit && (
                  <span className="text-sm font-bold text-muted-foreground sm:text-base">
                    {unit}
                  </span>
                )}
              </div>
            </div>
          </Link>
        ))}
      </section>

      <section
        aria-label="Learning overview"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        <Card className="gap-4 border border-border/70 bg-card py-5 shadow-xs">
          <CardHeader className="flex flex-row items-center gap-3 px-5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
              <BookOpen className="size-6" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <h2>Continue Learning</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col items-stretch gap-3 px-5 text-center">
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-1">
              <BookOpen
                className="size-8 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-lg font-extrabold text-foreground sm:text-xl">
                Start your next topic
              </p>
              <p className="text-sm leading-relaxed font-medium text-muted-foreground">
                Choose a topic from Study Materials to continue.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="mt-auto w-full text-sm font-bold sm:text-base"
            >
              <Link href="/study-materials">
                Browse Study Materials
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="gap-4 border border-border/70 bg-card py-5 shadow-xs">
          <CardHeader className="flex flex-row items-center gap-3 px-5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
              <Target className="size-6" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <h2>Improve Accuracy</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center">
            <span className="inline-flex items-center rounded-full bg-accent px-4 py-2 text-lg font-extrabold text-accent-foreground sm:text-xl">
              {displayAccuracy}% accuracy
            </span>
            <p className="text-sm leading-relaxed font-semibold text-muted-foreground sm:text-base">
              Practice more to spot weak topics and build confidence.
            </p>
            <Button
              asChild
              className="mt-auto w-full text-sm font-bold sm:text-base"
            >
              <Link href="/quick-practice">
                Start Practice
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="gap-4 border border-primary/10 bg-accent/35 py-5 shadow-xs">
          <CardHeader className="flex flex-row items-center gap-3 px-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <RotateCcw className="size-5" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <h2>Learning Cycle</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center justify-between gap-2 px-5">
            {[
              { label: "Practice", icon: Zap },
              { label: "Check mistakes", icon: ClipboardCheck },
              { label: "Review again", icon: RotateCcw },
            ].map(({ label, icon: Icon }, index, steps) => (
              <div
                key={label}
                className="flex min-w-0 flex-1 items-center gap-1.5"
              >
                <div className="flex min-w-0 flex-1 flex-col items-center gap-2 rounded-xl bg-card px-2 py-3 text-center">
                  <Icon className="size-5 text-primary" aria-hidden="true" />
                  <span className="text-xs leading-tight font-extrabold text-foreground sm:text-sm">
                    {label}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <ArrowRight
                    className="size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
        aria-label="Activity and rankings"
      >
        <Card className="border border-border/70 py-5 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <h2>Daily Output</h2>
            </CardTitle>
            <CardAction>
              <Badge variant="secondary">{dailyOutput.length} Days</Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div
              className="relative grid h-56 grid-cols-[2rem_1fr] gap-3 sm:h-64"
              role="img"
              aria-label={dailyOutput
                .map(
                  (point) =>
                    `${point.dayLabel}: ${point.questionsSolved} questions`
                )
                .join(", ")}
            >
              <div
                className="flex flex-col justify-between pb-8 text-sm font-semibold text-muted-foreground tabular-nums"
                aria-hidden="true"
              >
                <span>{maxDailySolved}</span>
                <span>{Math.round(maxDailySolved / 2)}</span>
                <span>0</span>
              </div>
              <div className="relative flex items-end gap-2 sm:gap-4">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-border/70" />
                  <div className="border-t border-dashed border-border/70" />
                  <div className="border-t border-border/70" />
                </div>
                {dailyOutput.map((point, index) => (
                  <div
                    key={point.dateIso}
                    className="relative flex h-full min-w-0 flex-1 flex-col items-center gap-2"
                    aria-hidden="true"
                  >
                    <div className="group/bar flex w-full flex-1 items-end justify-center pt-5">
                      <div
                        className={cn(
                          "relative w-full max-w-11 rounded-t-xl transition-colors",
                          index === dailyOutput.length - 1
                            ? "bg-primary"
                            : "bg-primary/20 hover:bg-primary/40"
                        )}
                        style={{
                          height:
                            point.questionsSolved > 0
                              ? `${Math.max(3, (point.questionsSolved / maxDailySolved) * 100)}%`
                              : "0%",
                        }}
                      >
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-sm font-bold text-muted-foreground tabular-nums">
                          {point.questionsSolved}
                        </span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "flex h-6 items-center text-sm font-bold",
                        index === dailyOutput.length - 1
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {point.dayLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/70 py-5 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <h2>Leaderboard</h2>
            </CardTitle>
            <CardAction>
              <span className="flex size-9 items-center justify-center rounded-xl bg-secondary/60 text-muted-foreground">
                <Trophy className="size-5" aria-hidden="true" />
              </span>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <ol className="flex flex-col gap-1">
              {topThree.slice(0, 3).map((entry, index) => (
                <li
                  key={entry.userId}
                  className="flex items-center gap-3 rounded-xl py-4"
                >
                  <span
                    className={cn(
                      "w-5 shrink-0 text-center text-sm font-bold tabular-nums",
                      index === 0 ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                      index === 0
                        ? "bg-accent text-accent-foreground"
                        : "bg-secondary text-secondary-foreground"
                    )}
                  >
                    {getInitials(entry.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base font-bold">
                    {entry.name}
                  </span>
                  <span className="shrink-0 text-base font-extrabold tabular-nums">
                    {entry.points}
                    <span className="ml-1 text-sm font-semibold text-muted-foreground">
                      pts
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            {topThree.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No rankings yet.
              </p>
            )}
            {summary.currentUserEntry && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/10 bg-accent/35 p-3">
                <span className="text-sm font-medium">
                  Your position{" "}
                  <span className="ml-1 text-primary">
                    #{summary.rank ?? "—"}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {summary.currentUserEntry.points} pts
                </span>
              </div>
            )}
            <Button asChild variant="outline" className="mt-auto w-full">
              <Link href="/leaderboard">
                Full Leaderboard
                <ChevronRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>

      <section
        aria-label="Study modes"
        className="grid grid-cols-1 gap-3.5 sm:gap-4 xl:grid-cols-3"
      >
        <button
          type="button"
          disabled={creatingMode !== null}
          onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.055] p-4 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.12] hover:shadow-lg active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 sm:px-5 sm:py-4.5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
              <Crosshair
                className="size-5"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                {creatingMode === "FIX_IT_CUSTOM"
                  ? "Building drill..."
                  : "Fix-It Drill"}
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                Weakest topics · 6 Qs
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight
              className="size-4"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
        </button>

        <button
          type="button"
          disabled={creatingMode !== null}
          onClick={() => void launchCustomDrill("MICRO_DRILL")}
          className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-warning/[0.06] p-4 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-warning/[0.13] hover:shadow-lg active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 sm:px-5 sm:py-4.5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warning-subtle text-warning transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110">
              <Flame className="size-5" strokeWidth={1.85} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                {creatingMode === "MICRO_DRILL"
                  ? "Building sprint..."
                  : "Micro-Drill"}
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                5-min rapid sprint
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight
              className="size-4"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
        </button>

        <Link
          href="/practice"
          className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-success/[0.06] p-4 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-success/[0.13] hover:shadow-lg active:scale-[0.98] sm:px-5 sm:py-4.5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-success-subtle text-success transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110">
              <Layers
                className="size-5"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                Review Deck
              </p>
              <p className="truncate text-sm font-medium text-muted-foreground">
                {dueCount > 0 ? `${dueCount} due today` : "Spaced revision"}
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight
              className="size-4"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
        </Link>
      </section>

      {/* Exams */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col items-start justify-between gap-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Exams
            </h2>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-2 text-xs font-semibold text-muted-foreground tabular-nums shadow-xs">
              {examPagination?.total ?? filteredExams.length}
            </span>
            {filteringExams && (
              <span className="text-xs font-medium text-muted-foreground">
                Updating...
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm transition-shadow focus-visible:shadow-md"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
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
            className="h-10 rounded-full border-0 bg-card px-5 text-sm font-medium text-foreground shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
          >
            All
          </ToggleGroupItem>
          {dbCategories.map((cat) => {
            const swatch = normalizeHexColor(
              cat.brandColor,
              DEFAULT_BRAND_COLOR
            )
            const isSelected = selectedTrack === cat.code
            return (
              <ToggleGroupItem
                key={cat.id}
                value={cat.code}
                className="h-10 gap-2 rounded-full border-0 bg-card pr-4.5 pl-2.5 text-sm font-medium text-foreground shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className="flex size-5.5 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(255,255,255,0.22)"
                      : `${swatch}18`,
                    color: isSelected ? "#ffffff" : swatch,
                  }}
                >
                  <CategoryBrandIcon
                    iconKey={cat.brandIcon}
                    className="size-3.5"
                  />
                </span>
                {cat.name}
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>

        {filteredExams.length === 0 ? (
          <EmptyState
            icon={<Search className="size-5" />}
            title="No matching exams found"
            description="Try switching the category filter or clearing your search."
            action={
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setSelectedTrack("ALL")
                  setSearchQuery("")
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredExams.map((exam) => {
              const examCat = getCategoryForExam(exam)
              const examCatColor = normalizeHexColor(
                examCat?.brandColor,
                DEFAULT_BRAND_COLOR
              )
              const isLive = exam.type === "LIVE_MODEL_TEST"
              return (
                <div
                  key={exam.id}
                  className="group relative flex flex-col justify-between gap-5 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.045] p-5 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.095] hover:shadow-lg sm:p-6"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: `${examCatColor}16`,
                            color: examCatColor,
                          }}
                        >
                          <CategoryBrandIcon
                            iconKey={examCat?.brandIcon}
                            className="size-3.5"
                          />
                          {examCat?.name ??
                            exam.categoryName ??
                            exam.targetTrack}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
                            isLive
                              ? "bg-primary/12 text-primary"
                              : "bg-secondary/80 text-muted-foreground"
                          )}
                        >
                          {isLive && (
                            <span
                              aria-hidden="true"
                              className="size-1.5 rounded-full bg-primary"
                            />
                          )}
                          {isLive
                            ? "Live Test"
                            : exam.type.replaceAll("_", " ")}
                        </span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground tabular-nums">
                        <Clock className="size-3.5" aria-hidden="true" />
                        {exam.durationMin} min
                      </span>
                    </div>

                    <h3 className="text-xl leading-snug font-bold tracking-tight text-foreground sm:text-[22px]">
                      {exam.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground tabular-nums">
                      <span className="rounded-full bg-secondary/75 px-3 py-1">
                        {exam.questionIds.length} Questions
                      </span>
                      <span className="rounded-full bg-secondary/75 px-3 py-1">
                        +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                        {formatCentiMarks(exam.negativeMarkCenti)}
                      </span>
                    </div>

                    <Button
                      asChild
                      size="sm"
                      className="h-10 w-full rounded-full px-5 text-sm font-medium shadow-xs transition-transform duration-200 group-hover:scale-[1.02] sm:w-auto"
                    >
                      <Link href={`/exams/${exam.id}`}>
                        Enter Exam Room
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </div>
                </div>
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
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="rounded-3xl border-0 bg-linear-to-br from-card via-card to-primary/[0.03] shadow-sm">
            <CardHeader className="px-6 sm:px-7">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                    <Target
                      className="size-5"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="text-xl font-extrabold tracking-tight">
                    Topic Mastery
                  </CardTitle>
                </div>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-secondary/80 px-2.5 text-xs font-semibold text-muted-foreground tabular-nums">
                  {mastery.length}
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
              {mastery.length === 0 ? (
                <p className="px-3 py-4 text-base text-muted-foreground">
                  No topic mastery data yet
                </p>
              ) : (
                mastery.map((m) => (
                  <div
                    key={m.topicId}
                    className="flex flex-col gap-2.5 rounded-2xl px-3.5 py-3 transition-colors hover:bg-secondary/50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-base leading-snug font-semibold text-foreground">
                        {m.topicName}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums",
                          m.masteryScore > 0
                            ? "bg-primary/12 text-primary"
                            : "bg-secondary/80 text-muted-foreground"
                        )}
                      >
                        {m.masteryScore}%
                      </span>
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

          <Card className="rounded-3xl border-0 bg-linear-to-br from-card via-card to-primary/[0.03] shadow-sm">
            <CardHeader className="px-6 sm:px-7">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                    <BookOpen
                      className="size-5"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="text-xl font-extrabold tracking-tight">
                    Comparison Notes
                  </CardTitle>
                </div>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-secondary/80 px-2.5 text-xs font-semibold text-muted-foreground tabular-nums">
                  {confusionGroups.length}
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3.5 px-6 sm:px-7">
              {confusionGroups.length === 0 ? (
                <p className="py-4 text-base text-muted-foreground">
                  No comparison notes yet
                </p>
              ) : (
                confusionGroups.map((cg) => (
                  <div
                    key={cg.id}
                    className="rounded-2xl bg-secondary/45 p-5 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-secondary/65 hover:shadow-sm"
                  >
                    <p className="text-[17px] leading-snug font-semibold text-foreground sm:text-lg">
                      {cg.title}
                    </p>
                    <p className="mt-2 text-base study-copy font-medium text-foreground/80">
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
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Recent Activity
            </h2>
            <Link
              href="/analytics"
              className="text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              Analytics
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {recentActivities.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between gap-4 rounded-2xl bg-card p-5 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                    <Clock className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="shrink-0 text-xs">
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
