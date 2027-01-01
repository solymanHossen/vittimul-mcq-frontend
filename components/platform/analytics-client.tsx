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
  FilterChipsRow,
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  ArrowRight,
  Award,
  BarChart2,
  ChevronRight,
  Clock,
  History,
  Target,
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
type Timeframe = "7D" | "30D" | "ALL"

const EMPTY_ATTEMPTS: AttemptRow[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_DAILY: DailyOutputPoint[] = []

function getMasteryTone(score: number) {
  if (score >= 75) {
    return {
      label: "Strong",
      badgeVariant: "success" as const,
      textClass: "text-success",
      barClass: "bg-success",
    }
  }
  if (score >= 70) {
    return {
      label: "Solid",
      badgeVariant: "accent" as const,
      textClass: "text-accent-text",
      barClass: "bg-primary",
    }
  }
  if (score >= 60) {
    return {
      label: "Building",
      badgeVariant: "warning" as const,
      textClass: "text-warning",
      barClass: "bg-warning",
    }
  }
  return {
    label: "Weak",
    badgeVariant: "destructive" as const,
    textClass: "text-destructive-text",
    barClass: "bg-destructive",
  }
}

function getDailyMetricValue(
  point: DailyOutputPoint,
  metric: OutputMetric
): number {
  if (metric === "minutes") return point.minutesStudied
  if (metric === "accuracy") return point.accuracy
  return point.questionsSolved
}

export function AnalyticsClient() {
  const router = useRouter()
  const [launching, setLaunching] = useState(false)
  const [timeframe, setTimeframe] = useState<Timeframe>("7D")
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

  const windowedDaily = useMemo(() => {
    if (timeframe === "7D") return dailyOutput.slice(-7)
    if (timeframe === "30D") return dailyOutput.slice(-30)
    return dailyOutput
  }, [dailyOutput, timeframe])

  const stats = useMemo(() => {
    const totalCorrect = attempts.reduce((s, a) => s + a.totalCorrect, 0)
    const totalWrong = attempts.reduce((s, a) => s + a.totalWrong, 0)
    const totalSkipped = attempts.reduce((s, a) => s + a.totalSkipped, 0)
    const answered = totalCorrect + totalWrong
    const totalQuestions = answered + totalSkipped
    const accuracy =
      answered > 0 ? Math.round((totalCorrect / answered) * 100) : 0
    const correctShare =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0
    const wrongShare =
      totalQuestions > 0 ? Math.round((totalWrong / totalQuestions) * 100) : 0
    const skippedShare =
      totalQuestions > 0 ? Math.round((totalSkipped / totalQuestions) * 100) : 0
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
      totalCorrect,
      totalWrong,
      totalSkipped,
      correctShare,
      wrongShare,
      skippedShare,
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

  const peakPoint = useMemo(() => {
    if (windowedDaily.length === 0) return null
    return windowedDaily.reduce<DailyOutputPoint | null>((best, curr) => {
      if (!best) return curr
      return getDailyMetricValue(curr, outputMetric) >
        getDailyMetricValue(best, outputMetric)
        ? curr
        : best
    }, null)
  }, [windowedDaily, outputMetric])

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
      BUILDING: "Building (40-69%)",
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
          <Skeleton className="h-12 w-64 rounded-xl" />
          <Skeleton className="h-10 w-60 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-[20px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-[20px] lg:col-span-8" />
          <Skeleton className="h-80 rounded-[20px] lg:col-span-4" />
        </div>
      </div>
    )
  }

  const maxDaily = Math.max(
    1,
    outputMetric === "accuracy" ? 100 : 1,
    ...windowedDaily.map((d) => getDailyMetricValue(d, outputMetric))
  )
  const totalSolved = windowedDaily.reduce((s, d) => s + d.questionsSolved, 0)
  const totalMinutes = windowedDaily.reduce((s, d) => s + d.minutesStudied, 0)
  const studyTimeDisplay =
    totalMinutes >= 60
      ? `${(totalMinutes / 60).toFixed(1)}h`
      : `${totalMinutes}m`
  const timeframeHint =
    timeframe === "7D"
      ? "Last 7 days"
      : timeframe === "30D"
        ? "Last 30 days"
        : "All recorded days"

  const latestPoint = windowedDaily[windowedDaily.length - 1]
  const activePoint =
    windowedDaily.find((d) => d.dateIso === selectedDateIso) ?? latestPoint

  const accuracyTone =
    attempts.length === 0
      ? "primary"
      : stats.accuracy >= 70
        ? "success"
        : stats.accuracy >= 40
          ? "warning"
          : "destructive"

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Analytics"
        subtitle="Deep insights into accuracy, pacing, and weak subjects."
        actions={
          <FilterSegmentGroup
            value={timeframe}
            onValueChange={(v) => setTimeframe(v as Timeframe)}
            ariaLabel="Timeframe filter"
            options={[
              { value: "7D", label: "7 Days" },
              { value: "30D", label: "30 Days" },
              { value: "ALL", label: "All Time" },
            ]}
          />
        }
      />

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

      {/* 4-Column StatCard KPI Strip */}
      <section
        aria-label="Performance"
        className="grid grid-cols-2 gap-3.5 xl:grid-cols-4 xl:gap-4"
      >
        <StatCard
          label="Avg Score"
          value={
            attempts.length > 0 ? formatCentiMarks(stats.avgScoreCenti) : "—"
          }
          unit={attempts.length > 0 ? "pts" : undefined}
          hint={
            attempts.length > 0
              ? `${attempts.length} exam attempt${attempts.length === 1 ? "" : "s"}`
              : "No attempts yet"
          }
          icon={<Award />}
          tone="primary"
        />
        <StatCard
          label="Accuracy"
          value={attempts.length > 0 ? `${stats.accuracy}%` : "—"}
          hint={
            stats.totalCorrect > 0
              ? `${stats.totalCorrect} correct`
              : "Take a test to measure"
          }
          icon={<Target />}
          tone={accuracyTone}
        />
        <StatCard
          label="Study Time"
          value={studyTimeDisplay}
          hint={timeframeHint}
          icon={<Clock />}
          tone="default"
        />
        <StatCard
          label="Solved"
          value={totalSolved.toLocaleString()}
          hint="Total MCQs"
          icon={<BarChart2 />}
          tone="warning"
        />
      </section>

      {/* Main 2-Column Bento: Topic Mastery Breakdown + Score Diagnostics */}
      <section
        aria-label="Topic mastery and score diagnostics"
        className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch"
      >
        {/* Left: Topic Mastery Breakdown */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col gap-4 p-5 sm:p-6 lg:col-span-8"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
              Topic Mastery Breakdown
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {stats.needsWorkCount > 0 && (
                <Badge variant="warning" className="tabular-nums">
                  {stats.needsWorkCount} need focus
                </Badge>
              )}
              {dueCount > 0 && (
                <Badge variant="accent" className="tabular-nums">
                  {dueCount} due reviews
                </Badge>
              )}
              <Badge variant="outline">Click topic to drill</Badge>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <FilterSegmentGroup
              value={masteryTier}
              onValueChange={(v) => setMasteryTier(v as MasteryTier)}
              ariaLabel="Topic mastery filter"
              options={[
                { value: "ALL", label: "All", count: mastery.length },
                { value: "WEAK", label: "Weak", count: stats.weakCount },
                {
                  value: "BUILDING",
                  label: "Building",
                  count: stats.buildingCount,
                },
                { value: "STRONG", label: "Strong", count: stats.strongCount },
              ]}
            />

            <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
              <FilterSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search topics or exams..."
                ariaLabel="Search analytics topics and attempts"
                className="h-9 rounded-xl border-border/70 bg-muted/40 shadow-none"
              />
              <FilterPopover
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                activeCount={activeFacetCount}
                title="Analytics Options"
                className="h-9 rounded-xl"
                onClear={() => {
                  setSubjectFilter("ALL")
                  setOutputMetric("questions")
                }}
              >
                <FilterField label="Subject">
                  <Select
                    value={subjectFilter}
                    onValueChange={setSubjectFilter}
                  >
                    <SelectTrigger
                      aria-label="Filter by subject"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
            </div>
          </div>

          {activeChips.length > 0 && (
            <FilterChipsRow chips={activeChips} onResetAll={resetAllFilters} />
          )}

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
            <div className="flex flex-col gap-2 pt-1">
              {filteredTopics.map((m) => {
                const tone = getMasteryTone(m.masteryScore)
                return (
                  <Link
                    key={m.topicId}
                    href={`/quick-practice?q=${encodeURIComponent(m.topicName)}`}
                    className="group -mx-2 flex flex-col gap-1.5 rounded-xl px-2 py-1.5 transition-colors duration-150 hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-bold text-foreground transition-colors group-hover:text-accent-text">
                          {m.topicName}
                        </span>
                        <Badge
                          variant={tone.badgeVariant}
                          className="shrink-0"
                        >
                          {tone.label}
                        </Badge>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-sm font-extrabold tabular-nums",
                          tone.textClass
                        )}
                      >
                        {m.masteryScore}%
                      </span>
                    </div>
                    <Progress
                      value={m.masteryScore}
                      label={m.topicName}
                      className="h-2.5 rounded-full"
                      indicatorClassName={tone.barClass}
                    />
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Score Diagnostics */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col justify-between gap-5 p-5 sm:p-6 lg:col-span-4"
          )}
        >
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
              Score Diagnostics
            </h2>

            <dl className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-success-subtle px-4 py-3">
                <dt className="text-sm font-bold text-success">
                  Correct Answers
                </dt>
                <dd className="text-sm font-extrabold text-success tabular-nums">
                  {stats.totalCorrect} ({stats.correctShare}%)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-destructive-subtle px-4 py-3">
                <dt className="text-sm font-bold text-destructive-text">
                  Wrong Answers
                </dt>
                <dd className="text-sm font-extrabold text-destructive-text tabular-nums">
                  {stats.totalWrong} ({stats.wrongShare}%)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3">
                <dt className="text-sm font-bold text-muted-foreground">
                  Skipped
                </dt>
                <dd className="text-sm font-extrabold text-foreground tabular-nums">
                  {stats.totalSkipped} ({stats.skippedShare}%)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/65 px-4 py-3">
                <dt className="text-sm font-bold text-muted-foreground">
                  Guess loss
                </dt>
                <dd
                  className={cn(
                    "text-sm font-extrabold tabular-nums",
                    stats.totalGuessGainCenti > 0
                      ? "text-destructive-text"
                      : "text-foreground"
                  )}
                >
                  {stats.totalGuessGainCenti > 0
                    ? `-${formatCentiMarks(stats.totalGuessGainCenti)} pts`
                    : "0.00 pts"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/65 px-4 py-3">
                <dt className="text-sm font-bold text-muted-foreground">
                  Changed answers loss
                </dt>
                <dd
                  className={cn(
                    "text-sm font-extrabold tabular-nums",
                    stats.totalSecondThoughtLossCenti > 0
                      ? "text-warning"
                      : "text-foreground"
                  )}
                >
                  {stats.totalSecondThoughtLossCenti > 0
                    ? `-${formatCentiMarks(stats.totalSecondThoughtLossCenti)} pts`
                    : "0.00 pts"}
                </dd>
              </div>
            </dl>
          </div>

          <Button
            type="button"
            className="h-11 w-full rounded-xl font-bold"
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

      {/* Secondary Row: Daily Output Chart + Recent Attempts */}
      <section
        aria-label="Daily output and recent attempts"
        className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch"
      >
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col gap-4 p-5 sm:p-6 lg:col-span-7"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Daily Output
              </h2>
              {windowedDaily.length > 0 && (
                <Badge variant="accent" className="tabular-nums">
                  {outputMetric === "minutes"
                    ? `${totalMinutes.toLocaleString()} min total`
                    : `${totalSolved.toLocaleString()} Qs total`}
                </Badge>
              )}
            </div>
            {peakPoint && getDailyMetricValue(peakPoint, outputMetric) > 0 && (
              <Badge variant="success" className="tabular-nums">
                {outputMetric === "minutes"
                  ? `Peak: ${peakPoint.dayLabel} ${peakPoint.minutesStudied} min`
                  : outputMetric === "accuracy"
                    ? `Peak: ${peakPoint.dayLabel} ${peakPoint.accuracy}% acc`
                    : `Peak: ${peakPoint.dayLabel} ${peakPoint.questionsSolved} Qs (${peakPoint.accuracy}% acc)`}
              </Badge>
            )}
          </div>

          {windowedDaily.length === 0 ? (
            <EmptyState
              icon={<BarChart2 aria-hidden="true" />}
              title="No activity yet"
              description="Solve practice questions to unlock your daily output trend."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/quick-practice">Start practice</Link>
                </Button>
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col gap-4">
              {activePoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/45 px-4 py-2.5 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 font-bold text-foreground tabular-nums">
                    <span>{activePoint.dateIso}</span>
                    <Badge variant="accent" className="tabular-nums">
                      {activePoint.questionsSolved} Qs
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 font-semibold text-muted-foreground tabular-nums">
                    <span>{activePoint.minutesStudied} min studied</span>
                    <span>{activePoint.accuracy}% acc</span>
                  </div>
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
                    <div className="border-t border-dashed border-border/60" />
                    <div className="border-t border-dashed border-border/60" />
                    <div className="border-t border-border" />
                  </div>

                  {windowedDaily.map((point) => {
                    const isSelected = activePoint?.dateIso === point.dateIso
                    const isPeak =
                      peakPoint?.dateIso === point.dateIso &&
                      getDailyMetricValue(point, outputMetric) > 0
                    const val = getDailyMetricValue(point, outputMetric)
                    const pct =
                      val > 0
                        ? Math.max(12, Math.round((val / maxDaily) * 100))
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
                              "relative flex h-full min-w-0 flex-1 flex-col items-center gap-2 rounded-xl px-1 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              isSelected && "bg-accent/30"
                            )}
                          >
                            <div className="flex w-full flex-1 items-end justify-center pt-6">
                              <div
                                style={
                                  val > 0 ? { height: `${pct}%` } : undefined
                                }
                                className={cn(
                                  "relative w-full max-w-11 rounded-xl transition-all duration-150 ease-out",
                                  val === 0
                                    ? "h-1 bg-border"
                                    : isSelected || isPeak
                                      ? "bg-primary shadow-xs"
                                      : "bg-primary/20 hover:bg-primary/35"
                                )}
                              >
                                <span
                                  className={cn(
                                    "absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold tabular-nums",
                                    val === 0
                                      ? "text-muted-foreground"
                                      : isSelected || isPeak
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
                                "flex h-5 items-center text-xs font-semibold tabular-nums",
                                isSelected || isPeak
                                  ? "font-extrabold text-accent-text"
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
                            {point.questionsSolved} Qs, {point.minutesStudied}{" "}
                            min, {point.accuracy}%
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

        {/* Recent Attempts */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col gap-4 p-5 sm:p-6 lg:col-span-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
              Recent Attempts
            </h2>
            {filteredAttempts.length > 0 && (
              <span className="text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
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
                  <Button asChild variant="outline" size="sm">
                    <Link href="/exams">Browse exams</Link>
                  </Button>
                ) : undefined
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredAttempts.slice(0, 6).map((att) => (
                <Link
                  key={att.id}
                  href={`/exams/${att.examId}`}
                  className="group flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3 transition-colors duration-150 ease-out hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground transition-colors group-hover:text-accent-text">
                      {att.examTitle}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                      {att.totalCorrect} correct, {att.totalWrong} wrong,{" "}
                      {att.totalSkipped} skipped
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="accent" className="tabular-nums">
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
