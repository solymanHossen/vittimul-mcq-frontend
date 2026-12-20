"use client"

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
      if (!current || rateMutation.isPending) return
      rateMutation.mutate({ cardId: current.id, rating })
    },
    [current, rateMutation]
  )

  useEffect(() => {
    if (!current || editingCard) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return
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
  }, [current, editingCard, session.revealed, handleReveal, handleRate])

  if (query.isPending && !query.data) {
    return (
      <div
        className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-3"
        role="status"
        aria-label="Loading deck study session"
        aria-busy="true"
      >
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-9 w-56 rounded-md" />
          <Skeleton className="h-8 w-36 rounded-md" />
        </div>
        <Skeleton className="h-1.5 w-full rounded-sm" />
        <Skeleton className="h-80 w-full rounded-lg bg-surface-elevated shadow-2xs" />
      </div>
    )
  }

  if (query.isError) {
    const isLocked =
      query.error instanceof ApiError &&
      query.error.code === "LIVE_EXAM_IN_PROGRESS"
    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="h-9 w-fit rounded-md border-border px-3 font-bold text-foreground hover:border-primary/40 hover:bg-muted/50"
        >
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back
        </Button>
        <section className="flex flex-col items-center gap-3.5 rounded-lg border border-border bg-surface-elevated px-4 py-5 text-center shadow-2xs sm:px-5">
          <span className="flex size-11 items-center justify-center rounded-lg bg-warning-subtle text-warning">
            <Lock className="size-5.5" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              {isLocked ? "Deck Paused During Exam" : "Could Not Load Deck"}
            </h2>
            <p className="text-sm font-medium text-muted-foreground">
              {query.error instanceof ApiError
                ? query.error.message
                : "Please try again."}
            </p>
          </div>
          {isLocked ? (
            <Button asChild size="sm" className="h-9 rounded-md font-bold">
              <Link href="/exams">Go to Live Exams</Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => void query.refetch()}
              className="h-9 rounded-md font-bold"
            >
              Try Again
            </Button>
          )}
        </section>
      </div>
    )
  }

  const total = session.completed + session.queue.length
  const pct = total > 0 ? Math.round((session.completed / total) * 100) : 0
  const remNew = session.queue.filter((c) => c.cardState === "NEW").length
  const remLearn = session.queue.filter((c) => c.cardState === "RELEARN").length
  const remDue = session.queue.filter(
    (c) => c.cardState === "DUE" || c.cardState === "MASTERED"
  ).length

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-3.5">
      <header className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Back to deck"
              onClick={onBack}
              className="shrink-0 rounded-md border-border text-foreground hover:border-primary/40 hover:bg-muted/50"
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <h1 className="truncate font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
              {deck?.name ?? "Study Deck"}
            </h1>
          </div>

          {current && (
            <div className="inline-flex items-center gap-2.5 rounded-md border border-border bg-surface-elevated px-3 py-1.5 text-xs font-extrabold shadow-2xs tabular-nums">
              <span className="text-accent-text">{remNew} New</span>
              <span className="text-destructive-text">{remLearn} Learn</span>
              <span className="text-success">{remDue} Due</span>
            </div>
          )}
        </div>

        {current && (
          <Progress value={pct} label="Deck study progress" className="h-1.5" />
        )}
      </header>

      {!current ? (
        <section className="flex flex-col items-center gap-4 rounded-lg border border-border bg-surface-elevated px-4 py-5 text-center shadow-2xs sm:px-5">
          <span className="flex size-11 items-center justify-center rounded-lg bg-success-subtle text-success">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {session.reviewed > 0
                ? "Deck Session Complete!"
                : "Nothing Due Right Now"}
            </h2>
            <p className="text-sm font-medium text-muted-foreground">
              {deck && deck.totalCards > 0
                ? "All scheduled cards in this deck are caught up."
                : "Add flashcards or import MCQs into this deck to start studying."}
            </p>
          </div>

          {session.reviewed > 0 && (
            <div className="grid w-full max-w-md grid-cols-3 gap-2.5">
              <div className="rounded-md border border-border bg-muted/40 p-3">
                <p className="text-xl font-extrabold tabular-nums sm:text-2xl">
                  {session.completed}
                </p>
                <p className="text-xs font-bold text-muted-foreground">
                  Mastered
                </p>
              </div>
              <div className="rounded-md border border-success/25 bg-success-subtle p-3 text-success">
                <p className="text-xl font-extrabold tabular-nums sm:text-2xl">
                  {session.remembered}
                </p>
                <p className="text-xs font-bold">Recalled</p>
              </div>
              <div className="rounded-md border border-destructive/25 bg-destructive-subtle p-3 text-destructive-text">
                <p className="text-xl font-extrabold tabular-nums sm:text-2xl">
                  {session.again}
                </p>
                <p className="text-xs font-bold">Repeated</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              onClick={onBack}
              size="sm"
              className="h-9 rounded-md px-4 font-extrabold"
            >
              Back to Deck
            </Button>
            {deck && deck.totalCards > 0 && !studyAll && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStudyAll(true)}
                className="h-9 rounded-md border-border px-4 font-bold text-foreground hover:border-primary/40 hover:bg-muted/50"
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Practice All Cards
              </Button>
            )}
          </div>
        </section>
      ) : (
        <article
          key={`${current.id}-${session.reviewed}`}
          className="flex flex-col gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="accent"
                className="font-extrabold text-accent-text tabular-nums"
              >
                {String(session.completed + 1).padStart(2, "0")}
              </Badge>
              <Badge
                className={cn(
                  "font-bold",
                  STATE_BADGE[current.cardState].className
                )}
              >
                {STATE_BADGE[current.cardState].label}
              </Badge>
              <Badge variant="outline" className="font-semibold">
                {current.kind === "CUSTOM"
                  ? "My Card"
                  : current.question?.subjectName || "MCQ"}
              </Badge>
            </div>

            <div className="flex items-center gap-1.5">
              {current.kind === "CUSTOM" && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="Edit flashcard"
                  onClick={() => setEditingCard(current)}
                  className="rounded-md border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground"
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
                  onToggle={() => {
                    const qId = current.questionId!
                    const next = !(
                      bookmarkOverrides[qId] ?? current.isBookmarked
                    )
                    setBookmarkOverrides((p) => ({ ...p, [qId]: next }))
                    toggleBookmark(qId, next)
                  }}
                />
              )}
            </div>
          </div>

          <h2 className="font-display text-lg leading-relaxed font-extrabold tracking-tight text-foreground wrap-anywhere text-pretty sm:text-xl">
            {current.front}
          </h2>

          {/* MCQ Interactive Options */}
          {current.kind === "MCQ" && current.question && (
            <div className="grid grid-cols-1 gap-2">
              {current.question.options.map((opt) => {
                const isSelected = session.selectedKey === opt.optionKey
                const showCorrect = session.revealed && opt.isCorrect
                const showWrong =
                  session.revealed && isSelected && !opt.isCorrect
                const showDim =
                  session.revealed && !opt.isCorrect && !isSelected
                return (
                  <button
                    key={opt.optionKey}
                    type="button"
                    disabled={session.revealed || rateMutation.isPending}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectOption(opt.optionKey)}
                    className={cn(
                      "group flex min-h-12 w-full items-center gap-3 rounded-md border px-3.5 py-2.5 text-left text-sm transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-base",
                      !session.revealed &&
                        "cursor-pointer border-border bg-surface-elevated font-semibold text-foreground hover:border-primary/45 hover:bg-muted/50",
                      showCorrect &&
                        "border-success/50 bg-success-subtle font-bold text-success",
                      showWrong &&
                        "border-destructive/50 bg-destructive-subtle font-bold text-destructive-text",
                      showDim &&
                        "border-border/60 bg-muted/30 text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-extrabold transition-colors",
                        !session.revealed &&
                          "bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground",
                        showCorrect && "bg-success text-success-subtle",
                        showWrong &&
                          "bg-destructive text-destructive-foreground",
                        showDim && "bg-muted text-muted-foreground"
                      )}
                    >
                      {opt.optionKey}
                    </span>
                    <span className="flex-1 leading-snug wrap-anywhere text-pretty">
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
                        className="size-5 shrink-0 text-destructive-text"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {!session.revealed ? (
            <div className="flex flex-col gap-2 pt-1">
              <p className="text-center text-xs font-medium text-muted-foreground">
                {current.kind === "MCQ"
                  ? "Tap an option to test yourself, or reveal the answer below."
                  : "Think of the answer first, then tap Show Answer."}
              </p>
              <Button
                type="button"
                size="default"
                onClick={handleReveal}
                className="h-10 w-full rounded-md text-sm font-extrabold"
              >
                <Eye data-icon="inline-start" aria-hidden="true" />
                <span>Show Answer</span>
                <Badge className="hidden bg-primary-foreground/20 text-xs font-bold text-primary-foreground sm:inline-flex">
                  Space
                </Badge>
              </Button>
            </div>
          ) : (
            (() => {
              const correctOpt = current.question?.options.find(
                (o) => o.isCorrect
              )
              const pickedWrong =
                session.selectedKey !== null &&
                correctOpt?.optionKey !== session.selectedKey
              const pickedRight =
                session.selectedKey !== null &&
                correctOpt?.optionKey === session.selectedKey
              const suggestedRating: FsrsRating | null = pickedWrong
                ? 1
                : pickedRight
                  ? 3
                  : null
              const ratingPrompt = pickedWrong
                ? "Missed it — tap Again so it comes back soon in this session."
                : pickedRight
                  ? "Nice! Tap Good for normal review, or Easy if it was effortless."
                  : "How easily did you remember this? We will schedule it accordingly."

              return (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-base leading-relaxed font-extrabold text-foreground wrap-anywhere text-pretty sm:text-lg">
                        {current.back}
                      </p>
                      {(pickedRight || pickedWrong) && (
                        <Badge
                          className={cn(
                            "font-extrabold",
                            pickedRight
                              ? "border border-success/25 bg-success-subtle text-success"
                              : "border border-destructive/25 bg-destructive-subtle text-destructive-text"
                          )}
                        >
                          {pickedRight ? "Correct" : "Missed"}
                        </Badge>
                      )}
                    </div>
                    {current.note.trim().length > 0 && (
                      <SafeRichText
                        as="p"
                        className="text-sm leading-relaxed font-medium text-muted-foreground wrap-anywhere text-pretty"
                        content={current.note}
                      />
                    )}
                  </div>

                  {submitError && (
                    <Alert variant="destructive" role="alert">
                      <AlertDescription className="font-semibold">
                        {submitError}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex flex-col gap-2">
                    <p className="text-center text-xs font-semibold text-muted-foreground">
                      {ratingPrompt}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {RATINGS.map((btn) => {
                        const interval =
                          btn.rating === 1
                            ? "This session"
                            : current.intervalPreviews[btn.rating]
                        const isSuggested = suggestedRating === btn.rating
                        return (
                          <button
                            key={btn.rating}
                            type="button"
                            disabled={rateMutation.isPending}
                            aria-label={`[${btn.rating}] ${btn.label} (${interval})`}
                            onClick={() => handleRate(btn.rating)}
                            className={cn(
                              "flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-3 py-2.5 text-sm font-extrabold transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                              btn.className,
                              isSuggested &&
                                "ring-2 ring-ring ring-offset-2 ring-offset-background"
                            )}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span>{btn.label}</span>
                              <span className="hidden size-5 items-center justify-center rounded-sm bg-current/12 text-xs font-bold tabular-nums sm:inline-flex">
                                {btn.rating}
                              </span>
                            </span>
                            <span className="text-xs font-semibold opacity-85 tabular-nums">
                              {interval}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })()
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
