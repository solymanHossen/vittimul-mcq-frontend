"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import api from "@/lib/api"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { ConfusionGroup, Exam, TargetTrack, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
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
  Flame,
  BrainCircuit,
  Timer,
  ArrowRight,
  GitCompareArrows,
  Wrench,
  Trophy,
  Target,
  Search,
  Sparkles,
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

const TRACK_FILTERS: Array<"ALL" | TargetTrack> = [
  "ALL",
  "BCS",
  "BANK",
  "NTRCA",
  "PRIMARY",
]

export function DashboardHubClient() {
  const router = useRouter()
  const [exams, setExams] = useState<Exam[]>([])
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  const [confusionGroups, setConfusionGroups] = useState<ConfusionGroup[]>([])
  const [dueCount, setDueCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [creatingMode, setCreatingMode] = useState<string | null>(null)
  const [selectedTrack, setSelectedTrack] = useState<"ALL" | TargetTrack>("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [examsRes, attemptsRes, curriculumRes, reviewsRes] =
          await Promise.all([
            api.get<{ exams: Exam[] }>("/exams"),
            api.get<{ attempts: AttemptSummary[] }>("/attempts"),
            api.get<{
              topicMastery: TopicMastery[]
              confusionGroups: ConfusionGroup[]
            }>("/curriculum"),
            api.get<{ dueCount: number }>("/reviews"),
          ])
        if (!active) return
        setExams(examsRes.data.exams)
        setAttempts(attemptsRes.data.attempts)
        setMastery(curriculumRes.data.topicMastery)
        setConfusionGroups(curriculumRes.data.confusionGroups)
        setDueCount(reviewsRes.data.dueCount)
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
      <div className="space-y-6" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* KPI Metrics Bar */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Exams Completed"
          value={metrics.totalAttempts}
          hint="Server-graded centi-mark attempts"
          icon={<Trophy className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Best Score"
          value={
            metrics.totalAttempts > 0
              ? `${formatCentiMarks(metrics.bestScore)} pts`
              : "—"
          }
          hint="Exact integer negative-mark precision"
          icon={<Sparkles className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Overall Accuracy"
          value={metrics.totalAttempts > 0 ? `${metrics.accuracy}%` : "—"}
          hint="Across SURE & GUESSED selections"
          icon={<Target className="h-5 w-5" />}
        />
        <StatCard
          label="FSRS Due Cards"
          value={dueCount}
          hint="Adaptive spaced-repetition queue"
          icon={<BrainCircuit className="h-5 w-5" />}
          tone={dueCount > 0 ? "warning" : "success"}
        />
      </section>

      {/* Adaptive Smart Drill Launchers */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="relative overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <Badge variant="default" dot>
                Adaptive Weakness Engine
              </Badge>
              <Wrench className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="pt-2 text-lg font-extrabold tracking-tight">
              Fix-It Mistake Drill
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Automatically synthesizes a targeted exam prioritized by your
              highest-mistake and highest-difficulty questions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              size="sm"
              className="w-full gap-2 font-bold shadow-xs"
              disabled={creatingMode !== null}
              onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
            >
              <Flame className="h-4 w-4" />
              {creatingMode === "FIX_IT_CUSTOM"
                ? "Synthesizing Drill..."
                : "Launch Fix-It Drill"}
            </Button>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-teal-accent/30 bg-gradient-to-br from-teal-accent/10 via-card to-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <Badge variant="live" dot>
                FSRS v1 Scheduler
              </Badge>
              <BrainCircuit className="h-4 w-4 text-teal-accent" />
            </div>
            <CardTitle className="pt-2 text-lg font-extrabold tracking-tight">
              FSRS Due Micro-Drill
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              A rapid 6-question timed sprint built directly from your due
              memory cards before forgetting curves drop.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="flex-1 gap-2 font-bold"
              disabled={creatingMode !== null}
              onClick={() => void launchCustomDrill("MICRO_DRILL")}
            >
              {creatingMode === "MICRO_DRILL"
                ? "Building Sprint..."
                : "Start Micro-Drill"}
            </Button>
            <Link href="/practice">
              <Button size="sm" variant="secondary" className="font-bold">
                Flashcards
              </Button>
            </Link>
          </CardContent>
        </Card>
      </section>

      {/* Searchable & Filterable Exam Catalog */}
      <Card className="border-border/70 shadow-xs">
        <CardHeader className="gap-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg font-extrabold">
                <Timer className="h-5 w-5 text-primary" /> Scheduled Live &
                Practice Exams
              </CardTitle>
              <CardDescription className="text-xs">
                Filter by examination track or search by title.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search exams..."
                aria-label="Search exams"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by exam track"
          >
            {TRACK_FILTERS.map((track) => (
              <button
                key={track}
                type="button"
                onClick={() => setSelectedTrack(track)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                  selectedTrack === track
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {track}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {filteredExams.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching exams found"
              description="Try switching the track filter or clearing your search query."
              action={
                <Button
                  size="sm"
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredExams.map((exam) => (
                <div
                  key={exam.id}
                  className="group flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-background/60 p-5 transition-all duration-200 hover:border-primary/40 hover:bg-card hover:shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          exam.type === "LIVE_MODEL_TEST" ? "live" : "secondary"
                        }
                        dot={exam.type === "LIVE_MODEL_TEST"}
                      >
                        {exam.type.replaceAll("_", " ")}
                      </Badge>
                      <Badge variant="outline">{exam.targetTrack}</Badge>
                    </div>
                    <h3 className="text-sm font-bold tracking-tight text-foreground">
                      {exam.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {exam.questionIds.length} MCQs · {exam.durationMin} min · +
                      {formatCentiMarks(exam.marksPerCorrectCenti)} / -
                      {formatCentiMarks(exam.negativeMarkCenti)} negative
                    </p>
                  </div>

                  <Link href={`/exams/${exam.id}`}>
                    <Button
                      size="sm"
                      className="w-full gap-1.5 font-bold transition-transform group-hover:translate-x-0.5"
                    >
                      Enter Exam Room
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Topic Mastery Radar & Confusion Comparison Cards */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-border/70 shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-extrabold">
              Topic Mastery Radar
            </CardTitle>
            <CardDescription className="text-xs">
              Live mastery computed from your spaced-repetition accuracy.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mastery.map((m) => {
              const tier =
                m.masteryScore >= 80
                  ? { label: "Mastered", variant: "success" as const, bar: "bg-emerald-500" }
                  : m.masteryScore >= 40
                    ? { label: "Building", variant: "warning" as const, bar: "bg-amber-500" }
                    : { label: "Focus", variant: "outline" as const, bar: "bg-primary" }
              return (
                <div key={m.topicId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {m.topicName}
                      </span>
                      <Badge variant={tier.variant} className="px-2 py-0 text-[10px]">
                        {tier.label}
                      </Badge>
                    </div>
                    <span className="font-mono font-bold text-muted-foreground">
                      {m.masteryScore}%
                    </span>
                  </div>
                  <Progress
                    value={m.masteryScore}
                    label={`${m.topicName} mastery`}
                    indicatorClassName={tier.bar}
                  />
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card className="border-border/70 shadow-xs">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-extrabold">
              <GitCompareArrows className="h-4 w-4 text-primary" /> Confusion
              Comparison Cards
            </CardTitle>
            <CardDescription className="text-xs">
              Side-by-side distinctions for frequently confused exam concepts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {confusionGroups.map((cg) => (
              <div
                key={cg.id}
                className="rounded-2xl border border-border/70 bg-secondary/40 p-4 transition-colors hover:border-primary/30"
              >
                <p className="text-xs font-extrabold text-foreground">
                  {cg.title}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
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
