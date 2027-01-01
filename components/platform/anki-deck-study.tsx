"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { ManualCardDialog } from "@/components/platform/anki-deck-dialogs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Skeleton } from "@/components/ui/skeleton"
import type { FsrsRating, OptionKey } from "@/types/domain"
import type {
  DeckCardState,
  StudyDeckCardItem,
  StudyDeckSummary,
} from "@/types/study-deck"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  RotateCcw,
  XCircle,
} from "lucide-react"

interface DeckStudyPayload {
  deck: StudyDeckSummary
  cards: StudyDeckCardItem[]
  _version?: number
}

interface SessionState {
  key: string
  queue: StudyDeckCardItem[]
  completed: number
  revealed: boolean
  selectedKey: OptionKey | null
  reviewed: number
  remembered: number
  again: number
}

const EMPTY_CARDS: StudyDeckCardItem[] = []

const STATE_BADGE: Record<DeckCardState, { label: string; className: string }> =
  {
    NEW: {
      label: "New",
      className: "border border-primary/25 bg-accent text-accent-text",
    },
    RELEARN: {
      label: "Learn",
      className:
        "border border-destructive/25 bg-destructive-subtle text-destructive-text",
    },
    DUE: {
      label: "Due",
      className: "border border-success/25 bg-success-subtle text-success",
    },
    MASTERED: {
      label: "Review",
      className: "border border-border bg-muted text-muted-foreground",
    },
  }

const RATINGS: Array<{
  rating: FsrsRating
  label: string
  className: string
}> = [
  {
    rating: 1,
    label: "Again",
    className:
      "border border-destructive/25 bg-destructive-subtle text-destructive-text hover:border-destructive/50",
  },
  {
    rating: 2,
    label: "Hard",
    className:
      "border border-warning/25 bg-warning-subtle text-warning hover:border-warning/50",
  },
  {
    rating: 3,
    label: "Good",
    className:
      "border border-primary bg-primary text-primary-foreground hover:bg-primary/90",
  },
  {
    rating: 4,
    label: "Easy",
    className:
      "border border-success/25 bg-success-subtle text-success hover:border-success/50",
  },
]

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  )
}

function freshSession(key: string, cards: StudyDeckCardItem[]): SessionState {
  return {
    key,
    queue: cards,
    completed: 0,
    revealed: false,
    selectedKey: null,
    reviewed: 0,
    remembered: 0,
    again: 0,
  }
}

export function AnkiDeckStudy({
  deckId,
  initialStudyAll = false,
  onBack,
}: {
  deckId: string
  initialStudyAll?: boolean
  onBack: () => void
}) {
  const queryClient = useQueryClient()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })
  const versionRef = useRef(0)
  const ratingLock = useRef(false)

  const [studyAll, setStudyAll] = useState(initialStudyAll)
  const [sessionState, setSessionState] = useState<SessionState>(() =>
    freshSession("", EMPTY_CARDS)
  )
  const [bookmarkOverrides, setBookmarkOverrides] = useState<
    Record<string, boolean>
  >({})
  const [editingCard, setEditingCard] = useState<StudyDeckCardItem | null>(null)
  const [submitError, setSubmitError] = useState("")

  const query = useQuery({
    queryKey: queryKeys.decks.detail(deckId, {
      view: studyAll ? "study-all" : "study",
    }),
    queryFn: async ({ signal }) => {
      const v = ++versionRef.current
      const res = await api.get<DeckStudyPayload>(
        `/decks/${encodeURIComponent(deckId)}?view=study${studyAll ? "&all=1" : ""}`,
        { signal }
      )
      return { ...res.data, _version: v }
    },
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const serverCards = query.data?.cards ?? EMPTY_CARDS
  const deck = query.data?.deck ?? null
  const sessionKey = `${deckId}::${studyAll ? "all" : "due"}::${query.data?._version ?? 0}`
  const session =
    sessionState.key === sessionKey
      ? sessionState
      : freshSession(sessionKey, serverCards)

  const current = session.queue[0]

  const updateSession = useCallback(
    (updater: (prev: SessionState) => SessionState) => {
      setSessionState((prev) => {
        const base =
          prev.key === sessionKey ? prev : freshSession(sessionKey, serverCards)
        return updater(base)
      })
    },
    [sessionKey, serverCards]
  )

  const rateMutation = useMutation({
    mutationFn: async (payload: { cardId: string; rating: FsrsRating }) => {
      await api.patch(
        `/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(payload.cardId)}`,
        { rating: payload.rating }
      )
      return payload.rating
    },
    onMutate: () => setSubmitError(""),
    onSuccess: (rating) => {
      updateSession((prev) => {
        const [active, ...rest] = prev.queue
        if (!active) return prev

        let nextQueue = rest
        let nextCompleted = prev.completed
        if (rating === 1) {
          const requeued: StudyDeckCardItem = {
            ...active,
            cardState: "RELEARN",
            repetitions: 0,
            mistakeCount: active.mistakeCount + 1,
            intervalPreviews: {
              1: "10 min",
              2: "1 day",
              3: "2 days",
              4: "4 days",
            },
          }
          const insertAt = Math.min(3, rest.length)
          nextQueue = [
            ...rest.slice(0, insertAt),
            requeued,
            ...rest.slice(insertAt),
          ]
        } else {
          nextCompleted += 1
        }

        return {
          ...prev,
          queue: nextQueue,
          completed: nextCompleted,
          revealed: false,
          selectedKey: null,
          reviewed: prev.reviewed + 1,
          remembered: rating >= 3 ? prev.remembered + 1 : prev.remembered,
          again: rating === 1 ? prev.again + 1 : prev.again,
        }
      })

      void queryClient.invalidateQueries({ queryKey: ["decks", "list"] })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.reviews.all,
        refetchType: "inactive",
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
    },
    onSettled: () => {
      ratingLock.current = false
    },
    onError: (err) => {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not save rating."
      )
    },
  })

  const handleReveal = useCallback(() => {
    updateSession((prev) =>
      prev.revealed ? prev : { ...prev, revealed: true }
    )
  }, [updateSession])

  const handleSelectOption = useCallback(
    (key: OptionKey) => {
      if (session.revealed || rateMutation.isPending) return
      updateSession((prev) => ({ ...prev, selectedKey: key, revealed: true }))
    },
    [session.revealed, rateMutation.isPending, updateSession]
  )

  const handleRate = useCallback(
    (rating: FsrsRating) => {
      if (
        !current ||
        query.isError ||
        !session.revealed ||
        rateMutation.isPending ||
        ratingLock.current
      )
        return
      ratingLock.current = true
      rateMutation.mutate({ cardId: current.id, rating })
    },
    [current, query.isError, session.revealed, rateMutation]
  )

  useEffect(() => {
    if (!current || editingCard || query.isError) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        isEditable(e.target)
      )
        return
      if (
        target?.closest(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'
        )
      )
        return
      if (e.code === "Space" && target?.closest('button, a, [role="button"]'))
        return
      if (e.code === "Space" && !session.revealed) {
        e.preventDefault()
        handleReveal()
      } else if (session.revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault()
        handleRate(Number(e.key) as FsrsRating)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    current,
    editingCard,
    query.isError,
    session.revealed,
    handleReveal,
    handleRate,
  ])

  if (query.isPending && !query.data) {
    return (
      <div
        className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading deck study session"
        aria-busy="true"
      >
        <span className="sr-only">Loading study session…</span>
        <Skeleton className="h-12 w-64 max-w-full rounded-xl" />
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    )
  }

  if (query.isError) {
    const isLocked =
      query.error instanceof ApiError &&
      query.error.code === "LIVE_EXAM_IN_PROGRESS"
    return (
      <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onBack}
          className="w-fit rounded-xl"
        >
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back
        </Button>
        <section className="flex flex-col items-center gap-5 rounded-3xl border border-border bg-surface-elevated px-5 py-10 text-center sm:px-8">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-warning-subtle text-warning">
            <Lock className="size-6" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight">
              {isLocked ? "Deck Paused During Exam" : "Could not load deck"}
            </h2>
            <p className="text-base text-muted-foreground">
              {query.error instanceof ApiError
                ? query.error.message
                : "Please try again."}
            </p>
          </div>
          {isLocked ? (
            <Button asChild size="lg" className="rounded-xl">
              <Link href="/exams">
                Go to Live Exams
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
              className="rounded-xl"
            >
              {query.isFetching ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
              )}
              Try again
            </Button>
          )}
        </section>
      </div>
    )
  }

  const total = session.completed + session.queue.length
  const pct = total > 0 ? Math.round((session.completed / total) * 100) : 0
  const correctOption = current?.question?.options.find(
    (option) => option.isCorrect
  )
  const pickedRight =
    session.selectedKey !== null &&
    correctOption?.optionKey === session.selectedKey
  const pickedWrong =
    session.selectedKey !== null &&
    correctOption?.optionKey !== session.selectedKey
  const suggestedRating: FsrsRating | null = pickedWrong
    ? 1
    : pickedRight
      ? 3
      : null

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label="Back to deck"
            onClick={onBack}
            className="shrink-0 rounded-xl"
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight break-words sm:text-3xl">
            {deck?.name ?? "Study deck"}
          </h1>
        </div>
        {current && (
          <div className="flex flex-col gap-2.5">
            <div
              className="flex items-center justify-between gap-3 text-sm text-muted-foreground tabular-nums"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <span>
                {session.completed} / {total} complete
              </span>
              <span>{session.queue.length} left</span>
            </div>
            <Progress
              value={pct}
              label="Deck study progress"
              className="h-2 rounded-full"
            />
          </div>
        )}
      </header>

      {!current ? (
        <section
          className="flex flex-col items-center gap-6 rounded-3xl border border-border bg-surface-elevated px-5 py-8 text-center sm:px-8 sm:py-10"
          aria-live="polite"
        >
          <span className="flex size-16 items-center justify-center rounded-2xl bg-success-subtle text-success">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-2">
            <h2 className="text-3xl font-bold tracking-tight">
              {session.reviewed > 0
                ? "Session complete"
                : deck && deck.totalCards > 0
                  ? "Nothing due"
                  : "No cards yet"}
            </h2>
            {session.reviewed === 0 && (
              <p className="text-base text-muted-foreground">
                {deck && deck.totalCards > 0
                  ? "Your scheduled cards are up to date."
                  : "Add cards to start studying."}
              </p>
            )}
          </div>
          {session.reviewed > 0 && (
            <dl className="grid w-full max-w-lg grid-cols-3 gap-2 sm:gap-4">
              {[
                { label: "Completed", value: session.completed },
                { label: "Recalled", value: session.remembered },
                { label: "Again", value: session.again },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-muted/45 px-2 py-4"
                >
                  <dt className="text-sm text-muted-foreground">
                    {stat.label}
                  </dt>
                  <dd className="mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <Button
              type="button"
              onClick={onBack}
              size="lg"
              className="rounded-xl"
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back to deck
            </Button>
            {deck && deck.totalCards > 0 && !studyAll && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setStudyAll(true)}
                className="rounded-xl"
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Practice all cards
              </Button>
            )}
          </div>
        </section>
      ) : (
        <article
          key={`${current.id}-${session.reviewed}`}
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col gap-5 p-4 sm:gap-6 sm:p-8"
          )}
          aria-busy={rateMutation.isPending}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-medium",
                  STATE_BADGE[current.cardState].className
                )}
              >
                {STATE_BADGE[current.cardState].label}
              </Badge>
              <span className="min-w-0 text-sm break-words text-muted-foreground">
                {current.kind === "CUSTOM"
                  ? "Flashcard"
                  : current.question?.subjectName || "MCQ"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {current.kind === "CUSTOM" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Edit flashcard"
                  onClick={() => setEditingCard(current)}
                  disabled={rateMutation.isPending}
                  className="rounded-xl"
                >
                  <Pencil aria-hidden="true" />
                </Button>
              )}
              {current.questionId && (
                <FavoriteQuestionButton
                  saved={
                    bookmarkOverrides[current.questionId] ??
                    current.isBookmarked
                  }
                  disabled={rateMutation.isPending}
                  className="size-11 rounded-xl"
                  onToggle={() => {
                    const questionId = current.questionId!
                    const next = !(
                      bookmarkOverrides[questionId] ?? current.isBookmarked
                    )
                    setBookmarkOverrides((previous) => ({
                      ...previous,
                      [questionId]: next,
                    }))
                    toggleBookmark(questionId, next)
                  }}
                />
              )}
            </div>
          </div>
          <h2 className="text-2xl leading-relaxed font-extrabold tracking-tight wrap-anywhere sm:text-3xl">
            {current.front}
          </h2>

          {current.kind === "MCQ" && current.question && (
            <div
              className="grid gap-3"
              role="group"
              aria-label="Answer options"
            >
              {current.question.options.map((option) => {
                const selected = session.selectedKey === option.optionKey
                const correct = session.revealed && option.isCorrect
                const wrong = session.revealed && selected && !option.isCorrect
                const dimmed =
                  session.revealed && !option.isCorrect && !selected
                return (
                  <button
                    key={option.optionKey}
                    type="button"
                    disabled={session.revealed || rateMutation.isPending}
                    aria-pressed={selected}
                    onClick={() => handleSelectOption(option.optionKey)}
                    className={cn(
                      "group flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-4 sm:text-lg",
                      !session.revealed &&
                        "border-border text-foreground hover:border-primary/40 hover:bg-accent/30",
                      correct &&
                        "border-success/40 bg-success-subtle text-success",
                      wrong &&
                        "border-destructive/40 bg-destructive-subtle text-destructive-text",
                      dimmed && "border-border/60 text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold",
                        correct
                          ? "bg-success text-success-subtle"
                          : wrong
                            ? "bg-destructive text-destructive-foreground"
                            : "bg-muted text-muted-foreground"
                      )}
                    >
                      {option.optionKey}
                    </span>
                    <span className="min-w-0 flex-1 leading-relaxed wrap-anywhere">
                      {option.label}
                    </span>
                    {correct && (
                      <>
                        <CheckCircle2
                          className="size-5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="sr-only">Correct answer</span>
                      </>
                    )}
                    {wrong && (
                      <>
                        <XCircle
                          className="size-5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          Your answer was incorrect
                        </span>
                      </>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {!session.revealed ? (
            <Button
              type="button"
              size="lg"
              onClick={handleReveal}
              className="h-14 w-full rounded-2xl"
            >
              <Eye data-icon="inline-start" aria-hidden="true" />
              <span>Show Answer</span>
              <kbd
                aria-hidden="true"
                className="ml-auto hidden rounded-md border border-current/25 px-2 py-1 text-xs font-normal opacity-80 sm:block"
              >
                Space
              </kbd>
            </Button>
          ) : (
            <>
              <Separator />
              <section
                className="flex flex-col gap-3"
                aria-label="Answer"
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-muted-foreground">
                    Answer
                  </span>
                  {(pickedRight || pickedWrong) && (
                    <Badge
                      className={cn(
                        "rounded-full px-3 py-1 text-sm font-medium",
                        pickedRight
                          ? "border-success/25 bg-success-subtle text-success"
                          : "border-destructive/25 bg-destructive-subtle text-destructive-text"
                      )}
                    >
                      {pickedRight ? "Correct" : "Missed"}
                    </Badge>
                  )}
                </div>
                <p className="text-xl leading-relaxed font-semibold wrap-anywhere sm:text-2xl">
                  {current.back}
                </p>
                {current.note.trim().length > 0 && (
                  <SafeRichText
                    as="div"
                    content={current.note}
                    className="text-base leading-relaxed wrap-anywhere text-muted-foreground"
                  />
                )}
              </section>
              {submitError && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-medium">Rate your recall</p>
                  {rateMutation.isPending && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-2 text-sm text-muted-foreground"
                    >
                      <Spinner />
                      Saving…
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {RATINGS.map((button) => {
                    const interval =
                      button.rating === 1
                        ? "This session"
                        : current.intervalPreviews[button.rating]
                    const suggested = suggestedRating === button.rating
                    return (
                      <button
                        key={button.rating}
                        type="button"
                        disabled={rateMutation.isPending}
                        aria-label={`[${button.rating}] ${button.label} (${interval})`}
                        onClick={() => handleRate(button.rating)}
                        className={cn(
                          "flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-3 py-3 text-base font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none",
                          button.className,
                          suggested &&
                            "ring-2 ring-ring ring-offset-2 ring-offset-background"
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span>{button.label}</span>
                          <kbd
                            aria-hidden="true"
                            className="hidden text-xs font-normal opacity-75 sm:inline"
                          >
                            {button.rating}
                          </kbd>
                        </span>
                        <span className="text-sm font-normal tabular-nums opacity-90">
                          {interval}
                        </span>
                        {suggested && (
                          <span className="sr-only">Suggested</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </article>
      )}
      {editingCard && (
        <ManualCardDialog
          open={Boolean(editingCard)}
          onOpenChange={(open) => {
            if (!open) setEditingCard(null)
          }}
          deckId={deckId}
          editingCard={editingCard}
        />
      )}
    </div>
  )
}
