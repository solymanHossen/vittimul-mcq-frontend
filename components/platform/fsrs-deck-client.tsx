"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import type { FsrsRating, OptionKey, QuestionOption } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Lock,
  RotateCcw,
  XCircle,
} from "lucide-react"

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

interface ReviewsPayload {
  dueCount?: number
  cards: ReviewCard[]
}

const EMPTY_CARDS: ReviewCard[] = []

const RATING_OPTIONS: Array<{
  rating: FsrsRating
  label: string
  className: string
}> = [
  {
    rating: 1,
    label: "Again",
    className:
      "bg-destructive-subtle text-destructive hover:bg-destructive-subtle/90",
  },
  {
    rating: 2,
    label: "Hard",
    className: "bg-warning-subtle text-warning hover:bg-warning-subtle/90",
  },
  {
    rating: 3,
    label: "Good",
    className: "bg-primary text-primary-foreground hover:bg-primary/92",
  },
  {
    rating: 4,
    label: "Easy",
    className: "bg-success-subtle text-success hover:bg-success-subtle/90",
  },
]

function getDifficultyMeta(difficulty: number): {
  label: string
  className: string
} {
  if (difficulty <= 2) {
    return {
      label: "Easy",
      className: "bg-success-subtle/80 text-success",
    }
  }
  if (difficulty === 3) {
    return {
      label: "Medium",
      className: "bg-warning-subtle/85 text-warning",
    }
  }
  return {
    label: "Hard",
    className: "bg-destructive-subtle/80 text-destructive",
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  )
}

export function FsrsDeckClient() {
  const queryClient = useQueryClient()
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [selectedKey, setSelectedKey] = useState<OptionKey | null>(null)
  const [sessionStats, setSessionStats] = useState({
    reviewed: 0,
    remembered: 0,
    again: 0,
  })
  const [submitError, setSubmitError] = useState("")

  const reviewsQuery = useQuery({
    queryKey: queryKeys.reviews.all,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<ReviewsPayload>("/reviews", { signal })
      return data
    },
  })

  const cards = reviewsQuery.data?.cards ?? EMPTY_CARDS
  const loading = reviewsQuery.isPending && !reviewsQuery.data
  const current = cards[index]

  const rateMutation = useMutation({
    mutationFn: async (payload: { questionId: string; rating: FsrsRating }) => {
      await api.post("/reviews", payload)
      return payload.rating
    },
    onMutate: () => {
      setSubmitError("")
    },
    onSuccess: (rating) => {
      setSessionStats((prev) => ({
        reviewed: prev.reviewed + 1,
        remembered: rating >= 3 ? prev.remembered + 1 : prev.remembered,
        again: rating === 1 ? prev.again + 1 : prev.again,
      }))
      setRevealed(false)
      setSelectedKey(null)
      setIndex((i) => i + 1)

      queryClient.setQueryData<ReviewsPayload>(queryKeys.reviews.all, (prev) =>
        prev
          ? {
              ...prev,
              dueCount: Math.max(0, (prev.dueCount ?? prev.cards.length) - 1),
            }
          : prev
      )
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(false),
      })
    },
    onError: (err) => {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : "Could not save your rating. Please try again."
      )
    },
  })

  const submitting = rateMutation.isPending

  const handleSelectOption = useCallback(
    (optionKey: OptionKey) => {
      if (revealed || submitting) return
      setSelectedKey(optionKey)
      setRevealed(true)
    },
    [revealed, submitting]
  )

  const rateCard = useCallback(
    (rating: FsrsRating) => {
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
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) {
        return
      }
      if (e.code === "Space" && !revealed) {
        e.preventDefault()
        setRevealed(true)
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault()
        rateCard(Number(e.key) as FsrsRating)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [current, revealed, rateCard])

  const handleRefreshDeck = () => {
    setIndex(0)
    setRevealed(false)
    setSelectedKey(null)
    setSubmitError("")
    void reviewsQuery.refetch()
  }

  if (loading) {
    return (
      <div
        className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6"
        aria-label="Loading review deck"
      >
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-48 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
        <div className="flex flex-col gap-5 rounded-3xl bg-card p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-10 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <Skeleton className="h-8 w-11/12 rounded-xl" />
          <Skeleton className="h-6 w-2/3 rounded-xl" />
          <div className="flex flex-col gap-3 pt-1">
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </div>
    )
  }

  if (reviewsQuery.isError && !reviewsQuery.data) {
    const isLocked =
      reviewsQuery.error instanceof ApiError &&
      reviewsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
    const errorMessage =
      reviewsQuery.error instanceof ApiError
        ? reviewsQuery.error.message
        : "Unable to load your review cards right now."

    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Spaced Review
        </h1>
        <section className="flex flex-col items-center gap-5 rounded-3xl bg-card p-8 text-center shadow-sm sm:p-12">
          <span
            className={cn(
              "flex size-16 items-center justify-center rounded-full",
              isLocked
                ? "bg-warning-subtle text-warning"
                : "bg-destructive-subtle text-destructive"
            )}
          >
            {isLocked ? (
              <Lock className="size-7" aria-hidden="true" />
            ) : (
              <XCircle className="size-7" aria-hidden="true" />
            )}
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {isLocked ? "Review Paused During Exam" : "Could Not Load Cards"}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {errorMessage}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isLocked ? (
              <Button asChild size="lg" className="h-11 rounded-full px-6">
                <Link href="/exams">
                  Go to Live Exams
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={() => void reviewsQuery.refetch()}
                className="h-11 rounded-full px-6"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Try Again
              </Button>
            )}
          </div>
        </section>
      </div>
    )
  }

  if (!current) {
    const hasReviewed = sessionStats.reviewed > 0
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Spaced Review
        </h1>
        <section className="flex flex-col items-center gap-6 rounded-3xl bg-linear-to-br from-card via-card to-success/[0.06] p-8 text-center shadow-sm sm:p-12">
          <span className="flex size-16 items-center justify-center rounded-full bg-success-subtle text-success shadow-xs">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              All Due Cards Reviewed!
            </h2>
            <p className="text-[15px] text-muted-foreground">
              Your memory queue is caught up for now.
            </p>
          </div>

          {hasReviewed && (
            <div className="grid w-full max-w-md grid-cols-3 gap-2.5 sm:gap-3">
              <div className="flex flex-col items-center gap-0.5 rounded-2xl bg-secondary/65 px-3 py-3.5">
                <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  {sessionStats.reviewed}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  Reviewed
                </span>
              </div>
              <div className="flex flex-col items-center gap-0.5 rounded-2xl bg-success-subtle/70 px-3 py-3.5">
                <span className="text-2xl font-semibold tracking-tight text-success tabular-nums">
                  {sessionStats.remembered}
                </span>
                <span className="text-xs font-medium text-success/90">
                  Recalled
                </span>
              </div>
              <div className="flex flex-col items-center gap-0.5 rounded-2xl bg-destructive-subtle/65 px-3 py-3.5">
                <span className="text-2xl font-semibold tracking-tight text-destructive tabular-nums">
                  {sessionStats.again}
                </span>
                <span className="text-xs font-medium text-destructive/90">
                  Again
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Button
              asChild
              size="lg"
              className="h-11 rounded-full px-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            >
              <Link href="/dashboard">
                Back to Dashboard
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="lg"
              className="h-11 rounded-full px-6 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <Link href="/quick-practice">Quick Practice</Link>
            </Button>
            {hasReviewed && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={handleRefreshDeck}
                className="h-11 rounded-full px-5 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Check Again
              </Button>
            )}
          </div>
        </section>
      </div>
    )
  }

  const totalCards = cards.length
  const remaining = Math.max(0, totalCards - index)
  const progressPercent =
    totalCards > 0 ? Math.min(100, Math.round((index / totalCards) * 100)) : 0
  const correct = current.question.options.find((o) => o.isCorrect)
  const difficulty = getDifficultyMeta(current.question.difficulty)
  const isPickedCorrect =
    selectedKey !== null && correct?.optionKey === selectedKey
  const hasExplanation = current.question.explanation.trim().length > 0

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6">
      {/* Minimal Header & Progress */}
      <header className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Spaced Review
          </h1>
          <div className="inline-flex items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-sm font-medium text-foreground shadow-sm tabular-nums">
            <span>
              {index + 1} / {totalCards}
            </span>
            <span className="size-1 rounded-full bg-muted-foreground/40" />
            <span className="text-muted-foreground">{remaining} left</span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Review progress"
          aria-valuenow={index}
          aria-valuemin={0}
          aria-valuemax={Math.max(1, totalCards)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/85"
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Main Borderless Review Card */}
      <article
        key={current.question.id}
        className="flex flex-col gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-5 shadow-sm transition-shadow duration-300 sm:p-8"
      >
        {/* Card Meta Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/12 px-2.5 text-xs font-semibold text-primary tabular-nums">
              {String(index + 1).padStart(2, "0")}
            </span>
            {current.question.examSourceNames.slice(0, 2).map((src) => (
              <span
                key={src}
                className="rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-muted-foreground"
              >
                {src}
              </span>
            ))}
          </div>

          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              difficulty.className
            )}
          >
            {difficulty.label}
          </span>
        </div>

        {/* Question Statement */}
        <h2 className="study-copy text-xl leading-relaxed font-medium tracking-tight text-foreground sm:text-[23px]">
          {current.question.statement}
        </h2>

        {/* Interactive Option Tiles */}
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3">
          {current.question.options.map((opt) => {
            const isSelected = selectedKey === opt.optionKey
            const isCorrectOption = opt.isCorrect
            const showCorrect = revealed && isCorrectOption
            const showWrong = revealed && isSelected && !isCorrectOption
            const showDimmed = revealed && !isCorrectOption && !isSelected

            return (
              <button
                key={opt.optionKey}
                type="button"
                disabled={revealed || submitting}
                aria-pressed={isSelected}
                onClick={() => handleSelectOption(opt.optionKey)}
                className={cn(
                  "group flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left text-[15px] transition-all duration-200 sm:px-5 sm:text-base",
                  !revealed &&
                    "cursor-pointer bg-secondary/55 font-normal text-foreground hover:bg-secondary active:scale-[0.985]",
                  showCorrect &&
                    "bg-success-subtle font-medium text-success shadow-xs",
                  showWrong &&
                    "bg-destructive-subtle font-medium text-destructive",
                  showDimmed && "bg-secondary/35 text-muted-foreground/75"
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                    !revealed &&
                      "bg-card text-foreground shadow-xs group-hover:bg-primary group-hover:text-primary-foreground",
                    showCorrect && "bg-success text-success-subtle",
                    showWrong && "bg-destructive text-destructive-subtle",
                    showDimmed && "bg-card/70 text-muted-foreground"
                  )}
                >
                  {opt.optionKey}
                </span>
                <span className="study-copy flex-1 leading-snug">
                  {opt.label}
                </span>
                {showCorrect && (
                  <CheckCircle2
                    className="size-5 shrink-0 text-success"
                    aria-hidden="true"
                  />
                )}
                {showWrong && (
                  <XCircle
                    className="size-5 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Action / Explanation & Rating Section */}
        {!revealed ? (
          <div className="pt-1">
            <Button
              type="button"
              size="lg"
              onClick={() => setRevealed(true)}
              aria-label="Reveal Answer & Explanation"
              className="h-12 w-full gap-2.5 rounded-full bg-primary text-[15px] font-medium text-primary-foreground shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]"
            >
              <Eye className="size-4.5" aria-hidden="true" />
              <span>Reveal Answer</span>
              <span className="hidden rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px] font-medium sm:inline-flex">
                Space
              </span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-5 pt-1 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
            {/* Explanation Callout */}
            <div className="flex flex-col gap-2.5 rounded-2xl bg-secondary/55 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[15px] font-semibold text-foreground sm:text-base">
                  <CheckCircle2
                    className="size-4.5 shrink-0 text-success"
                    aria-hidden="true"
                  />
                  <span className="study-copy">
                    {correct?.optionKey} — {correct?.label}
                  </span>
                </div>
                {selectedKey !== null && (
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      isPickedCorrect
                        ? "bg-success-subtle text-success"
                        : "bg-destructive-subtle text-destructive"
                    )}
                  >
                    {isPickedCorrect ? "Correct" : "Missed"}
                  </span>
                )}
              </div>

              {hasExplanation && (
                <SafeRichText
                  as="p"
                  className="study-copy text-[15px] leading-relaxed text-muted-foreground sm:text-base"
                  content={current.question.explanation}
                />
              )}
            </div>

            {submitError && (
              <p
                role="alert"
                className="rounded-2xl bg-destructive-subtle/80 px-4 py-3 text-sm font-medium text-destructive"
              >
                {submitError}
              </p>
            )}

            {/* FSRS Recall Rating Buttons */}
            <div className="flex flex-col gap-2.5">
              <p className="text-center text-xs font-medium text-muted-foreground">
                How well did you recall it?
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                {RATING_OPTIONS.map((btn) => {
                  const interval = current.intervalPreviews[btn.rating]
                  return (
                    <button
                      key={btn.rating}
                      type="button"
                      disabled={submitting}
                      aria-label={`[${btn.rating}] ${btn.label} (${interval})`}
                      onClick={() => rateCard(btn.rating)}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-3 py-3.5 text-sm font-semibold shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60",
                        btn.className
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span>{btn.label}</span>
                        <span className="hidden h-4.5 min-w-4.5 items-center justify-center rounded-md bg-current/12 px-1 text-[11px] font-medium tabular-nums sm:inline-flex">
                          {btn.rating}
                        </span>
                      </span>
                      <span className="text-xs font-medium opacity-80 tabular-nums">
                        {interval}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </article>
    </div>
  )
}
