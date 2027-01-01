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
  CheckCircle2,
  Eye,
  Keyboard,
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
      "border border-primary/25 bg-accent text-accent-text hover:border-primary/50",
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
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading deck study session"
        aria-busy="true"
      >
        <span className="sr-only">Loading study session…</span>
        <Skeleton className="h-10 w-64 max-w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Skeleton className="h-88 w-full rounded-[20px]" />
          <Skeleton className="h-56 w-full rounded-[20px]" />
        </div>
      </div>
    )
  }

  if (query.isError) {
    const isLocked =
      query.error instanceof ApiError &&
      query.error.code === "LIVE_EXAM_IN_PROGRESS"
    return (
      <div className="flex w-full min-w-0 flex-col gap-5">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="w-fit">
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back
        </Button>
        <section
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col items-center gap-5 px-5 py-10 text-center sm:px-8"
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-warning-subtle text-warning">
            <Lock className="size-6" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
              {isLocked ? "Deck Paused During Exam" : "Could not load deck"}
            </h2>
            <p className="text-sm font-medium text-muted-foreground">
              {query.error instanceof ApiError
                ? query.error.message
                : "Please try again."}
            </p>
          </div>
          {isLocked ? (
            <Button asChild size="lg">
              <Link href="/exams">Go to Live Exams</Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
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
    <div className="flex w-full min-w-0 flex-col gap-5">
      <header className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Back to deck"
          onClick={onBack}
          className="shrink-0"
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h1 className="min-w-0 flex-1 truncate font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-[26px]">
          {deck?.name ?? "Study deck"}
        </h1>
      </header>

      {!current ? (
        <section
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col items-center gap-5 px-5 py-10 text-center sm:px-8"
          )}
          aria-live="polite"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-success-subtle text-success">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {session.reviewed > 0
                ? "Session complete"
                : deck && deck.totalCards > 0
                  ? "Nothing due"
                  : "No cards yet"}
            </h2>
            {session.reviewed === 0 && (
              <p className="text-sm font-medium text-muted-foreground">
                {deck && deck.totalCards > 0
                  ? "Your scheduled cards are up to date."
                  : "Add cards to start studying."}
              </p>
            )}
          </div>
          {session.reviewed > 0 && (
            <dl className="grid w-full max-w-md grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-xl bg-muted/65 px-3 py-3">
                <dt className="text-xs font-bold text-muted-foreground">
                  Completed
                </dt>
                <dd className="mt-1 font-display text-2xl font-extrabold tracking-tight tabular-nums">
                  {session.completed}
                </dd>
              </div>
              <div className="rounded-xl bg-success-subtle px-3 py-3">
                <dt className="text-xs font-bold text-success">Recalled</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold tracking-tight text-success tabular-nums">
                  {session.remembered}
                </dd>
              </div>
              <div className="rounded-xl bg-warning-subtle px-3 py-3">
                <dt className="text-xs font-bold text-warning">Again</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold tracking-tight text-warning tabular-nums">
                  {session.again}
                </dd>
              </div>
            </dl>
          )}
          <div className="flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row">
            <Button type="button" onClick={onBack} size="lg">
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back to deck
            </Button>
            {deck && deck.totalCards > 0 && !studyAll && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setStudyAll(true)}
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Practice all cards
              </Button>
            )}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-stretch">
          <article
            key={`${current.id}-${session.reviewed}`}
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-6 p-6 sm:p-8"
            )}
            aria-busy={rateMutation.isPending}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge variant="accent" className="tabular-nums">
                    Card {session.completed + 1} of {total}
                  </Badge>
                  <Badge className={STATE_BADGE[current.cardState].className}>
                    {STATE_BADGE[current.cardState].label}
                  </Badge>
                  <Badge variant="outline">
                    {current.kind === "CUSTOM"
                      ? "Flashcard"
                      : current.question?.subjectName || "MCQ"}
                  </Badge>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {current.kind === "CUSTOM" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Edit flashcard"
                      onClick={() => setEditingCard(current)}
                      disabled={rateMutation.isPending}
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
                      className="size-9 rounded-xl"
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

              <Progress
                value={pct}
                label="Deck session progress"
                className="h-1.5"
              />
            </div>

            <div className="flex flex-col items-center py-2 text-center">
              <h2 className="max-w-2xl font-display text-2xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-[28px]">
                {current.front}
              </h2>
            </div>

            {current.kind === "MCQ" && current.question && (
              <div
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                role="group"
                aria-label="Answer options"
              >
                {current.question.options.map((option) => {
                  const selected = session.selectedKey === option.optionKey
                  const correct = session.revealed && option.isCorrect
                  const wrong =
                    session.revealed && selected && !option.isCorrect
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
                        "group flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:text-[15px]",
                        !session.revealed &&
                          "cursor-pointer border-border bg-surface-elevated font-semibold text-foreground hover:border-primary/40 hover:bg-muted/45",
                        correct &&
                          "border-success/45 bg-success-subtle font-bold text-success",
                        wrong &&
                          "border-destructive/45 bg-destructive-subtle font-bold text-destructive-text",
                        dimmed && "border-border/60 text-muted-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold",
                          correct
                            ? "bg-success text-success-subtle"
                            : wrong
                              ? "bg-destructive text-destructive-foreground"
                              : "bg-muted text-muted-foreground"
                        )}
                      >
                        {option.optionKey}
                      </span>
                      <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
                        {option.label}
                      </span>
                      {correct && (
                        <>
                          <CheckCircle2
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="sr-only">Correct answer</span>
                        </>
                      )}
                      {wrong && (
                        <>
                          <XCircle
                            className="size-4 shrink-0"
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
                className="h-12 w-full rounded-xl font-extrabold"
              >
                <Eye data-icon="inline-start" aria-hidden="true" />
                <span>Show Answer</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-bold opacity-80 sm:inline"
                >
                  Space
                </kbd>
              </Button>
            ) : (
              <div className="flex flex-col gap-5">
                <section
                  className="mx-auto flex w-full max-w-xl flex-col items-center gap-2 rounded-2xl border border-primary/20 bg-accent/55 px-5 py-4 text-center"
                  aria-label="Answer"
                  aria-live="polite"
                >
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground">
                      Answer
                    </span>
                    {(pickedRight || pickedWrong) && (
                      <Badge
                        variant={pickedRight ? "success" : "destructive"}
                      >
                        {pickedRight ? "Correct" : "Missed"}
                      </Badge>
                    )}
                  </div>
                  <p className="font-display text-lg leading-snug font-extrabold wrap-anywhere text-accent-text sm:text-xl">
                    {current.back}
                  </p>
                  {current.note.trim().length > 0 && (
                    <SafeRichText
                      as="div"
                      content={current.note}
                      className="text-xs leading-relaxed font-semibold wrap-anywhere text-muted-foreground sm:text-sm"
                    />
                  )}
                </section>

                {submitError && (
                  <Alert variant="destructive" role="alert">
                    <AlertDescription className="text-sm font-bold">
                      {submitError}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-muted-foreground">
                      Rate your recall
                    </p>
                    {rateMutation.isPending && (
                      <span
                        role="status"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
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
                            "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-3 text-sm font-extrabold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none",
                            button.className,
                            suggested &&
                              "ring-2 ring-ring ring-offset-2 ring-offset-background"
                          )}
                        >
                          <span>{button.label}</span>
                          <span className="text-[11px] font-bold tabular-nums opacity-85">
                            {interval}
                          </span>
                          {suggested && (
                            <span className="sr-only">Suggested</span>
                          )}
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/60 bg-muted/50 px-3.5 py-2 text-xs font-medium text-muted-foreground">
                    <Keyboard
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Shortcuts:</span>
                    <span>Space reveal answer</span>
                    <span>1 to 4 rate card</span>
                  </div>
                </div>
              </div>
            )}
          </article>

          {/* Queue Summary Sidebar */}
          <aside
            aria-label="Queue summary"
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-3.5 p-5 sm:p-6"
            )}
          >
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Queue Summary
            </h2>

            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between rounded-xl bg-warning-subtle px-4 py-3 text-warning">
                <span className="text-sm font-bold">Remaining</span>
                <span className="font-display text-lg font-extrabold tabular-nums">
                  {session.queue.length}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-accent px-4 py-3 text-accent-text">
                <span className="text-sm font-bold">Recalled</span>
                <span className="font-display text-lg font-extrabold tabular-nums">
                  {session.remembered}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-success-subtle px-4 py-3 text-success">
                <span className="text-sm font-bold">Completed</span>
                <span className="font-display text-lg font-extrabold tabular-nums">
                  {session.completed}
                </span>
              </div>
            </div>

            <div
              className="mt-auto flex flex-col gap-1.5 pt-2"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground tabular-nums">
                <span>Today&apos;s progress</span>
                <span className="font-bold text-foreground">
                  {session.completed} / {total}
                </span>
              </div>
              <Progress
                value={pct}
                label="Deck study progress"
                className="h-1.5"
              />
            </div>
          </aside>
        </div>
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
