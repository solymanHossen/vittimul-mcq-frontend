"use client"

import { useEffect, useMemo, useState } from "react"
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
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ArrowRight,
  Search,
  Radio,
  Zap,
  Database,
  Bot,
  Crown,
  Target,
  Activity,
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
        setExams(examsRes.data.exams ?? [])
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
      <div className="flex flex-col gap-8" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-64 w-full rounded-3xl lg:col-span-8" />
          <Skeleton className="h-64 w-full rounded-3xl lg:col-span-4" />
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

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow="Your learning space"
        title="Make room for progress."
        description="Build a steady rhythm with focused practice, thoughtful review, and exams that meet you where you are."
        actions={
          <Button asChild>
            <Link href="/quick-practice">
              Start practicing <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        }
      />
      {/* 4 Quick-Launch Action Cards (Matches Reference Logic in Neutral Theme) */}
      <section
        aria-label="Quick launch modules"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Link
          href="/exams"
          className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 transition-all hover:border-primary/30 hover:shadow-sm"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Radio className="h-5 w-5" />
          </span>
          <div className="mt-5">
            <h2 className="text-base font-medium tracking-tight text-foreground">
              Live Exams
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {liveCount} Ongoing Modules
            </p>
          </div>
        </Link>

        <Link
          href="/quick-practice"
          className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 transition-all hover:border-primary/30 hover:shadow-sm"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <Zap className="h-5 w-5" />
          </span>
          <div className="mt-5">
            <h2 className="text-base font-medium tracking-tight text-foreground">
              Quick Practice
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Start a Session
            </p>
          </div>
        </Link>

        <Link
          href="/question-bank"
          className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 transition-all hover:border-primary/30 hover:shadow-sm"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <Database className="h-5 w-5" />
          </span>
          <div className="mt-5">
            <h2 className="text-base font-medium tracking-tight text-foreground">
              Question Bank
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {totalBankQuestions.toLocaleString()} Questions
            </p>
          </div>
        </Link>

        <Link
          href="/ai-tutor"
          className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 transition-all hover:border-primary/30 hover:shadow-sm"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <Bot className="h-5 w-5" />
          </span>
          <div className="mt-5">
            <h2 className="text-base font-medium tracking-tight text-foreground">
              AI Tutor
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Learn from AI
            </p>
          </div>
        </Link>
      </section>

      {/* Daily Output + Leaderboard Podium Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8">
          <Card className="rounded-3xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-base font-medium">
                  Daily Output
                </CardTitle>
                <CardDescription className="text-sm">
                  Questions solved over the last 7 days
                </CardDescription>
              </div>
              <Badge variant="secondary" className="rounded-full text-xs">
                Last 7 days
              </Badge>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="relative flex h-36 items-end justify-between gap-2 px-2 pt-6">
                <div
                  aria-hidden
                  className="pointer-events-none absolute right-6 bottom-9 left-6 h-px bg-border"
                />
                {dailyOutput.map((point, index) => {
                  const isToday = index === dailyOutput.length - 1
                  const heightPct = Math.max(
                    12,
                    Math.round((point.questionsSolved / maxDailySolved) * 100)
                  )
                  return (
                    <div
                      key={point.dateIso}
                      className="relative z-10 flex flex-1 flex-col items-center gap-2"
                    >
                      <span className="text-xs font-medium text-muted-foreground">
                        {point.questionsSolved > 0 ? point.questionsSolved : ""}
                      </span>
                      <div className="flex h-16 w-full items-end justify-center">
                        <div
                          title={`${point.dateIso}: ${point.questionsSolved} solved`}
                          style={{ height: `${heightPct}%` }}
                          className={`w-7 rounded-full transition-all ${
                            isToday
                              ? "bg-primary"
                              : point.questionsSolved > 0
                                ? "bg-foreground/30"
                                : "bg-muted"
                          }`}
                        />
                      </div>
                      <span
                        className={`text-xs ${
                          isToday
                            ? "font-medium text-foreground"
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-3xl border border-border bg-card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <Target className="h-5 w-5" />
              </span>
              <div className="text-right">
                <p className="text-2xl font-medium tracking-tight text-foreground">
                  {displayXp}
                </p>
                <p className="text-xs text-muted-foreground">Total Points</p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-3xl border border-border bg-card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <Activity className="h-5 w-5" />
              </span>
              <div className="text-right">
                <p className="text-2xl font-medium tracking-tight text-foreground">
                  {displayAccuracy}%
                </p>
                <p className="text-xs text-muted-foreground">Accuracy</p>
              </div>
            </div>
          </div>
        </div>

        {/* Leaderboard Podium Widget */}
        <Card className="flex flex-col justify-between rounded-3xl lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Leaderboard</CardTitle>
            <CardDescription className="text-sm">
              Top active performers this week
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-5 pt-2">
            {topThree.length >= 3 ? (
              <div className="grid grid-cols-3 items-end gap-2 pt-3 text-center">
                {[topThree[1]!, topThree[0]!, topThree[2]!].map(
                  (entry, idx) => {
                    const rank = idx === 1 ? 1 : idx === 0 ? 2 : 3
                    return (
                      <div
                        key={entry.userId}
                        className="flex flex-col items-center gap-1.5"
                      >
                        {rank === 1 && (
                          <Crown className="h-4 w-4 text-foreground" />
                        )}
                        <div
                          className={`relative flex items-center justify-center rounded-full border border-border font-medium ${
                            rank === 1
                              ? "h-14 w-14 bg-primary text-sm text-primary-foreground"
                              : "h-11 w-11 bg-secondary text-xs text-foreground"
                          }`}
                        >
                          {getInitials(entry.name)}
                          <span className="absolute -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-background bg-foreground text-xs font-medium text-background">
                            {rank}
                          </span>
                        </div>
                        <p className="mt-1 w-full truncate text-xs font-medium text-foreground">
                          {entry.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {entry.points} pts
                        </p>
                      </div>
                    )
                  }
                )}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Complete an exam or battle to appear on the podium.
              </p>
            )}

            <div className="flex flex-col gap-3">
              {summary.currentUserEntry && (
                <div className="flex items-center justify-between rounded-2xl border border-border bg-secondary/50 px-3.5 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
                      {getInitials(summary.currentUserEntry.name)}
                    </span>
                    <span className="truncate font-medium text-foreground">
                      {summary.currentUserEntry.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    #{summary.rank ?? "—"} · {summary.currentUserEntry.points}{" "}
                    pts
                  </span>
                </div>
              )}

              <Link
                href="/leaderboard"
                className="flex items-center justify-center gap-1 text-xs font-medium text-foreground hover:underline"
              >
                View Full Leaderboard
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Adaptive Study Modes (Preserves Signature Vittimul Drills) */}
      <section
        aria-label="Study modes"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-6 text-center">
          <div className="flex flex-col gap-3">
            <Badge variant="default">Mistake Practice</Badge>
            <h2 className="text-xl font-medium tracking-tight text-foreground">
              Fix-It Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              6 targeted questions
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Practice the questions you missed most so weak areas improve fast.
            </p>
          </div>
          <Button
            size="lg"
            className="mt-6 w-full rounded-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          >
            {creatingMode === "FIX_IT_CUSTOM"
              ? "Building..."
              : "Launch Fix-It Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-6 text-center">
          <div className="flex flex-col gap-3">
            <Badge variant="default">Timed Sprint</Badge>
            <h2 className="text-xl font-medium tracking-tight text-foreground">
              Due Micro-Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              {dueCount} due cards ready
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Take a short timed test built from your scheduled review queue.
            </p>
          </div>
          <Button
            size="lg"
            className="mt-6 w-full rounded-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("MICRO_DRILL")}
          >
            {creatingMode === "MICRO_DRILL"
              ? "Building..."
              : "Start Micro-Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-6 text-center">
          <div className="flex flex-col gap-3">
            <Badge variant="default">Daily Review</Badge>
            <h2 className="text-xl font-medium tracking-tight text-foreground">
              Review Deck
            </h2>
            <p className="text-sm font-medium text-foreground">
              Flashcards &amp; explanations
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Go through due questions one by one and rate how well you recall
              them.
            </p>
          </div>
          <Link href="/practice" className="mt-6 w-full">
            <Button size="lg" className="w-full rounded-full">
              Open Review Deck
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Metrics Row */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard label="Exams Completed" value={metrics.totalAttempts} />
        <StatCard
          label="Best Score"
          value={
            metrics.totalAttempts > 0
              ? `${formatCentiMarks(metrics.bestScore)} pts`
              : "—"
          }
        />
        <StatCard
          label="Overall Accuracy"
          value={metrics.totalAttempts > 0 ? `${metrics.accuracy}%` : "—"}
        />
        <StatCard label="Due Cards" value={dueCount} />
      </section>

      {/* Recent Activities */}
      {recentActivities.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium tracking-tight text-foreground">
              Recent Activities
            </h2>
            <Link
              href="/analytics"
              className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              Full analytics
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recentActivities.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-secondary/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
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

      {/* Exam Catalog */}
      <section className="flex flex-col gap-6 border-t border-border pt-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-medium tracking-tight text-foreground">
              Exams
            </h2>
            <p className="text-sm text-muted-foreground">
              Filter by track or search by exam title.
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="rounded-full pl-11"
            />
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by exam track"
        >
          {TRACK_FILTERS.map((track) => (
            <button
              key={track}
              type="button"
              onClick={() => setSelectedTrack(track)}
              aria-pressed={selectedTrack === track}
              className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                selectedTrack === track
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-accent"
              }`}
            >
              {track}
            </button>
          ))}
        </div>

        {filteredExams.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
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
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {filteredExams.map((exam) => (
              <div
                key={exam.id}
                className="flex flex-col justify-between gap-6 rounded-3xl border border-border bg-card p-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">
                      {exam.type.replaceAll("_", " ")}
                    </Badge>
                    <Badge variant="outline">{exam.targetTrack}</Badge>
                  </div>
                  <h3 className="text-lg font-medium tracking-tight text-foreground">
                    {exam.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {exam.questionIds.length} Questions · {exam.durationMin} min
                    · +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                    {formatCentiMarks(exam.negativeMarkCenti)}
                  </p>
                </div>

                <div>
                  <Link href={`/exams/${exam.id}`}>
                    <Button size="lg" className="w-full rounded-full sm:w-auto">
                      Enter Exam Room
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Topic Mastery & Confusion Notes */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle>Topic Mastery</CardTitle>
            <CardDescription>
              Progress across subjects based on your reviews.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {mastery.length === 0 && (
              <p className="py-4 text-sm leading-relaxed text-muted-foreground">
                Complete a practice session or review to start seeing your topic
                progress here.
              </p>
            )}
            {mastery.map((m) => (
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
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle>Comparison Notes</CardTitle>
            <CardDescription>
              Key differences between commonly confused topics.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {confusionGroups.length === 0 && (
              <p className="py-4 text-sm leading-relaxed text-muted-foreground">
                Comparison notes will appear here as you explore related topics.
              </p>
            )}
            {confusionGroups.map((cg) => (
              <div
                key={cg.id}
                className="rounded-2xl border border-border bg-secondary/40 p-5"
              >
                <p className="text-base font-medium text-foreground">
                  {cg.title}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {cg.comparisonNote}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
