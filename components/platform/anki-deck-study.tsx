"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { ManualCardDialog } from "@/components/platform/anki-deck-dialogs"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Button } from "@/components/ui/button"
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
    NEW: { label: "New", className: "bg-primary/12 text-primary" },
    RELEARN: {
      label: "Learn",
      className: "bg-destructive-subtle/85 text-destructive",
    },
    DUE: { label: "Due", className: "bg-success-subtle/85 text-success" },
    MASTERED: {
      label: "Review",
      className: "bg-secondary text-muted-foreground",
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
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <Skeleton className="h-10 w-56 rounded-full" />
        <Skeleton className="h-1.5 w-full rounded-full" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    )
  }

  if (query.isError) {
    const isLocked =
      query.error instanceof ApiError &&
      query.error.code === "LIVE_EXAM_IN_PROGRESS"
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          className="w-fit rounded-full px-3 text-muted-foreground"
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>
        <section className="flex flex-col items-center gap-4 rounded-3xl bg-card p-10 text-center shadow-sm">
          <span className="flex size-14 items-center justify-center rounded-full bg-warning-subtle text-warning">
            <Lock className="size-6" />
          </span>
          <h2 className="text-xl font-semibold">
            {isLocked ? "Deck Paused During Exam" : "Could Not Load Deck"}
          </h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {query.error instanceof ApiError
              ? query.error.message
              : "Please try again."}
          </p>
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Back to deck"
              onClick={onBack}
              className="size-9 shrink-0 rounded-full bg-card shadow-2xs hover:bg-secondary"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {deck?.name ?? "Study Deck"}
            </h1>
          </div>

          {current && (
            <div className="inline-flex items-center gap-3 rounded-full bg-card px-4 py-1.5 text-xs font-semibold shadow-sm tabular-nums">
              <span className="text-primary">{remNew} New</span>
              <span className="text-destructive">{remLearn} Learn</span>
              <span className="text-success">{remDue} Due</span>
            </div>
          )}
        </div>

        {current && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/85">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </header>

      {!current ? (
        <section className="flex flex-col items-center gap-6 rounded-3xl bg-linear-to-br from-card via-card to-success/[0.06] p-8 text-center shadow-sm sm:p-12">
          <span className="flex size-16 items-center justify-center rounded-full bg-success-subtle text-success">
            <CheckCircle2 className="size-8" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-2xl font-semibold tracking-tight">
              {session.reviewed > 0 ? "Deck Session Complete!" : "Nothing Due Right Now"}
            </h2>
            <p className="text-[15px] text-muted-foreground">
              {deck && deck.totalCards > 0
                ? "All scheduled cards in this deck are caught up."
                : "Add flashcards or import MCQs into this deck to start studying."}
            </p>
          </div>

          {session.reviewed > 0 && (
            <div className="grid w-full max-w-md grid-cols-3 gap-3">
              <div className="rounded-2xl bg-secondary/65 p-3.5">
                <p className="text-2xl font-semibold tabular-nums">
                  {session.completed}
                </p>
                <p className="text-xs text-muted-foreground">Mastered</p>
              </div>
              <div className="rounded-2xl bg-success-subtle/70 p-3.5 text-success">
                <p className="text-2xl font-semibold tabular-nums">
                  {session.remembered}
                </p>
                <p className="text-xs opacity-90">Recalled</p>
              </div>
              <div className="rounded-2xl bg-destructive-subtle/65 p-3.5 text-destructive">
                <p className="text-2xl font-semibold tabular-nums">
                  {session.again}
                </p>
                <p className="text-xs opacity-90">Repeated</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={onBack} size="lg" className="h-11 rounded-full px-6">
              Back to Deck
            </Button>
            {deck && deck.totalCards > 0 && !studyAll && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setStudyAll(true)}
                className="h-11 rounded-full px-6"
              >
                <RotateCcw className="size-4" />
                Practice All Cards
              </Button>
            )}
          </div>
        </section>
      ) : (
        <article
          key={`${current.id}-${session.reviewed}`}
          className="flex flex-col gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/12 px-2.5 text-xs font-semibold text-primary tabular-nums">
                {String(session.completed + 1).padStart(2, "0")}
              </span>
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  STATE_BADGE[current.cardState].className
                )}
              >
                {STATE_BADGE[current.cardState].label}
              </span>
              <span className="rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-muted-foreground">
                {current.kind === "CUSTOM"
                  ? "My Card"
                  : current.question?.subjectName || "MCQ"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {current.kind === "CUSTOM" && (
                <button
                  type="button"
                  aria-label="Edit flashcard"
                  onClick={() => setEditingCard(current)}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-secondary/65 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Pencil className="size-3.5" />
                </button>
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

          <h2 className="leading-relaxed wrap-anywhere text-pretty text-xl leading-relaxed font-medium tracking-tight text-foreground sm:text-[24px]">
            {current.front}
          </h2>

          {/* MCQ Interactive Options */}
          {current.kind === "MCQ" && current.question && (
            <div className="grid grid-cols-1 gap-2.5">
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
                    onClick={() => handleSelectOption(opt.optionKey)}
                    className={cn(
                      "group flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left text-[15px] transition-all sm:px-5 sm:text-base",
                      !session.revealed &&
                        "cursor-pointer bg-secondary/55 hover:bg-secondary",
                      showCorrect &&
                        "bg-success-subtle font-medium text-success shadow-2xs",
                      showWrong &&
                        "bg-destructive-subtle font-medium text-destructive",
                      showDim && "bg-secondary/35 text-muted-foreground/75"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                        !session.revealed &&
                          "bg-card shadow-2xs group-hover:bg-primary group-hover:text-primary-foreground",
                        showCorrect && "bg-success text-success-subtle",
                        showWrong && "bg-destructive text-destructive-subtle",
                        showDim && "bg-card/70 text-muted-foreground"
                      )}
                    >
                      {opt.optionKey}
                    </span>
                    <span className="leading-relaxed wrap-anywhere text-pretty flex-1">{opt.label}</span>
                    {showCorrect && <CheckCircle2 className="size-5 shrink-0" />}
                    {showWrong && <XCircle className="size-5 shrink-0" />}
                  </button>
                )
              })}
            </div>
          )}

          {!session.revealed ? (
            <div className="flex flex-col gap-2.5 pt-1">
              <p className="text-center text-xs text-muted-foreground">
                {current.kind === "MCQ"
                  ? "Tap an option to test yourself, or reveal the answer below."
                  : "Think of the answer first, then tap Show Answer."}
              </p>
              <Button
                type="button"
                size="lg"
                onClick={handleReveal}
                className="h-12 w-full gap-2 rounded-full text-[15px] shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:shadow-md"
              >
                <Eye className="size-4.5" />
                Show Answer
                <span className="hidden rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px] sm:inline-flex">
                  Space
                </span>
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
                <div className="flex flex-col gap-5 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
                  <div className="flex flex-col gap-2.5 rounded-2xl bg-secondary/55 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="leading-relaxed wrap-anywhere text-pretty text-lg leading-relaxed font-semibold text-foreground">
                        {current.back}
                      </p>
                      {(pickedRight || pickedWrong) && (
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            pickedRight
                              ? "bg-success-subtle text-success"
                              : "bg-destructive-subtle text-destructive"
                          )}
                        >
                          {pickedRight ? "Correct" : "Missed"}
                        </span>
                      )}
                    </div>
                    {current.note.trim().length > 0 && (
                      <SafeRichText
                        as="p"
                        className="leading-relaxed wrap-anywhere text-pretty text-[15px] leading-relaxed text-muted-foreground"
                        content={current.note}
                      />
                    )}
                  </div>

                  {submitError && (
                    <p className="rounded-2xl bg-destructive-subtle px-4 py-3 text-sm font-medium text-destructive">
                      {submitError}
                    </p>
                  )}

                  <div className="flex flex-col gap-2.5">
                    <p className="text-center text-xs font-medium text-muted-foreground">
                      {ratingPrompt}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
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
                            onClick={() => handleRate(btn.rating)}
                            className={cn(
                              "flex cursor-pointer flex-col items-center gap-1 rounded-2xl px-3 py-3.5 text-sm font-semibold shadow-2xs transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:shadow-md disabled:opacity-60",
                              btn.className,
                              isSuggested &&
                                "ring-2 ring-current/35 ring-offset-2 ring-offset-card"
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
