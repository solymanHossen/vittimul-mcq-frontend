"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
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

const EMPTY_CARDS: ReviewCard[] = []

export function FsrsDeckClient() {
  const queryClient = useQueryClient()
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const reviewsQuery = useQuery({
    queryKey: queryKeys.reviews.all,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<{ dueCount?: number; cards: ReviewCard[] }>(
        "/reviews",
        { signal }
      )
      return data
    },
  })

  const cards = reviewsQuery.data?.cards ?? EMPTY_CARDS
  const loading = reviewsQuery.isPending && !reviewsQuery.data
  const current = cards[index]

  const rateMutation = useMutation({
    mutationFn: async (payload: { questionId: string; rating: FsrsRating }) => {
      await api.post("/reviews", payload)
    },
    onSuccess: () => {
      setRevealed(false)
      setIndex((i) => i + 1)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(false),
      })
    },
  })

  const submitting = rateMutation.isPending

  const rateCard = useCallback(
    async (rating: FsrsRating) => {
      if (!current || submitting) return
      rateMutation.mutate({
        questionId: current.question.id,
        rating,
      })
    },
    [current, submitting, rateMutation]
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
        className="mx-auto flex w-full max-w-4xl flex-col gap-4"
        aria-label="Loading review deck"
      >
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    )
  }

  if (!current) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <PageHeader title="Spaced Review" />
        <EmptyState
          icon={<CheckCircle2 className="size-6 text-success" />}
          title="All Due Cards Reviewed!"
          action={
            <Button asChild>
              <Link href="/dashboard">Back to Dashboard</Link>
            </Button>
          }
          className="mx-auto max-w-2xl"
        />
      </div>
    )
  }

  const correct = current.question.options.find((o) => o.isCorrect)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 sm:gap-8">
      <PageHeader title="Spaced Review" />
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

      <Card className="border-border/50">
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
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-base sm:p-5",
                  revealed && opt.isCorrect
                    ? "border-success/40 bg-success-subtle font-medium text-success"
                    : "border-border/60 bg-secondary/25"
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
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
              aria-label="Reveal Answer & Explanation"
              className="w-full"
            >
              <Eye data-icon="inline-start" /> Reveal Answer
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
