"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import api from "@/lib/api"
import type { FsrsRating, QuestionOption } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle2, Eye } from "lucide-react"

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
      <div
        className="mx-auto flex max-w-3xl flex-col gap-4"
        aria-label="Loading review deck"
      >
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    )
  }

  if (!current) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <PageHeader
          eyebrow="Spaced review"
          title="You’re ready for a fresh start."
          description="Each review makes the next answer a little more familiar."
        />
        <EmptyState
          icon={<CheckCircle2 className="size-6 text-success" />}
          title="All Due Cards Reviewed!"
          description="Your review schedule is up to date."
          action={
            <Link href="/dashboard">
              <Button size="lg">Return to Dashboard</Button>
            </Link>
          }
          className="mx-auto max-w-2xl"
        />
      </div>
    )
  }

  const correct = current.question.options.find((o) => o.isCorrect)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader
        eyebrow="Spaced review"
        title="A little review, better recall."
        description="Take a moment to recall each answer before revealing it. Your rating helps plan the next review."
      />
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm font-medium text-muted-foreground">
          <span>
            Reviewed {index} of {cards.length}
          </span>
          <span>{cards.length - index} remaining</span>
        </div>
        <Progress
          value={index}
          max={Math.max(1, cards.length)}
          label="Review progress"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              Difficulty {current.question.difficulty}/5
            </Badge>
            {current.question.examSourceNames.slice(0, 2).map((src) => (
              <Badge key={src} variant="secondary">
                {src}
              </Badge>
            ))}
          </div>
          <CardTitle className="text-xl study-copy font-medium tracking-normal">
            {current.question.statement}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2.5">
            {current.question.options.map((opt) => (
              <div
                key={opt.optionKey}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-base ${
                  revealed && opt.isCorrect
                    ? "border-success/40 bg-success-subtle font-medium text-success"
                    : "border-border bg-background"
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
                  {opt.optionKey}
                </span>
                <span className="study-copy">{opt.label}</span>
              </div>
            ))}
          </div>

          {!revealed ? (
            <Button
              type="button"
              size="lg"
              onClick={() => setRevealed(true)}
              className="w-full"
            >
              <Eye className="h-4 w-4" /> Reveal Answer &amp; Explanation
            </Button>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl border border-border bg-secondary/50 p-5 text-sm study-copy">
                <p className="font-medium text-foreground">
                  Correct Answer: {correct?.optionKey} — {correct?.label}
                </p>
                <SafeRichText
                  as="p"
                  className="mt-2 text-muted-foreground"
                  content={current.question.explanation}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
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
                ].map((btn) => (
                  <Button
                    key={btn.rating}
                    type="button"
                    size="lg"
                    variant={btn.variant}
                    disabled={submitting}
                    onClick={() => void rateCard(btn.rating)}
                    className="h-auto flex-col gap-0.5 px-3 py-3.5 text-sm"
                  >
                    <span>
                      [{btn.rating}] {btn.label}
                    </span>
                    <span className="text-xs opacity-80">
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
