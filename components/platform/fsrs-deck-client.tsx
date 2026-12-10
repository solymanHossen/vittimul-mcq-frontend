"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import api from "@/lib/api"
import type { FsrsRating, QuestionOption } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { BrainCircuit, CheckCircle2, Eye, Sparkles } from "lucide-react"

interface ReviewCard {
  question: {
    id: string
    statement: string
    explanation: string
    difficulty: number
    examSourceNames: string[]
    options: QuestionOption[]
  }
  intervalPreviews: Record<FsrsRating, string>
}

export function FsrsDeckClient() {
  const [cards, setCards] = useState<ReviewCard[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const { data } = await api.get<{ cards: ReviewCard[] }>("/reviews")
        if (active) setCards(data.cards)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const current = cards[index]

  const rateCard = useCallback(
    async (rating: FsrsRating) => {
      if (!current || submitting) return
      setSubmitting(true)
      try {
        await api.post("/reviews", {
          questionId: current.question.id,
          rating,
        })
        setRevealed(false)
        setIndex((i) => i + 1)
      } finally {
        setSubmitting(false)
      }
    },
    [current, submitting]
  )

  useEffect(() => {
    if (!current) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !revealed) {
        e.preventDefault()
        setRevealed(true)
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        void rateCard(Number(e.key) as FsrsRating)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [current, revealed, rateCard])

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-label="Loading FSRS deck">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }

  if (!current) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
        title="All Due Cards Reviewed!"
        description="Your FSRS memory stability and next review intervals are up to date. Great consistency!"
        action={
          <Link href="/dashboard">
            <Button size="sm" className="gap-1.5 font-bold">
              <Sparkles className="h-3.5 w-3.5" /> Return to Dashboard
            </Button>
          </Link>
        }
        className="mx-auto max-w-2xl"
      />
    )
  }

  const correct = current.question.options.find((o) => o.isCorrect)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
          <span>
            Reviewed {index} of {cards.length} cards
          </span>
          <span>
            {cards.length - index} remaining
          </span>
        </div>
        <Progress
          value={index}
          max={Math.max(1, cards.length)}
          label="FSRS review session progress"
        />
      </div>

      <Card className="border-border/70 shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="live" dot>
              <BrainCircuit className="h-3 w-3" /> FSRS v1 Adaptive Card
            </Badge>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">
                Difficulty {current.question.difficulty}/5
              </Badge>
              {current.question.examSourceNames.slice(0, 2).map((src) => (
                <Badge key={src} variant="secondary">
                  {src}
                </Badge>
              ))}
            </div>
          </div>
          <CardTitle className="text-lg leading-relaxed font-bold">
            {current.question.statement}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            {current.question.options.map((opt) => (
              <div
                key={opt.optionKey}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-sm transition-colors ${
                  revealed && opt.isCorrect
                    ? "border-emerald-500/50 bg-emerald-500/10 font-semibold text-foreground"
                    : "border-border/70 bg-background/60"
                }`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary text-xs font-bold text-secondary-foreground">
                  {opt.optionKey}
                </span>
                <span>{opt.label}</span>
              </div>
            ))}
          </div>

          {!revealed ? (
            <Button
              type="button"
              onClick={() => setRevealed(true)}
              className="w-full gap-2 py-5 font-bold shadow-xs"
            >
              <Eye className="h-4 w-4" /> Reveal Answer & Explanation
              <span className="ml-1 hidden font-mono text-[11px] opacity-75 sm:inline">
                (Space)
              </span>
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-relaxed">
                <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                  Correct Answer: {correct?.optionKey} — {correct?.label}
                </p>
                <p className="mt-1.5 text-foreground">
                  {current.question.explanation}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(
                  [
                    {
                      rating: 1 as const,
                      label: "Again",
                      variant: "destructive" as const,
                    },
                    {
                      rating: 2 as const,
                      label: "Hard",
                      variant: "outline" as const,
                    },
                    {
                      rating: 3 as const,
                      label: "Good",
                      variant: "default" as const,
                    },
                    {
                      rating: 4 as const,
                      label: "Easy",
                      variant: "secondary" as const,
                    },
                  ]
                ).map((btn) => (
                  <Button
                    key={btn.rating}
                    type="button"
                    variant={btn.variant}
                    disabled={submitting}
                    onClick={() => void rateCard(btn.rating)}
                    className="h-auto flex-col gap-0.5 py-3 text-xs font-bold"
                  >
                    <span>
                      [{btn.rating}] {btn.label}
                    </span>
                    <span className="text-[10px] font-medium opacity-80">
                      {current.intervalPreviews[btn.rating]}
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
