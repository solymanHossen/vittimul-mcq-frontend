"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { ManualCardDialog } from "@/components/platform/anki-deck-dialogs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import {
  createInitialProgress,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import type { FsrsRating, OptionKey } from "@/types/domain"
import type { StudyDeckCardItem, StudyDeckSummary } from "@/types/study-deck"
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Star,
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

const RATINGS: Array<{
  rating: FsrsRating
  label: string
}> = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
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
  onNavigateTab,
}: {
  deckId: string
  initialStudyAll?: boolean
  onBack: () => void
  onNavigateTab?: (tab: "decks" | "add" | "browse" | "stats") => void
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
          const nowMs = Date.now()
          const nextProg = scheduleFsrsReview(
            {
              ...createInitialProgress(active.questionId ?? active.id, nowMs),
              repetitions: active.repetitions,
              intervalDays: active.intervalDays,
              mistakeCount: active.mistakeCount,
              lastReviewedAtMs: active.lastReviewedAtMs,
            },
            1,
            nowMs
          )
          const requeued: StudyDeckCardItem = {
            ...active,
            cardState: "RELEARN",
            repetitions: nextProg.repetitions,
            mistakeCount: nextProg.mistakeCount,
            intervalPreviews: previewFsrsIntervals(nextProg, nowMs),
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
      void queryClient.invalidateQueries({ queryKey: ["decks", "overview"] })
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

  const queueCounts = session.queue.reduce(
    (acc, item) => {
      if (item.cardState === "NEW") acc.newCount += 1
      else if (item.cardState === "RELEARN") acc.learnCount += 1
      else acc.dueCount += 1
      return acc
    },
    { newCount: 0, learnCount: 0, dueCount: 0 }
  )

  if (query.isPending && !query.data) {
    return (
      <div
        className="flex min-h-[calc(100dvh-10rem)] w-full min-w-0 flex-col items-center justify-between rounded-[20px] border border-border bg-surface-elevated p-6"
        role="status"
        aria-label="Loading deck study session"
        aria-busy="true"
      >
        <span className="sr-only">Loading study session…</span>
        <Skeleton className="h-9 w-80 max-w-full rounded-full" />
        <Skeleton className="h-10 w-2/3 max-w-xl rounded-xl" />
        <Skeleton className="h-9 w-40 rounded-full" />
      </div>
    )
  }

  if (query.isError) {
    const isLocked =
      query.error instanceof ApiError &&
      query.error.code === "LIVE_EXAM_IN_PROGRESS"
    return (
      <div className="flex min-h-[calc(100dvh-10rem)] w-full min-w-0 flex-col rounded-[20px] border border-border bg-surface-elevated p-6 sm:p-10">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="w-fit rounded-full"
        >
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back
        </Button>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-warning-subtle text-warning">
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
            <Button asChild size="lg" className="rounded-full px-6">
              <Link href="/exams">Go to Live Exams</Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="rounded-full px-6"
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
        </div>
      </div>
    )
  }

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

  const activeSaved =
    current?.questionId != null
      ? (bookmarkOverrides[current.questionId] ?? current.isBookmarked)
      : false

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] w-full min-w-0 flex-col justify-between gap-8 rounded-[20px] border border-border bg-surface-elevated px-4 py-5 sm:px-8 sm:py-6">
      {/* Top Centered Floating Pill Bar (matches Figma v4 Zen Anki UX) */}
      <div className="flex flex-col items-center gap-3">
        <nav
          aria-label="Study navigation"
          className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-border bg-surface-elevated p-1 shadow-xs"
        >
          <button
            type="button"
            onClick={onBack}
            className="cursor-pointer rounded-full bg-accent px-4 py-1.5 text-sm font-bold text-accent-text transition-colors"
          >
            Decks
          </button>
          <button
            type="button"
            onClick={() => (onNavigateTab ? onNavigateTab("add") : onBack())}
            className="cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigateTab ? onNavigateTab("browse") : onBack()
            }
            className="cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => (onNavigateTab ? onNavigateTab("stats") : onBack())}
            className="cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Stats
          </button>
          <button
            type="button"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw
              className={cn("size-3.5", query.isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Sync
          </button>
        </nav>

        <div className="sr-only">
          <span>{deck?.name ?? "Study deck"}</span>
        </div>
      </div>

      {/* Main Zen White Canvas */}
      {!current ? (
        <section
          className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-5 py-10 text-center"
          aria-live="polite"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-success-subtle text-success">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1.5">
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
            <dl className="grid w-full grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-muted/40 px-3 py-3">
                <dt className="text-xs font-bold text-muted-foreground">
                  Completed
                </dt>
                <dd className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                  {session.completed}
                </dd>
              </div>
              <div className="rounded-xl border border-success/25 bg-success-subtle px-3 py-3">
                <dt className="text-xs font-bold text-success">Recalled</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-success tabular-nums">
                  {session.remembered}
                </dd>
              </div>
              <div className="rounded-xl border border-warning/25 bg-warning-subtle px-3 py-3">
                <dt className="text-xs font-bold text-warning">Again</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-warning tabular-nums">
                  {session.again}
                </dd>
              </div>
            </dl>
          )}
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onBack}
              className="rounded-full px-6"
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back to deck
            </Button>
            {deck && deck.totalCards > 0 && !studyAll && (
              <Button
                type="button"
                size="lg"
                onClick={() => setStudyAll(true)}
                className="rounded-full px-6"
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
          aria-busy={rateMutation.isPending}
          className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center gap-6 pt-4 pb-8 text-center"
        >
          {/* Single clean question prompt (exact Pic 1 & Pic 2 Zen rhythm) */}
          <h1
            className={cn(
              "max-w-3xl font-display leading-snug tracking-tight text-pretty wrap-anywhere text-foreground",
              session.revealed
                ? "text-lg font-medium sm:text-xl"
                : "text-xl font-semibold sm:text-2xl"
            )}
          >
            {current.front}
          </h1>

          {/* Options grid ONLY for MCQ cards */}
          {current.kind === "MCQ" && current.question && (
            <div
              className="grid w-full max-w-2xl grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2"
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
                      "group flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      !session.revealed &&
                        "cursor-pointer border-border bg-surface-elevated font-medium text-foreground hover:border-primary/45 hover:bg-muted/40",
                      correct &&
                        "border-success/45 bg-success-subtle font-bold text-success",
                      wrong &&
                        "border-destructive/45 bg-destructive-subtle font-bold text-destructive-text",
                      dimmed && "border-border/60 text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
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

          {/* Answer Revealed Section (exact Pic 2: crisp hairline divider -> bold answer -> clean mnemonic/list) */}
          {session.revealed && (
            <section
              className="flex w-full max-w-3xl flex-col items-center gap-5"
              aria-label="Answer"
              aria-live="polite"
            >
              <Separator className="my-1" />

              <p className="font-display text-2xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-[26px]">
                {current.back}
              </p>

              {current.note.trim().length > 0 && (
                <SafeRichText
                  as="div"
                  content={current.note}
                  className="max-w-2xl text-sm leading-relaxed font-medium whitespace-pre-line wrap-anywhere text-foreground/85 sm:text-base"
                />
              )}

              {submitError && (
                <Alert variant="destructive" role="alert" className="max-w-xl">
                  <AlertDescription className="text-sm font-bold">
                    {submitError}
                  </AlertDescription>
                </Alert>
              )}
            </section>
          )}
        </article>
      )}

      {/* Bottom 3-Zone Anki Dock (Left: Edit/Back | Center: Counts + Show Answer or Again/Hard/Good/Easy | Right: More) */}
      {current && (
        <footer className="flex flex-wrap items-end justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            {current.kind === "CUSTOM" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full px-5 font-semibold"
                onClick={() => setEditingCard(current)}
                disabled={rateMutation.isPending}
              >
                <Pencil data-icon="inline-start" aria-hidden="true" />
                Edit
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Back to deck"
              className="rounded-full px-4 font-semibold"
              onClick={onBack}
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back
            </Button>
          </div>

          <div className="flex flex-col items-center gap-2">
            {!session.revealed ? (
              <>
                <div
                  className="flex items-center gap-1.5 text-xs font-bold tabular-nums"
                  aria-label={`${queueCounts.newCount} new, ${queueCounts.learnCount} learning, ${queueCounts.dueCount} due remaining`}
                >
                  <span
                    className={cn(
                      "text-primary",
                      current.cardState === "NEW" &&
                        "underline decoration-2 underline-offset-4"
                    )}
                  >
                    {queueCounts.newCount}
                  </span>
                  <span className="text-muted-foreground/60">+</span>
                  <span
                    className={cn(
                      "text-destructive-text",
                      current.cardState === "RELEARN" &&
                        "underline decoration-2 underline-offset-4"
                    )}
                  >
                    {queueCounts.learnCount}
                  </span>
                  <span className="text-muted-foreground/60">+</span>
                  <span
                    className={cn(
                      "text-success",
                      (current.cardState === "DUE" ||
                        current.cardState === "MASTERED") &&
                        "underline decoration-2 underline-offset-4"
                    )}
                  >
                    {queueCounts.dueCount}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={handleReveal}
                  className="rounded-full border-border px-7 font-bold shadow-xs"
                >
                  Show Answer
                </Button>
              </>
            ) : (
              <div className="flex flex-wrap items-end justify-center gap-2.5">
                {RATINGS.map((button) => {
                  const interval = current.intervalPreviews[button.rating]
                  const suggested =
                    suggestedRating === button.rating ||
                    (suggestedRating === null && button.rating === 3)
                  return (
                    <div
                      key={button.rating}
                      className="flex flex-col items-center gap-1"
                    >
                      <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                        {interval}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={rateMutation.isPending}
                        aria-label={`[${button.rating}] ${button.label} (${interval})`}
                        onClick={() => handleRate(button.rating)}
                        className={cn(
                          "min-w-21 rounded-full px-5 font-semibold shadow-xs",
                          suggested &&
                            "border-primary bg-accent font-bold text-accent-text hover:bg-accent/90"
                        )}
                      >
                        {button.label}
                      </Button>
                    </div>
                  )
                })}
                {rateMutation.isPending && (
                  <span role="status" className="sr-only">
                    Saving rating…
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-4 font-semibold"
                >
                  More
                  <ChevronDown data-icon="inline-end" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
                <DropdownMenuGroup>
                  {current.kind === "CUSTOM" && (
                    <DropdownMenuItem onClick={() => setEditingCard(current)}>
                      <Pencil aria-hidden="true" />
                      Edit card
                    </DropdownMenuItem>
                  )}
                  {current.questionId && (
                    <DropdownMenuItem
                      onClick={() => {
                        const questionId = current.questionId!
                        const next = !activeSaved
                        setBookmarkOverrides((prev) => ({
                          ...prev,
                          [questionId]: next,
                        }))
                        toggleBookmark(questionId, next)
                      }}
                    >
                      <Star
                        className={cn(activeSaved && "fill-current")}
                        aria-hidden="true"
                      />
                      {activeSaved ? "Remove from saved" : "Save question"}
                    </DropdownMenuItem>
                  )}
                  {!studyAll && (
                    <DropdownMenuItem onClick={() => setStudyAll(true)}>
                      <RotateCcw aria-hidden="true" />
                      Practice all cards
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={onBack}>
                    <ArrowLeft aria-hidden="true" />
                    Back to deck
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
                  Space to reveal, 1–4 to rate
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </footer>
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
