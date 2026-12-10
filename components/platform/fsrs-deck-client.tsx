"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { FsrsRating, QuestionOption } from "@/types/domain"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { BrainCircuit, CheckCircle2, Eye } from "lucide-react"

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

  const rateCard = async (rating: FsrsRating) => {
    if (!current) return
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
  }

  if (loading) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Loading FSRS Spaced Repetition Deck...
      </Card>
    )
  }

  if (!current) {
    return (
      <Card className="p-10 text-center">
        <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-500" />
        <CardTitle className="text-xl font-black">All Due Cards Reviewed!</CardTitle>
        <CardDescription className="mt-1">
          Your FSRS memory stability has been updated.
        </CardDescription>
      </Card>
    )
  }

  const correct = current.question.options.find((o) => o.isCorrect)

  return (
    <Card className="mx-auto max-w-3xl border-border/60">
      <CardHeader>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-bold text-primary">
            <BrainCircuit className="h-4 w-4" /> FSRS Spaced Repetition (fsrs-v1)
          </span>
          <span>
            Card {index + 1} / {cards.length}
          </span>
        </div>
        <CardTitle className="pt-2 text-lg leading-relaxed">
          {current.question.statement}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {current.question.options.map((opt) => (
            <div
              key={opt.optionKey}
              className={`rounded-xl border p-3 text-sm ${
                revealed && opt.isCorrect
                  ? "border-emerald-500 bg-emerald-500/10 font-semibold"
                  : "border-border/60"
              }`}
            >
              <span className="mr-2 font-bold">{opt.optionKey}.</span>
              {opt.label}
            </div>
          ))}
        </div>

        {!revealed ? (
          <Button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full gap-2 font-bold"
          >
            <Eye className="h-4 w-4" /> Reveal Answer & Explanation
          </Button>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs leading-relaxed">
              <p className="font-bold text-emerald-600 dark:text-emerald-400">
                Correct Answer: {correct?.optionKey} — {correct?.label}
              </p>
              <p className="mt-1 text-foreground">
                {current.question.explanation}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { rating: 1 as const, label: "Again", variant: "destructive" as const },
                  { rating: 2 as const, label: "Hard", variant: "outline" as const },
                  { rating: 3 as const, label: "Good", variant: "default" as const },
                  { rating: 4 as const, label: "Easy", variant: "secondary" as const },
                ]
              ).map((btn) => (
                <Button
                  key={btn.rating}
                  type="button"
                  variant={btn.variant}
                  disabled={submitting}
                  onClick={() => void rateCard(btn.rating)}
                  className="flex-col py-5 text-xs font-bold"
                >
                  <span>{btn.label}</span>
                  <span className="text-[10px] opacity-80">
                    {current.intervalPreviews[btn.rating]}
                  </span>
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
