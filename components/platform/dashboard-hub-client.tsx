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
import { ArrowRight, Search } from "lucide-react"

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
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-full rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-3xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-14">
      {/* 3-Column Study Modes */}
      <section
        aria-label="Study modes"
        className="grid grid-cols-1 gap-6 md:grid-cols-3"
      >
        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-7 text-center">
          <div className="space-y-4">
            <Badge variant="default">Mistake Practice</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Fix-It Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              6 targeted questions
            </p>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted-foreground">
              Practice the questions you missed most so weak areas improve fast.
            </p>
          </div>
          <Button
            size="lg"
            className="mt-8 w-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
          >
            {creatingMode === "FIX_IT_CUSTOM"
              ? "Building..."
              : "Launch Fix-It Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-7 text-center">
          <div className="space-y-4">
            <Badge variant="default">Timed Sprint</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Due Micro-Drill
            </h2>
            <p className="text-sm font-medium text-foreground">
              {dueCount} due cards ready
            </p>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted-foreground">
              Take a short timed test built from your scheduled review queue.
            </p>
          </div>
          <Button
            size="lg"
            className="mt-8 w-full"
            disabled={creatingMode !== null}
            onClick={() => void launchCustomDrill("MICRO_DRILL")}
          >
            {creatingMode === "MICRO_DRILL"
              ? "Building..."
              : "Start Micro-Drill"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 p-7 text-center">
          <div className="space-y-4">
            <Badge variant="default">Daily Review</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Review Deck
            </h2>
            <p className="text-sm font-medium text-foreground">
              Flashcards &amp; explanations
            </p>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted-foreground">
              Go through due questions one by one and rate how well you recall them.
            </p>
          </div>
          <Link href="/practice" className="mt-8 w-full">
            <Button size="lg" className="w-full">
              Open Review Deck
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Metrics Row */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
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

      {/* Exam Catalog */}
      <section className="space-y-6 border-t border-border pt-10">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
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
                className="flex flex-col justify-between gap-6 rounded-3xl border border-border bg-card p-7"
              >
                <div className="space-y-3">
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
                  <Link href={`/exams/${exam.id}`}>
                    <Button size="lg" className="w-full sm:w-auto">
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
        <Card>
          <CardHeader>
            <CardTitle>Topic Mastery</CardTitle>
            <CardDescription>
              Progress across subjects based on your reviews.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {mastery.map((m) => (
              <div key={m.topicId} className="space-y-2">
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

        <Card>
          <CardHeader>
            <CardTitle>Comparison Notes</CardTitle>
            <CardDescription>
              Key differences between commonly confused topics.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {confusionGroups.map((cg) => (
              <div
                key={cg.id}
                className="rounded-2xl border border-border bg-secondary/40 p-5"
              >
                <p className="text-base font-semibold text-foreground">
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
