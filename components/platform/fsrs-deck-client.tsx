"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { DeckFormDialog } from "@/components/platform/anki-deck-dialogs"
import { AnkiDeckWorkspace } from "@/components/platform/anki-deck-workspace"
import type {
  FsrsRating,
  OptionKey,
  QuestionOption,
  Subject,
  UserQuestionProgress,
} from "@/types/domain"
import type { StudyDeckSummary } from "@/types/study-deck"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Eye,
  HelpCircle,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Star,
  Target,
  Trash2,
  X,
  XCircle,
} from "lucide-react"

export type ReviewDeckMode = "TODAY" | "DUE" | "MISTAKES" | "FAVORITES" | "NEW"
type ReviewCardState = "RELEARN" | "DUE" | "FAVORITE" | "NEW"

interface ReviewCounts {
  today: number
  due: number
  mistakes: number
  favorites: number
  new: number
}

interface ReviewCard {
  question: {
    id: string
    topicName?: string
    subjectName?: string
    statement: string
    explanation: string
    difficulty: number
    examSourceNames: string[]
    options: QuestionOption[]
  }
  progress?: Partial<UserQuestionProgress>
  cardState?: ReviewCardState
  intervalPreviews: Record<FsrsRating, string>
}

interface ReviewsPayload {
  dueCount?: number
  counts?: ReviewCounts
  mode?: ReviewDeckMode
  cards: ReviewCard[]
  _deckVersion?: number
}

interface SessionState {
  deckKey: string
  queue: ReviewCard[]
  completed: number
  revealed: boolean
  selectedKey: OptionKey | null
  reviewed: number
  remembered: number
  again: number
}

const EMPTY_CARDS: ReviewCard[] = []
const EMPTY_DECKS: StudyDeckSummary[] = []
const EMPTY_SUBJECTS: Subject[] = []

const STARTER_DECK_NAMES = [
  "Important Questions",
  "English Grammar",
  "Tricky Mistakes",
  "Quick Formulas",
] as const

const MODE_DESCRIPTIONS: Record<ReviewDeckMode, string> = {
  TODAY: "Overdue cards first, followed by a few fresh questions.",
  DUE: "Questions scheduled for today so they stay fresh in memory.",
  MISTAKES: "Questions you answered wrong in exams or practice.",
  FAVORITES: "Questions you starred to revise again.",
  NEW: "Brand-new questions you have not reviewed yet.",
}

const MODE_TABS: Array<{
  value: ReviewDeckMode
  label: string
  countKey: keyof ReviewCounts
  emptyTitle: string
  emptyHint: string
}> = [
  {
    value: "TODAY",
    label: "Today",
    countKey: "today",
    emptyTitle: "All Due Cards Reviewed!",
    emptyHint: "You have finished today's Anki review queue.",
  },
  {
    value: "DUE",
    label: "Due",
    countKey: "due",
    emptyTitle: "All Due Cards Reviewed!",
    emptyHint: "No cards are overdue right now. Try Favorites or New cards.",
  },
  {
    value: "MISTAKES",
    label: "Mistakes",
    countKey: "mistakes",
    emptyTitle: "No Mistakes to Fix",
    emptyHint: "Any question you miss in exams or practice lands here.",
  },
  {
    value: "FAVORITES",
    label: "Favorites",
    countKey: "favorites",
    emptyTitle: "No Favorite Questions Yet",
    emptyHint:
      "Tap the star icon on any question during an exam or practice to save it here.",
  },
  {
    value: "NEW",
    label: "New",
    countKey: "new",
    emptyTitle: "All Caught Up!",
    emptyHint: "You have already practiced all available questions here.",
  },
]

const CARD_STATE_META: Record<
  ReviewCardState,
  { label: string; className: string }
> = {
  RELEARN: {
    label: "Relearn",
    className:
      "border border-destructive/25 bg-destructive-subtle text-destructive-text",
  },
  DUE: {
    label: "Due",
    className: "border border-primary/25 bg-accent text-accent-text",
  },
  FAVORITE: {
    label: "Saved",
    className: "border border-warning/25 bg-warning-subtle text-warning",
  },
  NEW: {
    label: "New",
    className: "border border-success/25 bg-success-subtle text-success",
  },
}

const RATING_OPTIONS: Array<{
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

function getDifficultyMeta(difficulty: number) {
  if (difficulty <= 2) {
    return {
      label: "Easy",
      className: "border border-success/25 bg-success-subtle text-success",
    }
  }
  if (difficulty === 3) {
    return {
      label: "Medium",
      className: "border border-warning/25 bg-warning-subtle text-warning",
    }
  }
  return {
    label: "Hard",
    className:
      "border border-destructive/25 bg-destructive-subtle text-destructive-text",
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  )
}

function createFreshSession(
  deckKey: string,
  cards: ReviewCard[]
): SessionState {
  return {
    deckKey,
    queue: cards,
    completed: 0,
    revealed: false,
    selectedKey: null,
    reviewed: 0,
    remembered: 0,
    again: 0,
  }
}

export function FsrsDeckClient({
  initialDeckId,
  initialMode,
  initialView = "decks",
}: {
  initialDeckId?: string
  initialMode?: ReviewDeckMode
  initialView?: "decks" | "review"
} = {}) {
  const queryClient = useQueryClient()
  const { selectedCode, activeCategory, setSelectedCode } =
    useWorkspaceCategory()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })
  const hasHydrated = useWorkspaceStore((s) => s.hasHydrated)
  const hideReviewGuide = useWorkspaceStore((s) => s.hideReviewGuide)
  const dismissReviewGuide = useWorkspaceStore((s) => s.dismissReviewGuide)

  const [view, setView] = useState<"decks" | "review">(
    initialMode ? "review" : initialView
  )
  const [activeDeckId, setActiveDeckId] = useState<string | null>(
    initialDeckId ?? null
  )
  const [activeDeckStartStudy, setActiveDeckStartStudy] = useState(false)
  const [activeDeckStudyAll, setActiveDeckStudyAll] = useState(false)
  const [deckDialogOpen, setDeckDialogOpen] = useState(false)
  const [editingDeck, setEditingDeck] = useState<StudyDeckSummary | null>(null)
  const [starterDeckName, setStarterDeckName] = useState("")

  const [mode, setMode] = useState<ReviewDeckMode>(initialMode ?? "TODAY")
  const [subjectId, setSubjectId] = useState<string>("ALL")
  const fetchStampRef = useRef(0)
  const [sessionState, setSessionState] = useState<SessionState>(() =>
    createFreshSession("", EMPTY_CARDS)
  )
  const [bookmarkOverrides, setBookmarkOverrides] = useState<
    Record<string, boolean>
  >({})
  const [submitError, setSubmitError] = useState("")

  const categoryParam =
    selectedCode && selectedCode !== "ALL" ? selectedCode : ""
  const subjectParam = subjectId !== "ALL" ? subjectId : ""
  const isDefaultQuery = mode === "TODAY" && !categoryParam && !subjectParam

  const decksQuery = useQuery({
    queryKey: queryKeys.decks.list(categoryParam || "ALL"),
    queryFn: async ({ signal }) => {
      const qs = categoryParam
        ? `?category=${encodeURIComponent(categoryParam)}`
        : ""
      const res = await api.get<{ decks: StudyDeckSummary[] }>(`/decks${qs}`, {
        signal,
      })
      return res.data.decks ?? []
    },
    enabled: view === "decks" || Boolean(activeDeckId),
    staleTime: 60 * 1000,
  })

  const subjectsQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ subjects: Subject[] }>("/curriculum", {
        signal,
      })
      return res.data
    },
    enabled: view === "review",
    staleTime: 5 * 60 * 1000,
  })

  const reviewsQuery = useQuery({
    queryKey: isDefaultQuery
      ? queryKeys.reviews.all
      : queryKeys.reviews.deck({
          category: categoryParam || "ALL",
          mode,
          subjectId: subjectParam || "ALL",
        }),
    queryFn: async ({ signal }) => {
      const nextVersion = ++fetchStampRef.current
      if (isDefaultQuery) {
        const { data } = await api.get<ReviewsPayload>("/reviews", { signal })
        return { ...data, _deckVersion: nextVersion }
      }
      const params = new URLSearchParams({ mode })
      if (categoryParam) params.set("category", categoryParam)
      if (subjectParam) params.set("subjectId", subjectParam)
      const { data } = await api.get<ReviewsPayload>(
        `/reviews?${params.toString()}`,
        { signal }
      )
      return { ...data, _deckVersion: nextVersion }
    },
    enabled: !activeDeckId,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  })

  const deleteDeckMutation = useMutation({
    mutationFn: async (deckId: string) => {
      await api.delete(`/decks/${encodeURIComponent(deckId)}`)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success("Deck deleted")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not delete deck."
      )
    },
  })

  const decks = decksQuery.data ?? EMPTY_DECKS
  const subjects = subjectsQuery.data?.subjects ?? EMPTY_SUBJECTS
  const serverCards = reviewsQuery.data?.cards ?? EMPTY_CARDS
  const deckVersion = reviewsQuery.data?._deckVersion ?? 0
  const deckKey = `${categoryParam || "ALL"}::${subjectParam || "ALL"}::${mode}::${deckVersion}`
  const session =
    sessionState.deckKey === deckKey
      ? sessionState
      : createFreshSession(deckKey, serverCards)

  const current = session.queue[0]
  const loadingReviews = reviewsQuery.isPending && !reviewsQuery.data
  const switching = reviewsQuery.isFetching && reviewsQuery.isPlaceholderData

  const updateSession = useCallback(
    (updater: (prev: SessionState) => SessionState) => {
      setSessionState((prev) => {
        const base =
          prev.deckKey === deckKey
            ? prev
            : createFreshSession(deckKey, serverCards)
        return updater(base)
      })
    },
    [deckKey, serverCards]
  )

  const rateMutation = useMutation({
    mutationFn: async (payload: { questionId: string; rating: FsrsRating }) => {
      await api.post("/reviews", payload)
      return payload
    },
    onMutate: () => setSubmitError(""),
    onSuccess: ({ rating }) => {
      updateSession((prev) => {
        const [active, ...rest] = prev.queue
        if (!active) return prev

        let nextQueue = rest
        let nextCompleted = prev.completed
        if (rating === 1) {
          const requeuedCard: ReviewCard = {
            ...active,
            cardState: "RELEARN",
            progress: {
              ...active.progress,
              repetitions: 0,
              mistakeCount: (active.progress?.mistakeCount ?? 0) + 1,
            },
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
            requeuedCard,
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

      if (rating !== 1) {
        queryClient.setQueryData<ReviewsPayload>(
          queryKeys.reviews.all,
          (prev) =>
            prev
              ? {
                  ...prev,
                  dueCount: Math.max(
                    0,
                    (prev.dueCount ?? prev.cards.length) - 1
                  ),
                }
              : prev
        )
      }

      void queryClient.invalidateQueries({
        queryKey: ["reviews", "deck"],
        refetchType: "inactive",
      })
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

  const isCardSaved = useCallback(
    (card: ReviewCard) => {
      const override = bookmarkOverrides[card.question.id]
      if (typeof override === "boolean") return override
      return Boolean(card.progress?.isBookmarked)
    },
    [bookmarkOverrides]
  )

  const handleToggleFavorite = useCallback(
    (card: ReviewCard) => {
      const nextSaved = !isCardSaved(card)
      setBookmarkOverrides((prev) => ({
        ...prev,
        [card.question.id]: nextSaved,
      }))
      toggleBookmark(card.question.id, nextSaved)
    },
    [isCardSaved, toggleBookmark]
  )

  const handleSelectOption = useCallback(
    (optionKey: OptionKey) => {
      if (session.revealed || submitting) return
      updateSession((prev) => ({
        ...prev,
        selectedKey: optionKey,
        revealed: true,
      }))
    },
    [session.revealed, submitting, updateSession]
  )

  const handleReveal = useCallback(() => {
    if (session.revealed || submitting) return
    updateSession((prev) => ({ ...prev, revealed: true }))
  }, [session.revealed, submitting, updateSession])

  const rateCard = useCallback(
    (rating: FsrsRating) => {
      if (!current || submitting) return
      rateMutation.mutate({ questionId: current.question.id, rating })
    },
    [current, submitting, rateMutation]
  )

  useEffect(() => {
    if (view !== "review" || activeDeckId || !current || deckDialogOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) {
        return
      }
      if (e.code === "Space" && !session.revealed) {
        e.preventDefault()
        handleReveal()
      } else if (session.revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault()
        rateCard(Number(e.key) as FsrsRating)
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault()
        handleToggleFavorite(current)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    view,
    activeDeckId,
    current,
    deckDialogOpen,
    session.revealed,
    handleReveal,
    rateCard,
    handleToggleFavorite,
  ])

  const openDeck = (deckId: string, startStudy = false, studyAll = false) => {
    setActiveDeckStartStudy(startStudy)
    setActiveDeckStudyAll(studyAll)
    setActiveDeckId(deckId)
  }

  // Drill into a personal Anki Deck (browse cards / add / import / study)
  if (activeDeckId) {
    return (
      <AnkiDeckWorkspace
        deckId={activeDeckId}
        allDecks={decks}
        initialStudying={activeDeckStartStudy}
        initialStudyAll={activeDeckStudyAll}
        onBack={() => {
          setActiveDeckId(null)
          setActiveDeckStartStudy(false)
          setActiveDeckStudyAll(false)
        }}
        onDeleted={() => {
          setActiveDeckId(null)
          setActiveDeckStartStudy(false)
          setActiveDeckStudyAll(false)
        }}
      />
    )
  }

  const baseCounts: ReviewCounts = reviewsQuery.data?.counts ?? {
    today: serverCards.length,
    due: reviewsQuery.data?.dueCount ?? serverCards.length,
    mistakes: 0,
    favorites: 0,
    new: 0,
  }

  const favoriteDelta = Object.entries(bookmarkOverrides).reduce(
    (sum, [qId, saved]) => {
      const matched = serverCards.find((c) => c.question.id === qId)
      const original = Boolean(matched?.progress?.isBookmarked)
      if (saved === original) return sum
      return sum + (saved ? 1 : -1)
    },
    0
  )

  const counts: ReviewCounts = {
    ...baseCounts,
    favorites: Math.max(0, baseCounts.favorites + favoriteDelta),
  }

  const activeTabMeta = MODE_TABS.find((t) => t.value === mode) ?? MODE_TABS[0]!
  const totalInSession = session.completed + session.queue.length
  const remaining = session.queue.length
  const progressPercent =
    totalInSession > 0
      ? Math.min(100, Math.round((session.completed / totalInSession) * 100))
      : 0

  return (
    <div
      className={cn(
        " flex w-full min-w-0 flex-col gap-5",
        view === "review" && "mx-auto max-w-3xl"
      )}
    >
      {/* Unified Header */}
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
                Spaced Review
              </h1>

              {activeCategory && (
                <Badge className="border border-category-badge-bg/25 bg-category-badge-subtle text-category-badge-subtle-fg gap-1.5 text-xs font-extrabold">
                  <CategoryBrandIcon
                    iconKey={activeCategory.brandIcon}
                    className="size-3.5"
                  />
                  {activeCategory.name}
                </Badge>
              )}

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="How Spaced Review works"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <HelpCircle aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-80 border-border bg-popover p-4 shadow-md"
                >
                  <div className="flex flex-col gap-3 text-sm">
                    <p className="font-extrabold text-foreground">
                      Anki Memory System (FSRS)
                    </p>
                    <p className="leading-relaxed text-muted-foreground">
                      Create your own subject decks, write manual flashcards, or
                      import MCQs from any category, chapter, or Favorites.
                      Cards return right before you forget them.
                    </p>
                    <div className="rounded-md flex flex-col gap-1.5 border border-border bg-muted/40 p-3 text-xs">
                      <div className="flex justify-between">
                        <span className="font-bold text-accent-text">New</span>
                        <span className="text-muted-foreground">
                          Not studied yet
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold text-destructive-text">
                          Learn
                        </span>
                        <span className="text-muted-foreground">
                          Missed / repeats inside session
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-bold text-success">Due</span>
                        <span className="text-muted-foreground">
                          Ready for memory review today
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Shortcuts: <strong>Space</strong> reveal ·{" "}
                      <strong>1–4</strong> rate · <strong>F</strong> favorite
                    </p>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <p className="text-sm font-semibold text-muted-foreground sm:text-base">
              Revise questions right before you forget them.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="outline" size="sm" className="font-bold">
              <Link href="/favorites">
                <Star
                  data-icon="inline-start"
                  className="fill-current text-warning"
                  aria-hidden="true"
                />
                Favorites
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingDeck(null)
                setDeckDialogOpen(true)
              }}
              className="font-extrabold"
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              New Deck
            </Button>
          </div>
        </div>

        {/* View Switcher Tabs: My Decks vs Quick Review */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <Tabs
            value={view}
            onValueChange={(next) => setView(next as "decks" | "review")}
          >
            <TabsList className="rounded-md bg-muted/60 p-1">
              <TabsTrigger
                value="decks"
                className="rounded-sm gap-1.5 px-3.5 text-sm font-bold"
              >
                <Layers className="size-4" aria-hidden="true" />
                My Decks
                {decks.length > 0 && (
                  <Badge
                    variant="accent"
                    className="px-1.5 py-0 text-xs font-extrabold tabular-nums"
                  >
                    {decks.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="review"
                className="rounded-sm gap-1.5 px-3.5 text-sm font-bold"
              >
                <Play className="size-4" aria-hidden="true" />
                Quick Review
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {view === "review" && current && (
            <Badge
              variant="outline"
              className="gap-2 px-3 py-1 text-xs font-bold text-foreground tabular-nums"
            >
              <span>
                {session.completed + 1} / {totalInSession}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-muted-foreground">{remaining} left</span>
            </Badge>
          )}
        </div>
      </header>

      {/* VIEW 1: ANKI MY DECKS HOME */}
      {view === "decks" ? (
        <div className="flex flex-col gap-5">
          {/* Calm 3-Step Micro-Guide (dismissible) */}
          {hasHydrated && !hideReviewGuide && (
            <div className="rounded-lg bg-surface-elevated shadow-xs flex flex-col justify-between gap-3 border border-border bg-muted/35 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
              <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                {[
                  {
                    step: "1",
                    title: "Test your memory",
                    hint: "Try to recall the answer.",
                  },
                  {
                    step: "2",
                    title: "Rate how easy it felt",
                    hint: "Tell us how well you remembered.",
                  },
                  {
                    step: "3",
                    title: "Returns before you forget",
                    hint: "We'll show it again at the right time.",
                  },
                ].map((item) => (
                  <div key={item.step} className="flex items-start gap-2.5">
                    <span className="rounded-sm flex size-6 shrink-0 items-center justify-center bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-foreground">
                        {item.title}
                      </p>
                      <p className="text-xs font-medium text-muted-foreground">
                        {item.hint}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Dismiss guide"
                onClick={dismissReviewGuide}
                className="shrink-0 self-end text-muted-foreground hover:text-foreground sm:self-center"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          )}

          {/* Hero Daily Action Banner */}
          <section className="rounded-lg bg-surface-elevated shadow-xs flex flex-col justify-between gap-4 border border-border px-5 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
            <div className="flex min-w-0 items-center gap-4">
              <span className="rounded-md flex size-11 shrink-0 items-center justify-center bg-accent text-accent-text">
                <Layers className="size-5.5" strokeWidth={2} aria-hidden="true" />
              </span>
              <Separator
                orientation="vertical"
                className="hidden h-10 sm:block"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                  {counts.due > 0
                    ? `${counts.due} card${counts.due === 1 ? "" : "s"} waiting for review today`
                    : counts.mistakes > 0
                      ? `All caught up — ${counts.mistakes} mistake${counts.mistakes === 1 ? "" : "s"} to practice`
                      : "All caught up for today"}
                </h2>
                <p className="mt-0.5 text-sm font-semibold text-muted-foreground">
                  {counts.due > 0
                    ? "Start your daily queue — missed questions repeat until you remember them."
                    : "Review new questions or open one of your own Anki decks below."}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="default"
              onClick={() => {
                setMode(counts.due > 0 ? "DUE" : "TODAY")
                setView("review")
              }}
              className="w-full shrink-0 text-sm font-extrabold sm:w-auto sm:text-base"
            >
              {counts.due > 0 ? "Start Today's Review" : "Practice New Cards"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </section>

          {/* 4 Color-Coded Smart Review KPI Cards */}
          <section
            aria-label="Smart review sets"
            className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
          >
            {(
              [
                {
                  mode: "DUE" as const,
                  title: "Due Today",
                  hint: "Ready to revise now",
                  count: counts.due,
                  icon: CalendarCheck,
                  iconClass: "bg-success-subtle text-success",
                  countClass: "text-success",
                },
                {
                  mode: "MISTAKES" as const,
                  title: "Mistakes",
                  hint: "Questions you missed",
                  count: counts.mistakes,
                  icon: Target,
                  iconClass: "bg-destructive-subtle text-destructive-text",
                  countClass: "text-destructive-text",
                },
                {
                  mode: "FAVORITES" as const,
                  title: "Favorites",
                  hint: "Saved for later",
                  count: counts.favorites,
                  icon: Star,
                  iconClass: "bg-warning-subtle text-warning",
                  countClass: "text-warning",
                },
                {
                  mode: "NEW" as const,
                  title: "New Cards",
                  hint: "Not practiced yet",
                  count: counts.new,
                  icon: Layers,
                  iconClass: "bg-accent text-accent-text",
                  countClass: "text-accent-text",
                },
              ] as const
            ).map((tile) => {
              const Icon = tile.icon
              return (
                <button
                  key={tile.mode}
                  type="button"
                  onClick={() => {
                    setMode(tile.mode)
                    setView("review")
                  }}
                  className="rounded-lg bg-surface-elevated shadow-xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm flex min-w-0 items-center justify-between gap-3 border border-border px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 sm:py-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "rounded-md flex size-10 shrink-0 items-center justify-center",
                        tile.iconClass
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-5",
                          tile.mode === "FAVORITES" && "fill-current"
                        )}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {tile.title}
                      </p>
                      <p className="truncate text-xs font-semibold text-muted-foreground">
                        {tile.hint}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl",
                      tile.countClass
                    )}
                  >
                    {tile.count}
                  </span>
                </button>
              )
            })}
          </section>

          {/* Personal Anki Decks (Clean Full-Width Horizontal Rows) */}
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Layers
                  className="size-5 shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    Your Anki Decks
                  </h2>
                  <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                    Group your own flashcards and saved MCQs by subject or
                    chapter.
                  </p>
                </div>
              </div>
              {activeCategory && decks.length === 0 && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setSelectedCode("ALL")}
                  className="px-0 font-bold text-accent-text"
                >
                  Show all categories
                </Button>
              )}
            </div>

            {decksQuery.isPending && !decksQuery.data ? (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="rounded-lg bg-surface-elevated shadow-xs h-20 w-full" />
                ))}
              </div>
            ) : decks.length === 0 ? (
              <div className="rounded-lg bg-surface-elevated shadow-xs border border-dashed border-border py-10">
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Layers aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="font-extrabold">
                      Create Your First Deck
                    </EmptyTitle>
                    <EmptyDescription>
                      Make a folder for any topic you want to master — pick a
                      quick name below or create your own.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent className="flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {STARTER_DECK_NAMES.map((presetName) => (
                        <Button
                          key={presetName}
                          type="button"
                          variant="outline"
                          size="xs"
                          className="font-bold"
                          onClick={() => {
                            setEditingDeck(null)
                            setStarterDeckName(presetName)
                            setDeckDialogOpen(true)
                          }}
                        >
                          <Plus data-icon="inline-start" aria-hidden="true" />
                          {presetName}
                        </Button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="font-extrabold"
                      onClick={() => {
                        setEditingDeck(null)
                        setStarterDeckName("")
                        setDeckDialogOpen(true)
                      }}
                    >
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      Custom Deck
                    </Button>
                  </EmptyContent>
                </Empty>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {decks.map((deck) => {
                  const ready =
                    deck.newCount + deck.learningCount + deck.dueCount
                  const mastered = Math.max(0, deck.totalCards - ready)
                  const masteryPct =
                    deck.totalCards > 0
                      ? Math.round((mastered / deck.totalCards) * 100)
                      : 0

                  return (
                    <div
                      key={deck.id}
                      onClick={() => openDeck(deck.id, false, false)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          openDeck(deck.id, false, false)
                        }
                      }}
                      className="rounded-lg bg-surface-elevated shadow-xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm flex flex-col gap-4 border border-border px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 lg:flex-row lg:items-center lg:gap-6"
                    >
                      {/* Left: Icon + Name */}
                      <div className="flex min-w-0 items-center gap-3.5 lg:w-64 lg:shrink-0">
                        <span className="rounded-md flex size-11 shrink-0 items-center justify-center bg-accent text-accent-text">
                          <CategoryBrandIcon
                            iconKey={deck.iconKey}
                            className="size-5"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-base font-extrabold text-foreground">
                              {deck.name}
                            </h3>
                            {deck.categoryName && (
                              <Badge
                                variant="outline"
                                className="max-w-28 truncate text-xs font-bold"
                              >
                                {deck.categoryName}
                              </Badge>
                            )}
                          </div>
                          {deck.description && (
                            <p className="truncate text-xs font-medium text-muted-foreground">
                              {deck.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Middle-left: New / Learn / Due counts */}
                      <div className="grid grid-cols-3 gap-4 text-center tabular-nums lg:w-52 lg:shrink-0">
                        <div title="Cards you have not studied yet">
                          <span className="block text-base font-extrabold text-accent-text">
                            {deck.newCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            New
                          </span>
                        </div>
                        <div title="Cards you missed and need to retry">
                          <span className="block text-base font-extrabold text-destructive-text">
                            {deck.learningCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            Learn
                          </span>
                        </div>
                        <div title="Cards ready for review today">
                          <span className="block text-base font-extrabold text-success">
                            {deck.dueCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            Due
                          </span>
                        </div>
                      </div>

                      <Separator
                        orientation="vertical"
                        className="hidden h-9 lg:block"
                      />

                      {/* Middle-right: Progress bar */}
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-muted-foreground tabular-nums">
                          <span>
                            {mastered} of {deck.totalCards} learned
                          </span>
                          <span className="font-extrabold text-foreground">
                            {masteryPct}%
                          </span>
                        </div>
                        <Progress
                          value={masteryPct}
                          label={`${deck.name} progress`}
                          className="h-2"
                        />
                      </div>

                      {/* Right: Study CTA + Options Menu */}
                      <div
                        className="flex shrink-0 items-center justify-end gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {deck.totalCards > 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            onClick={() =>
                              openDeck(deck.id, true, ready === 0)
                            }
                            className="font-extrabold text-accent-text hover:text-accent-text"
                          >
                            <Play data-icon="inline-start" aria-hidden="true" />
                            {ready > 0 ? `Study (${ready})` : "Study"}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openDeck(deck.id, false, false)}
                            className="font-bold"
                          >
                            <Plus data-icon="inline-start" aria-hidden="true" />
                            Add Cards
                          </Button>
                        )}

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`${deck.name} options`}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => openDeck(deck.id, false, false)}
                              >
                                <Layers aria-hidden="true" />
                                Manage Cards
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingDeck(deck)
                                  setDeckDialogOpen(true)
                                }}
                              >
                                <Pencil aria-hidden="true" />
                                Edit Deck
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete "${deck.name}" and its cards?`
                                    )
                                  ) {
                                    deleteDeckMutation.mutate(deck.id)
                                  }
                                }}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 aria-hidden="true" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* VIEW 2: QUICK PLATFORM REVIEW (Anki Modes + Subject Filter) */
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              value={mode}
              onValueChange={(next) => {
                setSubmitError("")
                setMode(next as ReviewDeckMode)
              }}
            >
              <TabsList
                aria-label="Review deck mode"
                className="rounded-md flex h-auto flex-wrap bg-muted/60 p-1"
              >
                {MODE_TABS.map((tab) => {
                  const active = mode === tab.value
                  const count = counts[tab.countKey]
                  return (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="rounded-sm gap-1.5 px-3 py-1.5 text-xs font-bold sm:text-sm"
                    >
                      {tab.value === "FAVORITES" && (
                        <Star
                          className={cn("size-3.5", active && "fill-current")}
                          aria-hidden="true"
                        />
                      )}
                      <span>{tab.label}</span>
                      {reviewsQuery.data?.counts && (
                        <Badge
                          variant={active ? "accent" : "outline"}
                          className="px-1.5 py-0 text-xs font-extrabold tabular-nums"
                        >
                          {count}
                        </Badge>
                      )}
                    </TabsTrigger>
                  )
                })}
              </TabsList>
            </Tabs>

            {subjects.length > 0 && (
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger
                  aria-label="Filter by subject"
                  className="h-10 w-full border-border bg-surface-elevated px-3.5 text-sm font-semibold sm:w-52"
                >
                  <SelectValue placeholder="All Subjects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">All Subjects</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
            <span>{MODE_DESCRIPTIONS[mode]}</span>
            {mode === "FAVORITES" && (
              <Link
                href="/favorites"
                className="font-bold text-accent-text hover:underline"
              >
                Open full list →
              </Link>
            )}
          </div>

          {current && (
            <Progress
              value={progressPercent}
              label="Review progress"
              className="h-1.5"
            />
          )}

          {loadingReviews ? (
            <div
              className="rounded-lg bg-surface-elevated shadow-xs flex flex-col gap-4 border border-border p-6"
              aria-label="Loading review deck"
            >
              <Skeleton className="rounded-md h-8 w-11/12" />
              <div className="flex flex-col gap-2.5">
                <Skeleton className="rounded-md h-14 w-full" />
                <Skeleton className="rounded-md h-14 w-full" />
                <Skeleton className="rounded-md h-14 w-full" />
                <Skeleton className="rounded-md h-14 w-full" />
              </div>
              <Skeleton className="rounded-md h-11 w-full" />
            </div>
          ) : reviewsQuery.isError && !reviewsQuery.data ? (
            <section className="rounded-lg bg-surface-elevated shadow-xs flex flex-col items-center gap-4 border border-border p-10 text-center">
              <span className="rounded-md flex size-14 items-center justify-center bg-warning-subtle text-warning">
                <Lock className="size-6" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-extrabold">
                {reviewsQuery.error instanceof ApiError &&
                reviewsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                  ? "Review Paused During Exam"
                  : "Could Not Load Cards"}
              </h2>
              <p className="max-w-md text-sm font-medium text-muted-foreground">
                {reviewsQuery.error instanceof ApiError
                  ? reviewsQuery.error.message
                  : "Please try again."}
              </p>
              <Button asChild size="sm" className="font-bold">
                <Link href="/exams">Go to Live Exams</Link>
              </Button>
            </section>
          ) : !current ? (
            <section
              className={cn(
                "rounded-lg bg-surface-elevated shadow-xs flex flex-col items-center gap-5 border border-border p-8 text-center sm:p-10",
                switching && "opacity-60"
              )}
            >
              <span
                className={cn(
                  "rounded-lg flex size-14 items-center justify-center",
                  mode === "FAVORITES"
                    ? "bg-warning-subtle text-warning"
                    : "bg-success-subtle text-success"
                )}
              >
                {mode === "FAVORITES" ? (
                  <Star className="size-7" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-7" aria-hidden="true" />
                )}
              </span>
              <div className="flex max-w-md flex-col gap-1.5">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
                  {session.reviewed > 0
                    ? "All Due Cards Reviewed!"
                    : activeTabMeta.emptyTitle}
                </h2>
                <p className="text-sm font-medium text-muted-foreground sm:text-base">
                  {activeCategory && session.reviewed === 0
                    ? `No ${activeTabMeta.label.toLowerCase()} cards in ${activeCategory.name} right now.`
                    : activeTabMeta.emptyHint}
                </p>
              </div>

              {session.reviewed > 0 && (
                <div className="grid w-full max-w-md grid-cols-3 gap-3">
                  <div className="rounded-md border border-border bg-muted/40 p-3">
                    <p className="text-2xl font-extrabold tabular-nums">
                      {session.completed}
                    </p>
                    <p className="text-xs font-bold text-muted-foreground">
                      Mastered
                    </p>
                  </div>
                  <div className="rounded-md border border-success/25 bg-success-subtle p-3 text-success">
                    <p className="text-2xl font-extrabold tabular-nums">
                      {session.remembered}
                    </p>
                    <p className="text-xs font-bold">Recalled</p>
                  </div>
                  <div className="rounded-md border border-destructive/25 bg-destructive-subtle p-3 text-destructive-text">
                    <p className="text-2xl font-extrabold tabular-nums">
                      {session.again}
                    </p>
                    <p className="text-xs font-bold">Repeated</p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {activeCategory && session.reviewed === 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedCode("ALL")}
                    className="font-bold"
                  >
                    Show All Categories
                  </Button>
                )}
                {mode !== "NEW" && counts.new > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setMode("NEW")}
                    className="font-bold"
                  >
                    Study New Cards
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  variant={
                    mode !== "NEW" && counts.new > 0 ? "outline" : "default"
                  }
                  className="font-bold"
                >
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
                {session.reviewed > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void reviewsQuery.refetch()}
                    className="font-bold text-muted-foreground"
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    Load More
                  </Button>
                )}
              </div>
            </section>
          ) : (
            (() => {
              const correct = current.question.options.find((o) => o.isCorrect)
              const difficulty = getDifficultyMeta(current.question.difficulty)
              const cardStateKey: ReviewCardState = current.cardState ?? "DUE"
              const cardStateMeta = CARD_STATE_META[cardStateKey]
              const isPickedCorrect =
                session.selectedKey !== null &&
                correct?.optionKey === session.selectedKey
              const hasExplanation =
                current.question.explanation.trim().length > 0
              const saved = isCardSaved(current)
              const contextTag =
                current.question.subjectName ||
                current.question.examSourceNames[0]

              return (
                <article
                  key={`${current.question.id}-${session.reviewed}`}
                  className={cn(
                    "rounded-lg bg-surface-elevated shadow-xs flex flex-col gap-5 border border-border p-5 sm:p-7",
                    switching && "opacity-60"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="accent"
                        className="font-extrabold text-accent-text tabular-nums"
                      >
                        {String(session.completed + 1).padStart(2, "0")}
                      </Badge>
                      <Badge
                        className={cn("font-bold", cardStateMeta.className)}
                      >
                        {cardStateMeta.label}
                      </Badge>
                      {contextTag && (
                        <Badge
                          variant="outline"
                          className="max-w-52 truncate font-semibold"
                        >
                          {contextTag}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Badge className={cn("font-bold", difficulty.className)}>
                        {difficulty.label}
                      </Badge>
                      <AddToDeckButton questionId={current.question.id} />
                      <FavoriteQuestionButton
                        saved={saved}
                        onToggle={() => handleToggleFavorite(current)}
                      />
                    </div>
                  </div>

                  <h2 className="leading-relaxed wrap-anywhere text-pretty text-xl leading-relaxed font-extrabold tracking-tight text-foreground sm:text-2xl">
                    {current.question.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2.5">
                    {current.question.options.map((opt) => {
                      const isSelected = session.selectedKey === opt.optionKey
                      const isCorrectOption = opt.isCorrect
                      const showCorrect = session.revealed && isCorrectOption
                      const showWrong =
                        session.revealed && isSelected && !isCorrectOption
                      const showDimmed =
                        session.revealed && !isCorrectOption && !isSelected

                      return (
                        <button
                          key={opt.optionKey}
                          type="button"
                          disabled={session.revealed || submitting}
                          aria-pressed={isSelected}
                          onClick={() => handleSelectOption(opt.optionKey)}
                          className={cn(
                            "rounded-md group flex min-h-13 w-full items-center gap-3 border px-4 py-3 text-left text-sm transition-colors duration-150 ease-out sm:text-base",
                            !session.revealed &&
                              "cursor-pointer border-border bg-surface-elevated font-semibold text-foreground hover:border-primary/45 hover:bg-muted/50",
                            showCorrect &&
                              "border-success/50 bg-success-subtle font-bold text-success",
                            showWrong &&
                              "border-destructive/50 bg-destructive-subtle font-bold text-destructive-text",
                            showDimmed &&
                              "border-border/60 bg-muted/30 text-muted-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "rounded-sm flex size-8 shrink-0 items-center justify-center text-sm font-extrabold transition-colors",
                              !session.revealed &&
                                "bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground",
                              showCorrect && "bg-success text-success-subtle",
                              showWrong &&
                                "bg-destructive text-destructive-foreground",
                              showDimmed && "bg-muted text-muted-foreground"
                            )}
                          >
                            {opt.optionKey}
                          </span>
                          <span className="leading-relaxed wrap-anywhere text-pretty flex-1 leading-snug">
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

                  {!session.revealed ? (
                    <div className="flex flex-col gap-2 pt-1">
                      <p className="text-center text-xs font-medium text-muted-foreground">
                        Tap an option to test yourself, or reveal the answer
                        below.
                      </p>
                      <Button
                        type="button"
                        size="default"
                        onClick={handleReveal}
                        aria-label="Reveal Answer & Explanation"
                        className="w-full text-sm font-extrabold sm:text-base"
                      >
                        <Eye data-icon="inline-start" aria-hidden="true" />
                        <span>Reveal Answer</span>
                        <Badge className="hidden bg-primary-foreground/20 text-xs font-bold text-primary-foreground sm:inline-flex">
                          Space
                        </Badge>
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <div className="rounded-md flex flex-col gap-2 border border-border bg-muted/40 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-extrabold text-foreground sm:text-base">
                            <CheckCircle2
                              className="size-4.5 shrink-0 text-success"
                              aria-hidden="true"
                            />
                            <span className="leading-relaxed wrap-anywhere text-pretty">
                              {correct?.optionKey} — {correct?.label}
                            </span>
                          </div>
                          {session.selectedKey !== null && (
                            <Badge
                              className={cn(
                                "font-extrabold",
                                isPickedCorrect
                                  ? "border border-success/25 bg-success-subtle text-success"
                                  : "border border-destructive/25 bg-destructive-subtle text-destructive-text"
                              )}
                            >
                              {isPickedCorrect ? "Correct" : "Missed"}
                            </Badge>
                          )}
                        </div>
                        {hasExplanation && (
                          <SafeRichText
                            as="p"
                            className="leading-relaxed wrap-anywhere text-pretty text-sm font-medium text-muted-foreground sm:text-base"
                            content={current.question.explanation}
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

                      <div className="flex flex-col gap-2.5">
                        <p className="text-center text-xs font-semibold text-muted-foreground">
                          {session.selectedKey !== null && !isPickedCorrect
                            ? "Missed it — tap Again so it comes back soon in this session."
                            : isPickedCorrect
                              ? "Nice! Tap Good for normal review, or Easy if it felt effortless."
                              : "How easily did you remember this? We will schedule it accordingly."}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          {RATING_OPTIONS.map((btn) => {
                            const interval =
                              btn.rating === 1
                                ? "This session"
                                : current.intervalPreviews[btn.rating]
                            const isSuggested =
                              (session.selectedKey !== null &&
                                !isPickedCorrect &&
                                btn.rating === 1) ||
                              (isPickedCorrect && btn.rating === 3)
                            return (
                              <button
                                key={btn.rating}
                                type="button"
                                disabled={submitting}
                                aria-label={`[${btn.rating}] ${btn.label} (${interval})`}
                                onClick={() => rateCard(btn.rating)}
                                className={cn(
                                  "rounded-md flex cursor-pointer flex-col items-center justify-center gap-1 px-3 py-3 text-sm font-extrabold transition-colors duration-150 ease-out disabled:opacity-60",
                                  btn.className,
                                  isSuggested &&
                                    "ring-2 ring-ring ring-offset-2 ring-offset-background"
                                )}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <span>{btn.label}</span>
                                  <span className="rounded-sm hidden size-5 items-center justify-center bg-current/12 text-xs font-bold tabular-nums sm:inline-flex">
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
                  )}
                </article>
              )
            })()
          )}
        </div>
      )}

      <DeckFormDialog
        open={deckDialogOpen}
        onOpenChange={(open) => {
          setDeckDialogOpen(open)
          if (!open) {
            setEditingDeck(null)
            setStarterDeckName("")
          }
        }}
        editingDeck={editingDeck}
        initialName={starterDeckName}
        onSaved={(deck) => {
          if (!editingDeck) {
            openDeck(deck.id, false, false)
          }
        }}
      />
    </div>
  )
}
