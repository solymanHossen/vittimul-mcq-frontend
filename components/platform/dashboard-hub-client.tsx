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
  BrainCircuit,
  ArrowRight,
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
      <div className="space-y-8" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full rounded-[28px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-[24px]" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-12">
      {/* Google One inspired 3-Column Tonal Action Cards */}
      <section
        aria-label="Adaptive study modes"
        className="grid grid-cols-1 gap-6 md:grid-cols-3"
      >
        <div className="flex flex-col items-center justify-between rounded-[28px] bg-card px-7 py-9 text-center transition-colors hover:bg-secondary">
          <div className="space-y-4">
            <Badge variant="dark">Adaptive Weakness Engine</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-primary">
              Fix-It Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              6 targeted MCQs · Auto-curated
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Builds a custom exam from your highest-mistake and
              highest-difficulty questions to eliminate blind spots.
            </p>
          </div>
          <Button
            className="mt-7 gap-2 px-6"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          >
            {creatingMode === "FIX_IT_CUSTOM"
              ? "Building..."
              : "Launch Fix-It Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-[28px] bg-card px-7 py-9 text-center transition-colors hover:bg-secondary">
          <div className="space-y-4">
            <Badge variant="dark">FSRS v1 Spaced Repetition</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-primary">
              FSRS Micro-Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              {dueCount} due cards · Smart intervals
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Timed sprint built from your due memory queue before forgetting
              curves drop — boost long-term retention.
            </p>
          </div>
          <Button
            className="mt-7 gap-2 px-6"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("MICRO_DRILL")}
          >
            {creatingMode === "MICRO_DRILL"
              ? "Building..."
              : "Start Micro-Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-[28px] bg-card px-7 py-9 text-center transition-colors hover:bg-secondary">
          <div className="space-y-4">
            <Badge variant="dark">Active Recall Flashcards</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-primary">
              Memory Deck
            </h2>
            <p className="text-sm font-medium text-foreground">
              Again · Hard · Good · Easy
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted-foreground">
              Flip through due questions with instant explanations and
              idempotent spaced-repetition scheduling.
            </p>
          </div>
          <Link href="/practice" className="mt-7">
            <Button className="gap-2 px-6">
              Open Review Deck
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Clean KPI Metrics Row */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Exams Completed"
          value={metrics.totalAttempts}
          hint="Server-graded centi-mark attempts"
          icon={<Trophy className="h-4 w-4" />}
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
          icon={<Sparkles className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Overall Accuracy"
          value={metrics.totalAttempts > 0 ? `${metrics.accuracy}%` : "—"}
          hint="Across SURE & GUESSED selections"
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="FSRS Due Cards"
          value={dueCount}
          hint="Adaptive spaced-repetition queue"
          icon={<BrainCircuit className="h-4 w-4" />}
          tone={dueCount > 0 ? "warning" : "success"}
        />
      </section>

      {/* Searchable & Filterable Exam Catalog */}
      <section className="space-y-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Scheduled Live &amp; Practice Exams
            </h2>
            <p className="text-sm text-muted-foreground">
              Filter by examination track or search by title.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              aria-label="Search exams"
              className="h-10 rounded-full bg-secondary/70 pl-10 text-sm"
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
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                selectedTrack === track
                  ? "bg-[#202124] text-white dark:bg-[#e8eaed] dark:text-[#202124]"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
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
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredExams.map((exam) => (
              <div
                key={exam.id}
                className="flex flex-col justify-between gap-5 rounded-[28px] bg-card p-6 transition-colors hover:bg-secondary"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        exam.type === "LIVE_MODEL_TEST" ? "live" : "default"
                      }
                      dot={exam.type === "LIVE_MODEL_TEST"}
                    >
                      {exam.type.replaceAll("_", " ")}
                    </Badge>
                    <Badge variant="outline">{exam.targetTrack}</Badge>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {exam.title}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {exam.questionIds.length} MCQs · {exam.durationMin} min · +
                    {formatCentiMarks(exam.marksPerCorrectCenti)} / -
                    {formatCentiMarks(exam.negativeMarkCenti)} negative
                  </p>
                </div>

                <div>
                  <Link href={`/exams/${exam.id}`}>
                    <Button className="gap-2">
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

      {/* Topic Mastery Radar & Confusion Comparison Cards */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">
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
                  ? { label: "Mastered", variant: "success" as const }
                  : m.masteryScore >= 40
                    ? { label: "Building", variant: "warning" as const }
                    : { label: "Focus", variant: "outline" as const }
              return (
                <div key={m.topicId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">
                        {m.topicName}
                      </span>
                      <Badge variant={tier.variant} className="px-2 py-0 text-[10px]">
                        {tier.label}
                      </Badge>
                    </div>
                    <span className="font-mono font-medium text-muted-foreground">
                      {m.masteryScore}%
                    </span>
                  </div>
                  <Progress
                    value={m.masteryScore}
                    label={`${m.topicName} mastery`}
                  />
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">
              Confusion Comparison Cards
            </CardTitle>
            <CardDescription className="text-xs">
              Side-by-side distinctions for frequently confused exam concepts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {confusionGroups.map((cg) => (
              <div
                key={cg.id}
                className="rounded-2xl bg-background p-4"
              >
                <p className="text-sm font-semibold text-primary">{cg.title}</p>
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
