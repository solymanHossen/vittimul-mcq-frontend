"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import api from "@/lib/api"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { ConfusionGroup, Exam, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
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
} from "lucide-react"

interface AttemptSummary {
  id: string
  examTitle: string
  finalScoreCenti: number
  whatIfNoGuessScoreCenti: number
  secondThoughtLossCenti: number
  totalCorrect: number
  totalWrong: number
}

export function DashboardHubClient() {
  const router = useRouter()
  const [exams, setExams] = useState<Exam[]>([])
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [mastery, setMastery] = useState<TopicMastery[]>([])
  const [confusionGroups, setConfusionGroups] = useState<ConfusionGroup[]>([])
  const [creatingMode, setCreatingMode] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      const [examsRes, attemptsRes, curriculumRes] = await Promise.all([
        api.get<{ exams: Exam[] }>("/exams"),
        api.get<{ attempts: AttemptSummary[] }>("/attempts"),
        api.get<{
          topicMastery: TopicMastery[]
          confusionGroups: ConfusionGroup[]
        }>("/curriculum"),
      ])
      if (!active) return
      setExams(examsRes.data.exams)
      setAttempts(attemptsRes.data.attempts)
      setMastery(curriculumRes.data.topicMastery)
      setConfusionGroups(curriculumRes.data.confusionGroups)
    }
    void load()
    return () => {
      active = false
    }
  }, [])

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

  return (
    <div className="space-y-6">
      {/* Action Drills */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Wrench className="h-4 w-4 text-primary" /> Fix-It Mistake Drill
            </CardTitle>
            <CardDescription className="text-xs">
              Auto-builds a custom exam targeting your highest-mistake questions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              size="sm"
              className="w-full font-bold"
              disabled={creatingMode !== null}
              onClick={() => void launchCustomDrill("FIX_IT_CUSTOM")}
            >
              {creatingMode === "FIX_IT_CUSTOM"
                ? "Building..."
                : "Launch Fix-It Drill"}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <BrainCircuit className="h-4 w-4 text-emerald-500" /> FSRS Micro-Drill
            </CardTitle>
            <CardDescription className="text-xs">
              Timed 6-question sprint from your due spaced-repetition queue.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              size="sm"
              variant="outline"
              className="w-full font-bold"
              disabled={creatingMode !== null}
              onClick={() => void launchCustomDrill("MICRO_DRILL")}
            >
              {creatingMode === "MICRO_DRILL"
                ? "Building..."
                : "Start Micro-Drill"}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Flame className="h-4 w-4 text-amber-500" /> Recent Attempts
            </CardTitle>
            <CardDescription className="text-xs">
              {attempts.length > 0
                ? `Last score: ${formatCentiMarks(attempts[0]!.finalScoreCenti)} pts`
                : "Take your first live model test to unlock diagnostics."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/exams">
              <Button size="sm" variant="outline" className="w-full gap-1.5 font-bold">
                Browse Live Exams <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Live Model Tests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <Timer className="h-5 w-5 text-primary" /> Scheduled Live & Practice Exams
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.slice(0, 4).map((exam) => (
            <div
              key={exam.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border/60 p-4"
            >
              <div>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                  {exam.targetTrack} · {exam.type}
                </span>
                <h3 className="mt-2 text-sm font-bold">{exam.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {exam.questionIds.length} MCQs · {exam.durationMin} min · -
                  {formatCentiMarks(exam.negativeMarkCenti)} negative
                </p>
              </div>
              <Link href={`/exams/${exam.id}`}>
                <Button size="sm" className="w-full font-bold">
                  Enter Exam Room
                </Button>
              </Link>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Topic Mastery & Confusion Radar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Topic Mastery Radar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {mastery.map((m) => (
              <div key={m.topicId} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">{m.topicName}</span>
                  <span className="text-muted-foreground">{m.masteryScore}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${m.masteryScore}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <GitCompareArrows className="h-4 w-4 text-indigo-500" /> Confusion
              Comparison Cards
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {confusionGroups.map((cg) => (
              <div
                key={cg.id}
                className="rounded-xl border border-border/60 bg-muted/30 p-3"
              >
                <p className="text-xs font-bold text-foreground">{cg.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {cg.comparisonNote}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
