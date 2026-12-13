"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import api from "@/lib/api"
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
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  Radio,
  Zap,
  Database,
  Bot,
  Crown,
  Target,
  Activity,
  Award,
  Layers,
  ChevronRight,
  Clock,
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

const TRACK_FILTERS: Array<"ALL" | TargetTrack> = [
  "ALL",
  "BCS",
  "BANK",
  "NTRCA",
  "PRIMARY",
]

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

export function DashboardHubClient() {
  const router = useRouter()
  const [exams, setExams] = useState<Exam[]>([])
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  const [confusionGroups, setConfusionGroups] = useState<ConfusionGroup[]>([])
  const [dueCount, setDueCount] = useState(0)
  const [summary, setSummary] = useState<WorkspaceSummaryData>({})
  const [loading, setLoading] = useState(true)
  const [creatingMode, setCreatingMode] = useState<string | null>(null)
  const [selectedTrack, setSelectedTrack] = useState<"ALL" | TargetTrack>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [filteringExams, setFilteringExams] = useState(false)
  const examQueryCacheRef = useRef<Map<string, Exam[]>>(new Map())
  const hasHydratedExamsRef = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [examsRes, attemptsRes, curriculumRes, reviewsRes, summaryRes] =
          await Promise.all([
            api.get<{ exams: Exam[] }>("/exams"),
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
        examQueryCacheRef.current.set("ALL::", initialExams)
        hasHydratedExamsRef.current = true
        setExams(initialExams)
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

    const cacheKey = `${selectedTrack}::${debouncedSearch.toLowerCase()}`
    const cached = examQueryCacheRef.current.get(cacheKey)
    if (cached) {
      setExams(cached)
      setFilteringExams(false)
      return
    }

    const controller = new AbortController()
    const params = new URLSearchParams()
    if (selectedTrack !== "ALL") params.set("track", selectedTrack)
    if (debouncedSearch) params.set("q", debouncedSearch)
    params.set("limit", "24")

    setFilteringExams(true)
    api
      .get<{ exams: Exam[] }>(`/exams?${params.toString()}`, {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted || !Array.isArray(data?.exams)) return
        if (examQueryCacheRef.current.size >= 25) {
          const oldestKey = examQueryCacheRef.current.keys().next().value
          if (oldestKey !== undefined) {
            examQueryCacheRef.current.delete(oldestKey)
          }
        }
        examQueryCacheRef.current.set(cacheKey, data.exams)
        setExams(data.exams)
      })
      .catch(() => {
        // ignore aborted or transient filter errors while preserving local results
      })
      .finally(() => {
        if (!controller.signal.aborted) setFilteringExams(false)
      })

    return () => {
      controller.abort()
    }
  }, [selectedTrack, debouncedSearch])

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return exams.filter((exam) => {
      const trackOk =
        selectedTrack === "ALL" || exam.targetTrack === selectedTrack
      const searchOk =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        exam.type.toLowerCase().includes(q)
      return trackOk && searchOk
    })
  }, [exams, selectedTrack, searchQuery])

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
      <div className="flex flex-col gap-7" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-80 w-full rounded-3xl lg:col-span-8" />
          <Skeleton className="h-80 w-full rounded-3xl lg:col-span-4" />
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
      meta: "Timed Sprint",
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
      meta: "Ask Anything",
      icon: Bot,
      highlight: false,
    },
  ]

  return (
    <div className="flex flex-col gap-8">
      {/* Primary Quick Launch Grid */}
      <section
        aria-label="Quick launch modules"
        className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {quickActions.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-40 flex-col justify-between rounded-3xl border border-border/70 bg-card p-7 transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`flex size-12 items-center justify-center rounded-2xl transition-colors ${
                    item.highlight
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground group-hover:bg-primary group-hover:text-primary-foreground"
                  }`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="size-5 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-6">
                <h2 className="text-xl font-semibold tracking-tight text-foreground">
                  {item.label}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.meta}
                </p>
              </div>
            </Link>
          )
        })}
      </section>

      {/* Key Metrics */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total Points"
          value={displayXp}
          icon={<Target className="size-5" aria-hidden="true" />}
          className="border border-border/70"
        />
        <StatCard
          label="Accuracy"
          value={`${displayAccuracy}%`}
          icon={<Activity className="size-5" aria-hidden="true" />}
          className="border border-border/70"
        />
        <StatCard
          label="Best Score"
          value={
            metrics.totalAttempts > 0
              ? `${formatCentiMarks(metrics.bestScore)} pts`
              : "—"
          }
          icon={<Award className="size-5" aria-hidden="true" />}
          className="border border-border/70"
        />
        <StatCard
          label="Due Reviews"
          value={dueCount}
          icon={<Layers className="size-5" aria-hidden="true" />}
          className="border border-border/70"
        />
      </section>

      {/* Daily Output + Leaderboard */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="rounded-3xl border-border/70 lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between px-7 pt-7 pb-2">
            <CardTitle className="text-lg font-semibold tracking-tight">
              Daily Output
            </CardTitle>
            <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
              7 Days
            </Badge>
          </CardHeader>
          <CardContent className="px-7 pt-4 pb-7">
            <div className="relative flex h-52 items-end justify-between gap-3 px-2 pt-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-4 bottom-9 left-4 h-px bg-border"
              />
              {dailyOutput.map((point, index) => {
                const isToday = index === dailyOutput.length - 1
                const heightPct = Math.max(
                  10,
                  Math.round((point.questionsSolved / maxDailySolved) * 100)
                )
                return (
                  <div
                    key={point.dateIso}
                    className="relative z-10 flex flex-1 flex-col items-center gap-2.5"
                  >
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {point.questionsSolved > 0 ? point.questionsSolved : ""}
                    </span>
                    <div className="flex h-32 w-full items-end justify-center">
                      <div
                        title={`${point.dateIso}: ${point.questionsSolved} solved`}
                        style={{ height: `${heightPct}%` }}
                        className={`w-8 rounded-full transition-all sm:w-11 ${
                          isToday
                            ? "bg-primary"
                            : point.questionsSolved > 0
                              ? "bg-foreground/30"
                              : "bg-muted"
                        }`}
                      />
                    </div>
                    <span
                      className={`text-xs sm:text-sm ${
                        isToday
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {point.dayLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between rounded-3xl border-border/70 lg:col-span-4">
          <CardHeader className="px-7 pt-7 pb-2">
            <CardTitle className="text-lg font-semibold tracking-tight">
              Leaderboard
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-6 px-7 pt-4 pb-7">
            {topThree.length >= 3 ? (
              <div className="grid grid-cols-3 items-end gap-3 pt-4 text-center">
                {[topThree[1]!, topThree[0]!, topThree[2]!].map(
                  (entry, idx) => {
                    const rank = idx === 1 ? 1 : idx === 0 ? 2 : 3
                    return (
                      <div
                        key={entry.userId}
                        className="flex flex-col items-center gap-2"
                      >
                        {rank === 1 && (
                          <Crown className="size-4 text-foreground" />
                        )}
                        <div
                          className={`relative flex items-center justify-center rounded-full border border-border font-semibold ${
                            rank === 1
                              ? "size-16 bg-primary text-base text-primary-foreground"
                              : "size-12 bg-secondary text-sm text-foreground"
                          }`}
                        >
                          {getInitials(entry.name)}
                          <span className="absolute -bottom-1.5 flex size-5 items-center justify-center rounded-full border border-background bg-foreground text-xs font-semibold text-background">
                            {rank}
                          </span>
                        </div>
                        <p className="mt-1 w-full truncate text-sm font-medium text-foreground">
                          {entry.name}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {entry.points} pts
                        </p>
                      </div>
                    )
                  }
                )}
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No leaderboard data yet
              </p>
            )}

            <div className="flex flex-col gap-3">
              {summary.currentUserEntry && (
                <div className="flex items-center justify-between rounded-2xl border border-border bg-secondary/45 px-4 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {getInitials(summary.currentUserEntry.name)}
                    </span>
                    <span className="truncate font-medium text-foreground">
                      {summary.currentUserEntry.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    #{summary.rank ?? "—"} · {summary.currentUserEntry.points}{" "}
                    pts
                  </span>
                </div>
              )}

              <Button asChild variant="outline" className="h-11 w-full rounded-full">
                <Link href="/leaderboard">
                  Full Leaderboard
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Focused Drill Modes */}
      <section
        aria-label="Study modes"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-border/70 bg-card p-7">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Fix-It Drill
            </h2>
            <p className="text-sm text-muted-foreground">6 missed questions</p>
          </div>
          <Button
            size="lg"
            className="h-12 w-full rounded-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          >
            {creatingMode === "FIX_IT_CUSTOM"
              ? "Building..."
              : "Launch Fix-It Drill"}
            <ArrowRight className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-border/70 bg-card p-7">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Due Micro-Drill
            </h2>
            <p className="text-sm text-muted-foreground">
              {dueCount} due cards
            </p>
          </div>
          <Button
            size="lg"
            className="h-12 w-full rounded-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("MICRO_DRILL")}
          >
            {creatingMode === "MICRO_DRILL"
              ? "Building..."
              : "Start Micro-Drill"}
            <ArrowRight className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-border/70 bg-card p-7">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Review Deck
            </h2>
            <p className="text-sm text-muted-foreground">Spaced flashcards</p>
          </div>
          <Button asChild size="lg" className="h-12 w-full rounded-full">
            <Link href="/practice">
              Open Review Deck
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Exams */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Exams
            </h2>
            {filteringExams && (
              <span className="text-xs font-medium text-muted-foreground">
                Updating...
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-88">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="h-12 rounded-full pl-11"
            />
          </div>
        </div>

        <ToggleGroup
          type="single"
          value={selectedTrack}
          onValueChange={(value) => {
            if (value) setSelectedTrack(value as (typeof TRACK_FILTERS)[number])
          }}
          spacing={2}
          className="flex-wrap"
          aria-label="Filter by exam track"
        >
          {TRACK_FILTERS.map((track) => (
            <ToggleGroupItem
              key={track}
              value={track}
              className="h-10 rounded-full bg-secondary px-5 text-sm font-medium text-secondary-foreground hover:bg-accent data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              {track}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {filteredExams.length === 0 ? (
          <EmptyState
            icon={<Search className="size-5" />}
            title="No matching exams found"
            description="Try switching the track filter or clearing your search."
            action={
              <Button
                variant="outline"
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
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredExams.map((exam) => (
              <div
                key={exam.id}
                className="flex flex-col justify-between gap-6 rounded-3xl border border-border/70 bg-card p-7"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">
                      {exam.type.replaceAll("_", " ")}
                    </Badge>
                    <Badge variant="outline">{exam.targetTrack}</Badge>
                  </div>
                  <h3 className="text-xl font-semibold tracking-tight text-foreground">
                    {exam.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {exam.questionIds.length} Questions · {exam.durationMin} min
                    · +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                    {formatCentiMarks(exam.negativeMarkCenti)}
                  </p>
                </div>

                <div>
                  <Button asChild size="lg" className="h-12 w-full rounded-full sm:w-auto sm:px-7">
                    <Link href={`/exams/${exam.id}`}>
                      Enter Exam Room
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Topic Mastery & Comparison Notes */}
      {(mastery.length > 0 || confusionGroups.length > 0) && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="rounded-3xl border-border/70">
            <CardHeader className="px-7 pt-7">
              <CardTitle className="text-lg font-semibold tracking-tight">
                Topic Mastery
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 px-7 pb-7">
              {mastery.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  No topic mastery data yet
                </p>
              ) : (
                mastery.map((m) => (
                  <div key={m.topicId} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-foreground">
                        {m.topicName}
                      </span>
                      <span className="font-mono text-muted-foreground">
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

          <Card className="rounded-3xl border-border/70">
            <CardHeader className="px-7 pt-7">
              <CardTitle className="text-lg font-semibold tracking-tight">
                Comparison Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-7 pb-7">
              {confusionGroups.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  No comparison notes yet
                </p>
              ) : (
                confusionGroups.map((cg) => (
                  <div
                    key={cg.id}
                    className="rounded-2xl border border-border/70 bg-secondary/40 p-5"
                  >
                    <p className="text-base font-semibold text-foreground">
                      {cg.title}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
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
                className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card p-5 transition-colors hover:bg-secondary/40"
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
