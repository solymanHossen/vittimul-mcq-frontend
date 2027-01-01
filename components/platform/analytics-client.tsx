"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { DailyOutputPoint, Exam, TopicMastery } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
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
import {
  Tooltip,
  TooltipContent,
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

type MasteryTier = "ALL" | "WEAK" | "BUILDING" | "STRONG"
type OutputMetric = "questions" | "minutes" | "accuracy"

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
  const [masteryTier, setMasteryTier] = useState<MasteryTier>("ALL")
  const [subjectFilter, setSubjectFilter] = useState("ALL")
  const [outputMetric, setOutputMetric] = useState<OutputMetric>("questions")
  const [searchQuery, setSearchQuery] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)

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
    const weakCount = weakest.filter((m) => m.masteryScore < 40).length
    const buildingCount = weakest.filter(
      (m) => m.masteryScore >= 40 && m.masteryScore < 70
    ).length
    const strongCount = weakest.filter((m) => m.masteryScore >= 70).length
    const needsWorkCount = weakest.filter((m) => m.masteryScore < 70).length
    return {
      accuracy,
      avgScoreCenti,
      totalGuessGainCenti,
      totalSecondThoughtLossCenti,
      weakest,
      weakCount,
      buildingCount,
      strongCount,
      needsWorkCount,
      answered,
    }
  }, [attempts, mastery])

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>()
    for (const item of mastery) {
      if (item.subjectName) set.add(item.subjectName)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [mastery])

  const normalizedSearch = searchQuery.trim().toLowerCase()

  const filteredTopics = useMemo(() => {
    return stats.weakest.filter((m) => {
      if (masteryTier === "WEAK" && m.masteryScore >= 40) return false
      if (
        masteryTier === "BUILDING" &&
        (m.masteryScore < 40 || m.masteryScore >= 70)
      ) {
        return false
      }
      if (masteryTier === "STRONG" && m.masteryScore < 70) return false
      if (subjectFilter !== "ALL" && m.subjectName !== subjectFilter) {
        return false
      }
      if (!normalizedSearch) return true
      return (
        m.topicName.toLowerCase().includes(normalizedSearch) ||
        m.subjectName.toLowerCase().includes(normalizedSearch)
      )
    })
  }, [stats.weakest, masteryTier, subjectFilter, normalizedSearch])

  const filteredAttempts = useMemo(() => {
    if (!normalizedSearch) return attempts
    return attempts.filter((att) =>
      att.examTitle.toLowerCase().includes(normalizedSearch)
    )
  }, [attempts, normalizedSearch])

  const activeFacetCount = [
    subjectFilter !== "ALL",
    outputMetric !== "questions",
  ].filter(Boolean).length

  const activeChips: ActiveFilterChip[] = []
  if (masteryTier !== "ALL") {
    const labelMap: Record<MasteryTier, string> = {
      ALL: "All Topics",
      WEAK: "Needs Focus (<40%)",
      BUILDING: "Building (40–69%)",
      STRONG: "Strong (70%+)",
    }
    activeChips.push({
      key: "tier",
      label: labelMap[masteryTier],
      onClear: () => setMasteryTier("ALL"),
    })
  }
  if (subjectFilter !== "ALL") {
    activeChips.push({
      key: "subject",
      label: `Subject: ${subjectFilter}`,
      onClear: () => setSubjectFilter("ALL"),
    })
  }
  if (outputMetric !== "questions") {
    activeChips.push({
      key: "metric",
      label:
        outputMetric === "minutes"
          ? "Chart: Minutes Studied"
          : "Chart: Accuracy %",
      onClear: () => setOutputMetric("questions"),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${searchQuery.trim()}"`,
      onClear: () => setSearchQuery(""),
    })
  }

  const resetAllFilters = () => {
    setMasteryTier("ALL")
    setSubjectFilter("ALL")
    setOutputMetric("questions")
    setSearchQuery("")
  }

  const launchFixIt = async () => {
    setLaunching(true)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "FIX_IT_CUSTOM",
        maxQuestions: 6,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not start Fix-It Sprint right now."
      )
    } finally {
      setLaunching(false)
    }
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading analytics"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-11 w-80 rounded-lg" />
          <Skeleton className="h-11 w-72 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-lg lg:col-span-7" />
          <Skeleton className="h-72 rounded-lg lg:col-span-5" />
        </div>
      </div>
    )
  }

  const getMetricValue = (point: DailyOutputPoint) => {
    if (outputMetric === "minutes") return point.minutesStudied
    if (outputMetric === "accuracy") return point.accuracy
    return point.questionsSolved
  }

  const maxDaily = Math.max(
    1,
    outputMetric === "accuracy" ? 100 : 1,
    ...dailyOutput.map(getMetricValue)
  )
  const totalSolved = dailyOutput.reduce((s, d) => s + d.questionsSolved, 0)
  const totalMinutes = dailyOutput.reduce((s, d) => s + d.minutesStudied, 0)
  const latestPoint = dailyOutput[dailyOutput.length - 1]
  const activePoint =
    dailyOutput.find((d) => d.dateIso === selectedDateIso) ?? latestPoint

  const accuracyTone =
    attempts.length === 0
      ? {
          iconWrap: "bg-accent text-accent-text",
          value: "text-foreground",
        }
      : stats.accuracy >= 70
        ? {
            iconWrap: "bg-success-subtle text-success",
            value: "text-success",
          }
        : stats.accuracy >= 40
          ? {
              iconWrap: "bg-warning-subtle text-warning",
              value: "text-warning",
            }
          : {
              iconWrap: "bg-destructive-subtle text-destructive-text",
              value: "text-destructive-text",
            }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Analytics</h1>

      {(attemptsQuery.isError ||
        curriculumQuery.isError ||
        reviewsQuery.isError ||
        summaryQuery.isError) && (
        <QueryErrorAlert
          title="Some analytics could not load"
          description="Part of your performance data is temporarily unavailable."
          onRetry={() => {
            if (attemptsQuery.isError) void attemptsQuery.refetch()
            if (curriculumQuery.isError) void curriculumQuery.refetch()
            if (reviewsQuery.isError) void reviewsQuery.refetch()
            if (summaryQuery.isError) void summaryQuery.refetch()
          }}
        />
      )}

      {/* Unified Filter Toolbar + Fix-It Drill CTA */}
      <FilterToolbar
        aria-label="Filter analytics"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={masteryTier}
          onValueChange={(v) => setMasteryTier(v as MasteryTier)}
          ariaLabel="Topic mastery filter"
          options={[
            { value: "ALL", label: "All Topics", count: mastery.length },
            { value: "WEAK", label: "Needs Focus", count: stats.weakCount },
            {
              value: "BUILDING",
              label: "Building",
              count: stats.buildingCount,
            },
            { value: "STRONG", label: "Strong", count: stats.strongCount },
          ]}
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search topics, subjects, or exams..."
            ariaLabel="Search analytics topics and attempts"
          />

          <div className="flex items-center gap-2">
            <FilterPopover
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={activeFacetCount}
              title="Analytics Options"
              onClear={() => {
                setSubjectFilter("ALL")
                setOutputMetric("questions")
              }}
            >
              <FilterField label="Subject">
                <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                  <SelectTrigger
                    aria-label="Filter by subject"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                  >
                    <SelectValue placeholder="All Subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Subjects</SelectItem>
                      {uniqueSubjects.map((subj) => (
                        <SelectItem key={subj} value={subj}>
                          {subj}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Daily Chart Metric">
                <Select
                  value={outputMetric}
                  onValueChange={(v) => setOutputMetric(v as OutputMetric)}
                >
                  <SelectTrigger
                    aria-label="Select daily output chart metric"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                  >
                    <SelectValue placeholder="Questions Solved" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="questions">
                        Questions Solved
                      </SelectItem>
                      <SelectItem value="minutes">Minutes Studied</SelectItem>
                      <SelectItem value="accuracy">Accuracy %</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            </FilterPopover>

            <Button
              type="button"
              size="sm"
              disabled={launching}
              className="h-10 shrink-0 rounded-full px-5 text-sm font-semibold shadow-2xs"
              onClick={() => void launchFixIt()}
            >
              {launching ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Zap data-icon="inline-start" aria-hidden="true" />
              )}
              {launching ? "Building..." : "Fix-It Drill"}
            </Button>
          </div>
        </div>
      </FilterToolbar>

      {/* Modern Performance KPI Row */}
      <section
        aria-label="Performance"
        className="grid grid-cols-2 gap-3.5 xl:grid-cols-4 xl:gap-4"
      >
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold tracking-wide text-muted-foreground sm:text-sm">
              Accuracy
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md",
                accuracyTone.iconWrap
              )}
            >
              <Target className="size-4.5" strokeWidth={2} />
            </span>
          </div>
          <div>
            <p
              className={cn(
                "font-display text-3xl leading-none font-bold tracking-tight tabular-nums sm:text-4xl",
                accuracyTone.value
              )}
            >
              {attempts.length > 0 ? `${stats.accuracy}%` : "—"}
            </p>
            <p className="mt-1.5 truncate text-xs font-medium text-muted-foreground tabular-nums">
              {stats.answered > 0
                ? `Across ${stats.answered} answered Qs`
                : "Take a test to measure"}
            </p>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold tracking-wide text-muted-foreground sm:text-sm">
              Average Score
            </span>
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text"
            >
              <Award className="size-4.5" strokeWidth={2} />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <p className="font-display text-3xl leading-none font-bold tracking-tight text-accent-text tabular-nums sm:text-4xl">
                {attempts.length > 0
                  ? formatCentiMarks(stats.avgScoreCenti)
                  : "—"}
              </p>
              {attempts.length > 0 && (
                <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                  pts
                </span>
              )}
            </div>
            <p className="mt-1.5 truncate text-xs font-medium text-muted-foreground tabular-nums">
              {attempts.length > 0
                ? `From ${attempts.length} exam attempt${attempts.length === 1 ? "" : "s"}`
                : "No attempts yet"}
            </p>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold tracking-wide text-muted-foreground sm:text-sm">
              Guess Loss
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md",
                stats.totalGuessGainCenti > 0
                  ? "bg-warning-subtle text-warning"
                  : "bg-success-subtle text-success"
              )}
            >
              <TrendingDown className="size-4.5" strokeWidth={2} />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <p
                className={cn(
                  "font-display text-3xl leading-none font-bold tracking-tight tabular-nums sm:text-4xl",
                  stats.totalGuessGainCenti > 0
                    ? "text-warning"
                    : "text-success"
                )}
              >
                {formatCentiMarks(stats.totalGuessGainCenti)}
              </p>
              <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                pts
              </span>
            </div>
            <p className="mt-1.5 truncate text-xs font-medium text-muted-foreground">
              What-If no-guess gap
            </p>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold tracking-wide text-muted-foreground sm:text-sm">
              Due Reviews
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md",
                dueCount > 0
                  ? "bg-warning-subtle text-warning"
                  : "bg-success-subtle text-success"
              )}
            >
              <Layers className="size-4.5" strokeWidth={2} />
            </span>
          </div>
          <div>
            <p
              className={cn(
                "font-display text-3xl leading-none font-bold tracking-tight tabular-nums sm:text-4xl",
                dueCount > 0 ? "text-warning" : "text-success"
              )}
            >
              {dueCount}
            </p>
            <p className="mt-1.5 truncate text-xs font-medium text-muted-foreground">
              {dueCount > 0 ? "Ready in Spaced Review" : "All caught up"}
            </p>
          </div>
        </div>
      </section>

      {/* Daily Output Chart + Score Diagnostics */}
      <section
        aria-label="Activity and score diagnostics"
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col gap-5 p-4 sm:p-5 lg:col-span-7"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BarChart2
                  className="size-5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </span>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Daily Output
              </h2>
            </div>
            {dailyOutput.length > 0 && (
              <Badge
                variant="accent"
                className="rounded-full px-3 py-1 text-xs font-semibold tabular-nums sm:text-sm"
              >
                {outputMetric === "minutes"
                  ? `${totalMinutes.toLocaleString()} min total`
                  : `${totalSolved.toLocaleString()} Qs total`}
              </Badge>
            )}
          </div>

          {dailyOutput.length === 0 ? (
            <EmptyState
              icon={<BarChart2 aria-hidden="true" />}
              title="No activity yet"
              description="Solve practice questions to unlock your daily output trend."
              action={
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-full px-5 text-sm font-semibold"
                >
                  <Link href="/quick-practice">Start practice</Link>
                </Button>
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col gap-4 border-t border-border/70 pt-4">
              {activePoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/35 px-3.5 py-2.5 text-xs sm:text-sm">
                  <div className="flex items-center gap-2.5 font-semibold text-foreground tabular-nums">
                    <span>{activePoint.dateIso}</span>
                    <Separator
                      orientation="vertical"
                      className="h-4 bg-border"
                    />
                    <span className="text-accent-text">
                      {activePoint.questionsSolved} Qs
                    </span>
                  </div>
                  <span className="font-medium text-muted-foreground tabular-nums">
                    {activePoint.minutesStudied} min studied ·{" "}
                    {activePoint.accuracy}% acc
                  </span>
                </div>
              )}

              <div
                className="relative grid h-48 grid-cols-12 gap-2 sm:h-52"
                role="group"
                aria-label="Daily output chart"
              >
                <div
                  className="col-span-1 flex flex-col justify-between pb-6 text-right text-xs font-semibold text-muted-foreground tabular-nums"
                  aria-hidden="true"
                >
                  <span>{maxDaily}</span>
                  <span>{Math.round(maxDaily / 2)}</span>
                  <span>0</span>
                </div>

                <div className="relative col-span-11 flex items-end gap-1.5 sm:gap-2">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
                  >
                    <Separator className="border-dashed bg-border/60" />
                    <Separator className="border-dashed bg-border/60" />
                    <Separator className="bg-border" />
                  </div>

                  {dailyOutput.map((point, idx) => {
                      const isSelected = activePoint?.dateIso === point.dateIso
                      const isLatest = idx === dailyOutput.length - 1
                      const val = getMetricValue(point)
                      const pct =
                        val > 0
                          ? Math.max(8, Math.round((val / maxDaily) * 100))
                          : 0
                      return (
                        <Tooltip key={point.dateIso}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              aria-label={`${point.dateIso}: ${point.questionsSolved} questions, ${point.minutesStudied} minutes, ${point.accuracy}% accuracy`}
                              onClick={() => setSelectedDateIso(point.dateIso)}
                              className={cn(
                                "relative flex h-full min-w-0 flex-1 flex-col items-center gap-1.5 rounded-md transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                isSelected && "bg-accent/35"
                              )}
                            >
                              <div className="flex w-full flex-1 items-end justify-center pt-6">
                                <div
                                  style={
                                    val > 0
                                      ? { height: `${pct}%` }
                                      : undefined
                                  }
                                  className={cn(
                                    "relative w-full max-w-10 rounded-t-lg transition-colors duration-150 ease-out",
                                    val === 0
                                      ? "h-0.5 bg-border"
                                      : isSelected || isLatest
                                        ? "bg-primary"
                                        : "bg-primary/35 hover:bg-primary/65"
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold tabular-nums",
                                      val === 0
                                        ? "text-muted-foreground"
                                        : isSelected
                                          ? "text-accent-text"
                                          : "text-foreground"
                                    )}
                                  >
                                    {val}
                                  </span>
                                </div>
                              </div>
                              <span
                                className={cn(
                                  "flex h-5 items-center text-xs font-medium tabular-nums",
                                  isSelected || isLatest
                                    ? "font-semibold text-accent-text"
                                    : "text-muted-foreground"
                                )}
                              >
                                {point.dayLabel}
                              </span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="text-sm font-semibold">
                              {point.dateIso}
                            </p>
                            <p className="text-xs font-medium opacity-90">
                              {point.questionsSolved} Qs ·{" "}
                              {point.minutesStudied} min · {point.accuracy}%
                            </p>
                          </TooltipContent>
                        </Tooltip>
                      )
                    })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Score Diagnostics Card */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-5 p-4 sm:p-5 lg:col-span-5"
          )}
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                <AlertTriangle
                  className="size-5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </span>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Score Diagnostics
              </h2>
            </div>

            <dl className="flex flex-col gap-3 border-t border-border/70 pt-4">
              <div className="flex flex-col gap-1.5 rounded-md border border-border/70 border-l-4 border-l-warning bg-muted/25 px-4 py-3.5">
                <dt className="text-xs font-semibold text-muted-foreground sm:text-sm">
                  Loss from low-confidence guesses
                </dt>
                <dd className="flex items-baseline gap-1.5 font-display text-2xl font-bold tracking-tight text-warning tabular-nums sm:text-3xl">
                  {formatCentiMarks(stats.totalGuessGainCenti)}
                  <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                    pts
                  </span>
                </dd>
              </div>
              <div className="flex flex-col gap-1.5 rounded-md border border-border/70 border-l-4 border-l-destructive bg-muted/25 px-4 py-3.5">
                <dt className="text-xs font-semibold text-muted-foreground sm:text-sm">
                  Loss from changed answers
                </dt>
                <dd className="flex items-baseline gap-1.5 font-display text-2xl font-bold tracking-tight text-destructive-text tabular-nums sm:text-3xl">
                  {formatCentiMarks(stats.totalSecondThoughtLossCenti)}
                  <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                    pts
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          <Button
            type="button"
            size="sm"
            className="h-11 w-full rounded-full text-sm font-semibold shadow-2xs"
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
        </div>
      </section>

      {/* Topic Mastery & Recent Attempts */}
      <section
        className="grid grid-cols-1 gap-5 lg:grid-cols-2"
        aria-label="Topics and attempts"
      >
        {/* Topic Mastery Card */}
        <div
          className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <Target className="size-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Topic Mastery
              </h2>
            </div>
            {stats.needsWorkCount > 0 && (
              <Badge
                variant="warning"
                className="rounded-full px-3 py-0.5 text-xs font-semibold tabular-nums"
              >
                {stats.needsWorkCount} need focus
              </Badge>
            )}
          </div>

          {filteredTopics.length === 0 ? (
            <EmptyState
              icon={<Target aria-hidden="true" />}
              title={
                mastery.length === 0
                  ? "No topic results yet"
                  : "No matching topics"
              }
              description={
                mastery.length === 0
                  ? "Take an exam or quick practice to map your topic mastery."
                  : "Try clearing your search or mastery filter."
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col divide-y divide-border/60 border-t border-border/70">
              {filteredTopics.map((m) => {
                const tone = getMasteryTone(m.masteryScore)
                return (
                  <div
                    key={m.topicId}
                    className="flex flex-col gap-2 py-3.5 first:pt-4 last:pb-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                          {m.topicName}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                          {m.subjectName} · {m.totalCorrect}/{m.totalAnswered}{" "}
                          correct
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums",
                          tone.badgeClass
                        )}
                      >
                        {m.masteryScore}%
                      </Badge>
                    </div>
                    <Progress
                      value={m.masteryScore}
                      label={m.topicName}
                      className="h-2 rounded-full"
                      indicatorClassName={tone.barClass}
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Attempts Card */}
        <div
          className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <History
                  className="size-5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </span>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Recent Attempts
              </h2>
            </div>
            {filteredAttempts.length > 0 && (
              <span className="text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                {filteredAttempts.length} total
              </span>
            )}
          </div>

          {filteredAttempts.length === 0 ? (
            <EmptyState
              icon={<History aria-hidden="true" />}
              title={
                attempts.length === 0
                  ? "No completed attempts"
                  : "No matching attempts"
              }
              description={
                attempts.length === 0
                  ? "Completed model tests and drills will show up here for review."
                  : "Try another search keyword to find past exam attempts."
              }
              action={
                attempts.length === 0 ? (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-full px-5 text-sm font-semibold"
                  >
                    <Link href="/exams">Browse exams</Link>
                  </Button>
                ) : undefined
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col gap-2 border-t border-border/70 pt-4">
              {filteredAttempts.slice(0, 8).map((att) => (
                <Link
                  key={att.id}
                  href={`/exams/${att.examId}`}
                  className="group flex items-center justify-between gap-3 rounded-md border border-border/60 bg-muted/20 px-4 py-3 transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/45 hover:shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-accent-text sm:text-base">
                      {att.examTitle}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                      {att.totalCorrect} correct · {att.totalWrong} wrong ·{" "}
                      {att.totalSkipped} skipped
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant="accent"
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                    >
                      {formatCentiMarks(att.finalScoreCenti)} pts
                    </Badge>
                    <ChevronRight
                      className="size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
