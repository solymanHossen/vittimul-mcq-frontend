"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import api from "@/lib/api"
import { cn, getInitials } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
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
  TargetTrack,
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
  ArrowUpRight,
  Award,
  BookOpen,
  Crosshair,
  Flame,
  GraduationCap,
  Layers,
  Search,
  Radio,
  RotateCcw,
  Target,
  TrendingUp,
  Zap,
  Database,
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

export function DashboardHubClient() {
  const router = useRouter()
  const {
    categories: dbCategories,
    selectedCode: globalCategoryCode,
    activeCategory,
    setSelectedCode: setGlobalCategoryCode,
    getCategoryForExam,
  } = useWorkspaceCategory()
  const [exams, setExams] = useState<Exam[]>([])
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  const [confusionGroups, setConfusionGroups] = useState<ConfusionGroup[]>([])
  const [dueCount, setDueCount] = useState(0)
  const [summary, setSummary] = useState<WorkspaceSummaryData>({})
  const [loading, setLoading] = useState(true)
  const [creatingMode, setCreatingMode] = useState<string | null>(null)
  const selectedTrack = globalCategoryCode
  const setSelectedTrack = setGlobalCategoryCode
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)
  const [examPage, setExamPage] = useState(1)
  const [examPagination, setExamPagination] = useState<PaginationMeta | null>(
    null
  )
  const [filteringExams, setFilteringExams] = useState(false)
  const examQueryCacheRef = useRef<
    Map<string, { exams: Exam[]; pagination: PaginationMeta | null }>
  >(new Map())
  const hasHydratedExamsRef = useRef(false)

  useEffect(() => {
    setExamPage(1)
  }, [selectedTrack, debouncedSearch])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [examsRes, attemptsRes, curriculumRes, reviewsRes, summaryRes] =
          await Promise.all([
            api.get<{ exams: Exam[]; pagination?: PaginationMeta }>(
              "/exams?page=1&pageSize=6"
            ),
            api.get<{ attempts: AttemptSummary[] }>("/attempts"),
            api.get<{
              topicMastery: TopicMastery[]
              confusionGroups: ConfusionGroup[]
            }>("/curriculum"),
            api.get<{ dueCount: number }>("/reviews"),
            api
              .get<WorkspaceSummaryData>("/workspace/summary")
              .catch(() => ({ data: {} as WorkspaceSummaryData })),
          ])
        if (!active) return
        const initialExams = examsRes.data.exams ?? []
        const initialPagination = examsRes.data.pagination ?? null
        examQueryCacheRef.current.set("ALL::::1", {
          exams: initialExams,
          pagination: initialPagination,
        })
        hasHydratedExamsRef.current = true
        setExams(initialExams)
        setExamPagination(initialPagination)
        setAttempts(attemptsRes.data.attempts ?? [])
        setMastery(curriculumRes.data.topicMastery ?? [])
        setConfusionGroups(curriculumRes.data.confusionGroups ?? [])
        setDueCount(reviewsRes.data.dueCount ?? 0)
        setSummary(summaryRes.data ?? {})
      } catch {
        // fail gracefully without crashing client render
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!hasHydratedExamsRef.current) return

    const cacheKey = `${selectedTrack}::${debouncedSearch.toLowerCase()}::${examPage}`
    const cached = examQueryCacheRef.current.get(cacheKey)
    if (cached) {
      setExams(cached.exams)
      setExamPagination(cached.pagination)
      setFilteringExams(false)
      return
    }

    const controller = new AbortController()
    const params = new URLSearchParams()
    if (selectedTrack !== "ALL") params.set("track", selectedTrack)
    if (debouncedSearch) params.set("q", debouncedSearch)
    params.set("page", String(examPage))
    params.set("pageSize", "6")

    setFilteringExams(true)
    api
      .get<{ exams: Exam[]; pagination?: PaginationMeta }>(
        `/exams?${params.toString()}`,
        {
          signal: controller.signal,
        }
      )
      .then(({ data }) => {
        if (controller.signal.aborted || !Array.isArray(data?.exams)) return
        if (examQueryCacheRef.current.size >= 30) {
          const oldestKey = examQueryCacheRef.current.keys().next().value
          if (oldestKey !== undefined) {
            examQueryCacheRef.current.delete(oldestKey)
          }
        }
        const nextPagination = data.pagination ?? null
        examQueryCacheRef.current.set(cacheKey, {
          exams: data.exams,
          pagination: nextPagination,
        })
        setExams(data.exams)
        setExamPagination(nextPagination)
      })
      .catch(() => {
        // ignore aborted or transient filter errors
      })
      .finally(() => {
        if (!controller.signal.aborted) setFilteringExams(false)
      })

    return () => {
      controller.abort()
    }
  }, [selectedTrack, debouncedSearch, examPage])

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
        className="flex flex-col gap-8"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading your learning workspace…</span>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl sm:h-32" />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-80 rounded-3xl" />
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
  const liveCount =
    summary.liveExamCount ??
    exams.filter((e) => e.type === "LIVE_MODEL_TEST").length
  const totalBankQuestions = summary.totalQuestions ?? 0
  const displayXp = summary.xp ?? 0
  const displayAccuracy =
    metrics.totalAttempts > 0 ? metrics.accuracy : (summary.accuracy ?? 0)
  const recentActivities = summary.recentActivities ?? []

  const quickActions = [
    {
      href: "/exams",
      label: "Live Exams",
      meta: `${liveCount} Live`,
      icon: Radio,
      highlight: true,
    },
    {
      href: "/quick-practice",
      label: "Quick Practice",
      meta: null,
      icon: Zap,
      highlight: false,
    },
    {
      href: "/question-bank",
      label: "Question Bank",
      meta: `${totalBankQuestions.toLocaleString()} Questions`,
      icon: Database,
      highlight: false,
    },
    {
      href: "/ai-tutor",
      label: "AI Tutor",
      meta: null,
      icon: GraduationCap,
      highlight: false,
    },
  ]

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

  return (
    <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
      <h1 className="sr-only">Dashboard</h1>
      {activeCategory && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
              style={{
                backgroundColor: normalizeHexColor(
                  activeCategory.brandColor,
                  DEFAULT_BRAND_COLOR
                ),
              }}
            >
              <CategoryBrandIcon
                iconKey={activeCategory.brandIcon}
                className="size-5"
              />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {activeCategory.name}
              </h2>
              {activeCategory.description && (
                <p className="truncate text-sm text-muted-foreground">
                  {activeCategory.description}
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 gap-1.5 rounded-full px-3.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
            onClick={() => setSelectedTrack("ALL")}
          >
            <X className="size-3.5" aria-hidden="true" />
            All Categories
          </Button>
        </div>
      )}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {performanceMetrics.map(({ label, value, unit, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="group relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.045] p-4 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98] sm:p-5"
          >
            <div className="relative flex items-center justify-between gap-2">
              <h2 className="truncate text-sm font-medium text-muted-foreground">
                {label}
              </h2>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-primary/14 group-hover:text-primary">
                <Icon
                  className="size-4"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </span>
            </div>
            <div className="relative flex flex-wrap items-baseline gap-1.5">
              <p className="text-3xl font-semibold tracking-tight wrap-anywhere text-foreground tabular-nums sm:text-4xl">
                {value}
              </p>
              {unit && (
                <span className="text-sm font-medium text-muted-foreground">
                  {unit}
                </span>
              )}
            </div>
          </Link>
        ))}
      </section>

      <section
        aria-label="Quick launch modules"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {quickActions.map(({ href, label, meta, icon: Icon, highlight }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "group relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl p-4 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-lg active:scale-[0.98] sm:px-5 sm:py-4",
              highlight
                ? "bg-linear-to-br from-card via-card to-primary/[0.11] hover:to-primary/[0.17]"
                : "bg-linear-to-br from-card via-card to-primary/[0.04] hover:to-primary/[0.09]"
            )}
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110",
                  highlight
                    ? "bg-linear-to-br from-primary to-primary/80 text-primary-foreground shadow-xs"
                    : "bg-secondary/85 text-foreground group-hover:bg-primary/14 group-hover:text-primary"
                )}
              >
                <Icon
                  className="size-4.5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </span>
              <div className="flex min-w-0 flex-col">
                <h2 className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                  {label}
                </h2>
                {meta && (
                  <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                    {highlight && (
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-primary"
                      />
                    )}
                    <span className="truncate">{meta}</span>
                  </p>
                )}
              </div>
            </div>
            <ArrowUpRight
              className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
              strokeWidth={1.85}
              aria-hidden="true"
            />
          </Link>
        ))}
      </section>

      <section
        className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]"
        aria-label="Activity and rankings"
      >
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle>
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
                className="flex flex-col justify-between pb-8 text-xs text-muted-foreground tabular-nums"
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
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-medium text-muted-foreground tabular-nums">
                          {point.questionsSolved}
                        </span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "flex h-6 items-center text-sm",
                        index === dailyOutput.length - 1
                          ? "font-semibold text-primary"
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

        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle>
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
                      "w-5 shrink-0 text-center text-sm tabular-nums",
                      index === 0 ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-medium",
                      index === 0
                        ? "bg-accent text-accent-foreground"
                        : "bg-secondary text-secondary-foreground"
                    )}
                  >
                    {getInitials(entry.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base font-medium">
                    {entry.name}
                  </span>
                  <span className="shrink-0 text-base font-medium tabular-nums">
                    {entry.points}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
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
              <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                {creatingMode === "FIX_IT_CUSTOM"
                  ? "Building drill..."
                  : "Fix-It Drill"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                Weakest topics · 6 Qs
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden="true" />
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
              <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                {creatingMode === "MICRO_DRILL"
                  ? "Building sprint..."
                  : "Micro-Drill"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                5-min rapid sprint
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </button>

        <Link
          href="/practice"
          className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-success/[0.06] p-4 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-success/[0.13] hover:shadow-lg active:scale-[0.98] sm:px-5 sm:py-4.5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-success-subtle text-success transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110">
              <Layers className="size-5" strokeWidth={1.85} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                Review Deck
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {dueCount > 0 ? `${dueCount} due today` : "Spaced revision"}
              </p>
            </div>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* Exams */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col items-start justify-between gap-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Exams
            </h2>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-2 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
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

                    <h3 className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-[22px]">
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
                  <CardTitle className="text-xl font-semibold tracking-tight">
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
                      <span className="text-[15px] leading-snug font-medium text-foreground sm:text-base">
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
                  <CardTitle className="text-xl font-semibold tracking-tight">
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
                    <p className="study-copy mt-2 text-[15px] text-foreground/80">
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
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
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
