"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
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
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { DeckFormDialog } from "@/components/platform/anki-deck-dialogs"
import { AnkiDeckWorkspace } from "@/components/platform/anki-deck-workspace"
import { FavoritesClient } from "@/components/platform/favorites-client"
import { WrongUnansweredPanel } from "@/components/platform/wrong-unanswered-panel"
import type {
  FsrsRating,
  OptionKey,
  QuestionOption,
  Subject,
  UserQuestionProgress,
} from "@/types/domain"
import type { StudyDeckSummary } from "@/types/study-deck"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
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
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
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
  CalendarCheck,
  CheckCircle2,
  Eye,
  HelpCircle,
  Keyboard,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Target,
  Trash2,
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
  "Vocabulary Booster Pro (BCS & Bank)",
  "English Idioms & Prepositions",
  "বাংলা বাগধারা ও সমার্থক শব্দ",
  "Tricky Mistakes & Formulas",
] as const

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
      "border border-primary/25 bg-accent text-accent-text hover:border-primary/50",
  },
  {
    rating: 4,
    label: "Easy",
    className:
      "border border-success/25 bg-success-subtle text-success hover:border-success/50",
  },
]

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable ||
    Boolean(
      target.closest(
        "[role=dialog], [role=menu], [role=listbox], [role=combobox]"
      )
    )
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
  initialView?: "decks" | "review" | "saved" | "wrong"
} = {}) {
  const queryClient = useQueryClient()
  const { categories, selectedCode, activeCategory, setSelectedCode } =
    useWorkspaceCategory()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })

  const [view, setView] = useState<"decks" | "review" | "saved" | "wrong">(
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
  const [deckSearch, setDeckSearch] = useState("")

  const [mode, setMode] = useState<ReviewDeckMode>(initialMode ?? "TODAY")
  const [subjectId, setSubjectId] = useState<string>("ALL")
  const [reviewFiltersOpen, setReviewFiltersOpen] = useState(false)
  const fetchStampRef = useRef(0)
  const ratingLock = useRef(false)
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
    refetchOnMount: "always",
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
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: view === "decks" ? 60_000 : false,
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
  const filteredDecks = useMemo(() => {
    const q = deckSearch.trim().toLowerCase()
    if (!q) return decks
    return decks.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q) ||
        (d.categoryName ?? "").toLowerCase().includes(q)
    )
  }, [decks, deckSearch])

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

  const reviewLocked =
    reviewsQuery.error instanceof ApiError &&
    reviewsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"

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
    onSettled: () => {
      ratingLock.current = false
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
      if (session.revealed || submitting || switching || reviewLocked) return
      updateSession((prev) => ({
        ...prev,
        selectedKey: optionKey,
        revealed: true,
      }))
    },
    [session.revealed, submitting, switching, reviewLocked, updateSession]
  )

  const handleReveal = useCallback(() => {
    if (session.revealed || submitting || switching || reviewLocked) return
    updateSession((prev) => ({ ...prev, revealed: true }))
  }, [session.revealed, submitting, switching, reviewLocked, updateSession])

  const rateCard = useCallback(
    (rating: FsrsRating) => {
      if (
        !current ||
        submitting ||
        switching ||
        reviewLocked ||
        !session.revealed ||
        ratingLock.current
      )
        return
      ratingLock.current = true
      rateMutation.mutate({ questionId: current.question.id, rating })
    },
    [
      current,
      submitting,
      switching,
      reviewLocked,
      session.revealed,
      rateMutation,
    ]
  )

  useEffect(() => {
    if (
      view !== "review" ||
      activeDeckId ||
      !current ||
      deckDialogOpen ||
      reviewLocked ||
      switching
    )
      return
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isEditableTarget(e.target)
      ) {
        return
      }
      if (e.code === "Space" && !session.revealed) {
        if (
          e.target instanceof HTMLElement &&
          e.target.closest("button, a, [role='button']")
        )
          return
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
    reviewLocked,
    switching,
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

  const hasCounts = Boolean(reviewsQuery.data?.counts)
  const activeTabMeta = MODE_TABS.find((t) => t.value === mode) ?? MODE_TABS[0]!
  const totalInSession = session.completed + session.queue.length
  const progressPercent =
    totalInSession > 0
      ? Math.min(100, Math.round((session.completed / totalInSession) * 100))
      : 0

  const reviewModeOptions: FilterSegmentOption[] = MODE_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
    count: hasCounts ? counts[tab.countKey] : undefined,
    icon:
      tab.value === "FAVORITES" ? (
        <Star
          className={cn("size-3.5", mode === "FAVORITES" && "fill-current")}
          aria-hidden="true"
        />
      ) : undefined,
  }))

  const activeReviewFacetCount =
    (subjectId !== "ALL" ? 1 : 0) + (activeCategory ? 1 : 0)

  const reviewChips: ActiveFilterChip[] = []
  if (subjectId !== "ALL") {
    const subjName = subjects.find((s) => s.id === subjectId)?.name ?? "Subject"
    reviewChips.push({
      key: "subject",
      label: `Subject: ${subjName}`,
      onClear: () => setSubjectId("ALL"),
    })
  }
  if (activeCategory) {
    reviewChips.push({
      key: "category",
      label: `Category: ${activeCategory.name}`,
      onClear: () => setSelectedCode("ALL"),
    })
  }

  const resetReviewFilters = () => {
    setSubjectId("ALL")
    setSelectedCode("ALL")
  }

  const deckChips: ActiveFilterChip[] = []
  if (activeCategory) {
    deckChips.push({
      key: "category",
      label: `Category: ${activeCategory.name}`,
      onClear: () => setSelectedCode("ALL"),
    })
  }
  if (deckSearch.trim()) {
    deckChips.push({
      key: "deckSearch",
      label: `Search: "${deckSearch.trim()}"`,
      onClear: () => setDeckSearch(""),
    })
  }

  const selectView = (next: "decks" | "review" | "saved" | "wrong") => {
    if (next === "decks" && view !== "decks") {
      setMode("TODAY")
      setSubjectId("ALL")
      void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all })
    }
    setView(next)
  }
  const startReview = (nextMode: ReviewDeckMode) => {
    setSubmitError("")
    if (mode === nextMode) void reviewsQuery.refetch()
    setMode(nextMode)
    setView("review")
  }
  const reviewUnavailable = reviewsQuery.isError && !reviewsQuery.data
  const refreshing = decksQuery.isFetching || reviewsQuery.isFetching
  const totalDeckCards = decks.reduce(
    (total, deck) => total + deck.totalCards,
    0
  )

  const openCreateDeck = (prefillName = "") => {
    setEditingDeck(null)
    setStarterDeckName(prefillName)
    setDeckDialogOpen(true)
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Spaced Review"
        subtitle="Smart FSRS memory queue tailored to your forgetting curve."
        actions={
          <Tabs
            value={view}
            onValueChange={(next) => selectView(next as typeof view)}
            aria-label="Practice views"
          >
            <TabsList>
              <TabsTrigger value="review">
                {hasCounts ? `Review (${counts.today})` : "Review"}
              </TabsTrigger>
              <TabsTrigger value="decks">My Decks</TabsTrigger>
              <TabsTrigger value="wrong">
                {hasCounts && counts.mistakes > 0
                  ? `Wrong Bank (${counts.mistakes})`
                  : "Wrong Bank"}
              </TabsTrigger>
              <TabsTrigger value="saved">
                {hasCounts && counts.favorites > 0
                  ? `Saved (${counts.favorites})`
                  : "Saved"}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {((view === "decks" && decksQuery.isError) ||
        subjectsQuery.isError ||
        (reviewsQuery.isError && !reviewLocked)) && (
        <QueryErrorAlert
          title="Could not load practice data"
          description="Try refreshing your decks or review queue."
          onRetry={() => {
            if (decksQuery.isError) void decksQuery.refetch()
            if (reviewsQuery.isError) void reviewsQuery.refetch()
            if (subjectsQuery.isError) void subjectsQuery.refetch()
          }}
        />
      )}

      {view === "decks" ? (
        <div className="flex flex-col gap-5">
          {/* Daily Review Hero Strip */}
          <section
            aria-label="Daily review"
            className={cn(
              CARD_SURFACE_CLASS,
              "grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                  Ready today
                </h2>
                <div className="font-display text-4xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-5xl">
                  {loadingReviews ? (
                    <Skeleton className="h-12 w-20 rounded-xl" />
                  ) : reviewUnavailable ? (
                    "—"
                  ) : (
                    counts.today
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="lg"
                  disabled={loadingReviews || reviewUnavailable}
                  onClick={() => startReview("TODAY")}
                >
                  <Play data-icon="inline-start" aria-hidden="true" />
                  Start review
                </Button>
                <Button
                  variant="outline"
                  size="icon-lg"
                  aria-label="Refresh practice"
                  disabled={refreshing}
                  onClick={() => {
                    void decksQuery.refetch()
                    void reviewsQuery.refetch()
                  }}
                >
                  {refreshing ? <Spinner /> : <RefreshCw aria-hidden="true" />}
                </Button>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-accent/60 px-4 py-3">
                <dt className="text-xs font-bold text-accent-text">My decks</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-foreground tabular-nums">
                  {decksQuery.isPending ||
                  (decksQuery.isError && !decksQuery.data)
                    ? "—"
                    : decks.length}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/65 px-4 py-3">
                <dt className="text-xs font-bold text-muted-foreground">
                  Cards
                </dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-foreground tabular-nums">
                  {decksQuery.isPending ||
                  (decksQuery.isError && !decksQuery.data)
                    ? "—"
                    : totalDeckCards}
                </dd>
              </div>
            </dl>
          </section>

          {/* Smart Review Set Cards */}
          <section
            aria-label="Smart review sets"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {[
              {
                mode: "DUE" as const,
                label: "Due today",
                count: counts.due,
                icon: CalendarCheck,
                tone: "bg-warning-subtle text-warning",
              },
              {
                mode: "MISTAKES" as const,
                label: "Mistakes",
                count: counts.mistakes,
                icon: Target,
                tone: "bg-destructive-subtle text-destructive-text",
              },
              {
                mode: "FAVORITES" as const,
                label: "Saved",
                count: counts.favorites,
                icon: Star,
                tone: "bg-accent text-accent-text",
              },
              {
                mode: "NEW" as const,
                label: "New cards",
                count: counts.new,
                icon: Layers,
                tone: "bg-success-subtle text-success",
              },
            ].map(({ mode: targetMode, label, count, icon: Icon, tone }) => (
              <button
                key={targetMode}
                type="button"
                disabled={loadingReviews || reviewUnavailable}
                onClick={() => startReview(targetMode)}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "flex min-w-0 cursor-pointer items-center justify-between gap-3 p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-muted-foreground">
                    {label}
                  </p>
                  <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {loadingReviews || reviewUnavailable ? "—" : count}
                  </p>
                </div>
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    tone
                  )}
                >
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
              </button>
            ))}
          </section>

          {/* Personal Decks */}
          <section className="flex flex-col gap-4" aria-label="Personal decks">
            <FilterToolbar
              aria-label="Filter personal decks"
              chips={deckChips}
              onResetAll={() => {
                setDeckSearch("")
                setSelectedCode("ALL")
              }}
            >
              <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
                My decks
              </h2>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {decks.length > 0 && (
                  <div className="w-full sm:w-64">
                    <FilterSearchInput
                      value={deckSearch}
                      onChange={setDeckSearch}
                      placeholder="Search decks"
                      ariaLabel="Search your Anki decks"
                      className="rounded-xl"
                    />
                  </div>
                )}
                {categories.length > 0 && (
                  <Select
                    value={selectedCode || "ALL"}
                    onValueChange={setSelectedCode}
                  >
                    <SelectTrigger
                      aria-label="Deck category"
                      className="h-10 w-full rounded-xl sm:w-44"
                    >
                      <SelectValue placeholder="All categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">All categories</SelectItem>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.code}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                )}
                <Button size="sm" onClick={() => openCreateDeck()}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  New Deck
                </Button>
              </div>
            </FilterToolbar>

            {decksQuery.isPending && !decksQuery.data ? (
              <div
                className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
                role="status"
                aria-label="Loading decks"
              >
                {[0, 1, 2].map((index) => (
                  <Skeleton key={index} className="h-64 rounded-[20px]" />
                ))}
              </div>
            ) : decksQuery.isError && !decksQuery.data ? null : decks.length ===
              0 ? (
              <Empty className="rounded-[20px] border border-dashed border-border bg-surface-elevated p-6 sm:p-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Create your first deck</EmptyTitle>
                  <EmptyDescription>
                    Group cards by subject or topic.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <div className="flex flex-wrap justify-center gap-2">
                    {STARTER_DECK_NAMES.map((name) => (
                      <Button
                        key={name}
                        variant="outline"
                        size="sm"
                        onClick={() => openCreateDeck(name)}
                      >
                        {name}
                      </Button>
                    ))}
                  </div>
                  <Button size="lg" onClick={() => openCreateDeck()}>
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Create deck
                  </Button>
                </EmptyContent>
              </Empty>
            ) : filteredDecks.length === 0 ? (
              <Empty className="rounded-[20px] border border-dashed border-border bg-surface-elevated p-8">
                <EmptyHeader>
                  <EmptyTitle>No matching decks</EmptyTitle>
                  <EmptyDescription>Try another name.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDeckSearch("")}
                  >
                    Clear search
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredDecks.map((deck) => {
                  const ready =
                    deck.newCount + deck.learningCount + deck.dueCount
                  return (
                    <article
                      key={deck.id}
                      className={cn(
                        CARD_SURFACE_CLASS,
                        CARD_INTERACTIVE_CLASS,
                        "flex min-w-0 flex-col gap-4 p-5"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                          <CategoryBrandIcon
                            iconKey={deck.iconKey}
                            className="size-5"
                          />
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`${deck.name} options`}
                            >
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-48 rounded-xl"
                          >
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => openDeck(deck.id)}
                              >
                                <Layers aria-hidden="true" />
                                Manage cards
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingDeck(deck)
                                  setDeckDialogOpen(true)
                                }}
                              >
                                <Pencil aria-hidden="true" />
                                Edit deck
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={deleteDeckMutation.isPending}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete "${deck.name}" and its cards?`
                                    )
                                  )
                                    deleteDeckMutation.mutate(deck.id)
                                }}
                              >
                                <Trash2 aria-hidden="true" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="flex flex-col gap-1">
                        <h3 className="font-display text-lg font-extrabold tracking-tight text-foreground">
                          <button
                            type="button"
                            className="cursor-pointer rounded-lg text-left wrap-anywhere hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                            onClick={() => openDeck(deck.id)}
                          >
                            {deck.name}
                          </button>
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                          <span>{deck.totalCards} cards</span>
                          {deck.categoryName && (
                            <Badge variant="outline">{deck.categoryName}</Badge>
                          )}
                        </div>
                      </div>

                      <dl className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl bg-accent/55 px-3 py-2">
                          <dt className="text-[11px] font-bold text-accent-text">
                            New
                          </dt>
                          <dd className="mt-0.5 font-display text-lg font-extrabold text-accent-text tabular-nums">
                            {deck.newCount}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-warning-subtle px-3 py-2">
                          <dt className="text-[11px] font-bold text-warning">
                            Learning
                          </dt>
                          <dd className="mt-0.5 font-display text-lg font-extrabold text-warning tabular-nums">
                            {deck.learningCount}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-success-subtle px-3 py-2">
                          <dt className="text-[11px] font-bold text-success">
                            Due
                          </dt>
                          <dd className="mt-0.5 font-display text-lg font-extrabold text-success tabular-nums">
                            {deck.dueCount}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-auto flex gap-2">
                        <Button
                          size="default"
                          variant={deck.totalCards > 0 ? "default" : "outline"}
                          className="flex-1"
                          onClick={() =>
                            openDeck(
                              deck.id,
                              deck.totalCards > 0,
                              deck.totalCards > 0 && ready === 0
                            )
                          }
                        >
                          {deck.totalCards > 0 ? (
                            <Play data-icon="inline-start" aria-hidden="true" />
                          ) : (
                            <Plus data-icon="inline-start" aria-hidden="true" />
                          )}
                          {deck.totalCards > 0
                            ? ready > 0
                              ? `Study (${ready})`
                              : "Study all"
                            : "Add cards"}
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Manage ${deck.name}`}
                          onClick={() => openDeck(deck.id)}
                        >
                          <Layers aria-hidden="true" />
                        </Button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      ) : view === "wrong" ? (
        <WrongUnansweredPanel />
      ) : view === "saved" ? (
        <FavoritesClient
          embedded
          onStartReview={() => startReview("FAVORITES")}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <FilterToolbar
            aria-label="Filter spaced review queue"
            chips={reviewChips}
            onResetAll={resetReviewFilters}
          >
            <FilterSegmentGroup
              value={mode}
              onValueChange={(next) => {
                setSubmitError("")
                setMode(next as ReviewDeckMode)
              }}
              options={reviewModeOptions}
              ariaLabel="Review deck mode"
            />
            <div className="flex items-center gap-2">
              {(subjects.length > 0 || categories.length > 0) && (
                <FilterPopover
                  open={reviewFiltersOpen}
                  onOpenChange={setReviewFiltersOpen}
                  activeCount={activeReviewFacetCount}
                  title="Review filters"
                  onClear={resetReviewFilters}
                  className="rounded-xl"
                >
                  {subjects.length > 0 && (
                    <FilterField label="Subject">
                      <Select value={subjectId} onValueChange={setSubjectId}>
                        <SelectTrigger
                          aria-label="Filter by subject"
                          className="h-10 w-full rounded-xl"
                        >
                          <SelectValue placeholder="All subjects" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All subjects</SelectItem>
                            {subjects.map((subject) => (
                              <SelectItem key={subject.id} value={subject.id}>
                                {subject.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  )}
                  {categories.length > 0 && (
                    <FilterField label="Category">
                      <Select
                        value={selectedCode || "ALL"}
                        onValueChange={setSelectedCode}
                      >
                        <SelectTrigger
                          aria-label="Filter by category"
                          className="h-10 w-full rounded-xl"
                        >
                          <SelectValue placeholder="All categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All categories</SelectItem>
                            {categories.map((category) => (
                              <SelectItem
                                key={category.id}
                                value={category.code}
                              >
                                {category.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  )}
                </FilterPopover>
              )}
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="How Spaced Review works"
                  >
                    <HelpCircle aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-[min(22rem,calc(100vw-2rem))] rounded-[20px] p-5"
                >
                  <div className="flex flex-col gap-3">
                    <p className="font-display text-base font-extrabold text-foreground">
                      Choose, Reveal, Rate
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Again repeats a card during this session. Good and Easy
                      schedule it further out.
                    </p>
                    <Separator />
                    <div className="flex flex-wrap gap-2 text-xs font-bold text-muted-foreground">
                      <Badge variant="outline">Space: Reveal</Badge>
                      <Badge variant="outline">1-4: Rate</Badge>
                      <Badge variant="outline">F: Save</Badge>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </FilterToolbar>

          {/* 2-column Dashboard v3 Spaced Review Layout: Flashcard + Queue Summary */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-stretch">
            <div className="flex min-w-0 flex-col gap-4">
              {loadingReviews || switching ? (
                <div
                  role="status"
                  aria-busy="true"
                  aria-label="Loading review deck"
                  className={cn(
                    CARD_SURFACE_CLASS,
                    "flex flex-col gap-5 p-6 sm:p-8"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-6 w-40 rounded-full" />
                    <Skeleton className="size-9 rounded-xl" />
                  </div>
                  <Skeleton className="mx-auto h-10 w-3/4 rounded-xl" />
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {[0, 1, 2, 3].map((index) => (
                      <Skeleton key={index} className="h-14 rounded-xl" />
                    ))}
                  </div>
                  <Skeleton className="h-12 rounded-xl" />
                </div>
              ) : reviewLocked || reviewUnavailable ? (
                <Empty
                  className={cn(CARD_SURFACE_CLASS, "p-6 sm:p-10")}
                >
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Lock aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                      {reviewLocked
                        ? "Review Paused During Exam"
                        : "Could not load cards"}
                    </EmptyTitle>
                    <EmptyDescription>
                      {reviewsQuery.error instanceof ApiError
                        ? reviewsQuery.error.message
                        : "Try again."}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    {reviewLocked ? (
                      <Button asChild size="lg">
                        <Link href="/exams">Go to Live Exams</Link>
                      </Button>
                    ) : (
                      <Button
                        size="lg"
                        onClick={() => void reviewsQuery.refetch()}
                      >
                        Retry
                      </Button>
                    )}
                  </EmptyContent>
                </Empty>
              ) : !current ? (
                <Empty
                  className={cn(CARD_SURFACE_CLASS, "p-6 sm:p-10")}
                >
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CheckCircle2 aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                      {session.reviewed > 0
                        ? "All Due Cards Reviewed!"
                        : activeTabMeta.emptyTitle}
                    </EmptyTitle>
                    <EmptyDescription>
                      {session.reviewed > 0
                        ? "Your progress is saved."
                        : activeTabMeta.emptyHint}
                    </EmptyDescription>
                  </EmptyHeader>
                  {session.reviewed > 0 && (
                    <dl className="grid w-full max-w-lg grid-cols-3 gap-3 py-2 text-center">
                      <div className="rounded-xl bg-muted/65 px-3 py-3">
                        <dt className="text-xs font-bold text-muted-foreground">
                          Reviewed
                        </dt>
                        <dd className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                          {session.completed}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-success-subtle px-3 py-3">
                        <dt className="text-xs font-bold text-success">
                          Recalled
                        </dt>
                        <dd className="mt-1 font-display text-2xl font-extrabold text-success tabular-nums">
                          {session.remembered}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-warning-subtle px-3 py-3">
                        <dt className="text-xs font-bold text-warning">
                          Repeated
                        </dt>
                        <dd className="mt-1 font-display text-2xl font-extrabold text-warning tabular-nums">
                          {session.again}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <EmptyContent>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button size="default" onClick={() => selectView("decks")}>
                        My decks
                      </Button>
                      {mode !== "NEW" && counts.new > 0 && (
                        <Button
                          size="default"
                          variant="outline"
                          onClick={() => startReview("NEW")}
                        >
                          Study new cards
                        </Button>
                      )}
                      {activeCategory && session.reviewed === 0 && (
                        <Button
                          variant="outline"
                          size="default"
                          onClick={() => setSelectedCode("ALL")}
                        >
                          All categories
                        </Button>
                      )}
                      <Button asChild variant="outline" size="default">
                        <Link href="/dashboard">Dashboard</Link>
                      </Button>
                      {session.reviewed > 0 && (
                        <Button
                          variant="ghost"
                          size="default"
                          onClick={() => void reviewsQuery.refetch()}
                        >
                          <RotateCcw
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Load more
                        </Button>
                      )}
                    </div>
                  </EmptyContent>
                </Empty>
              ) : (
                (() => {
                  const correct = current.question.options.find(
                    (o) => o.isCorrect
                  )
                  const cardStateKey: ReviewCardState =
                    current.cardState ?? "DUE"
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
                      aria-busy={submitting}
                      key={`${current.question.id}-${session.reviewed}`}
                      className={cn(
                        CARD_SURFACE_CLASS,
                        "flex flex-col gap-6 p-6 sm:p-8"
                      )}
                    >
                      {/* Flashcard Top Row: Counter + Topic Pills | Add + Bookmark + Session Progress */}
                      <div className="flex w-full flex-col gap-3">
                        <div className="flex w-full flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="accent" className="tabular-nums">
                              {`Card ${session.completed + 1} of ${totalInSession}`}
                            </Badge>
                            {contextTag && (
                              <Badge variant="outline" className="max-w-56">
                                <span className="truncate">{contextTag}</span>
                              </Badge>
                            )}
                            <Badge className={cardStateMeta.className}>
                              {cardStateMeta.label}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-2">
                            <AddToDeckButton
                              questionId={current.question.id}
                              className="size-9 rounded-xl"
                            />
                            <FavoriteQuestionButton
                              saved={saved}
                              disabled={submitting}
                              className="size-9 rounded-xl"
                              onToggle={() => handleToggleFavorite(current)}
                            />
                          </div>
                        </div>

                        <Progress
                          value={progressPercent}
                          label="Session progress"
                          className="h-1.5"
                        />
                      </div>

                      {/* Centered Bold Prompt */}
                      <div className="flex flex-col items-center gap-2 pt-2 text-center">
                        {current.question.topicName && (
                          <p className="text-xs font-semibold text-muted-foreground">
                            {current.question.topicName}
                          </p>
                        )}
                        <h2 className="max-w-2xl font-display text-2xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-[28px]">
                          {current.question.statement}
                        </h2>
                      </div>

                      {/* Options Grid */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {current.question.options.map((opt) => {
                          const isSelected =
                            session.selectedKey === opt.optionKey
                          const isCorrectOption = opt.isCorrect
                          const showCorrect =
                            session.revealed && isCorrectOption
                          const showWrong =
                            session.revealed && isSelected && !isCorrectOption
                          const showDimmed =
                            session.revealed && !isCorrectOption && !isSelected

                          return (
                            <button
                              key={opt.optionKey}
                              type="button"
                              disabled={
                                session.revealed || submitting || switching
                              }
                              aria-pressed={isSelected}
                              onClick={() => handleSelectOption(opt.optionKey)}
                              className={cn(
                                "group flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-[15px]",
                                !session.revealed &&
                                  "cursor-pointer border-border bg-surface-elevated font-semibold text-foreground hover:border-primary/45 hover:bg-muted/45",
                                showCorrect &&
                                  "border-success/45 bg-success-subtle font-bold text-success",
                                showWrong &&
                                  "border-destructive/45 bg-destructive-subtle font-bold text-destructive-text",
                                showDimmed &&
                                  "border-border/60 bg-muted/30 text-muted-foreground"
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition-colors",
                                  !session.revealed &&
                                    "bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground",
                                  showCorrect &&
                                    "bg-success text-success-subtle",
                                  showWrong &&
                                    "bg-destructive text-destructive-foreground",
                                  showDimmed &&
                                    "bg-muted text-muted-foreground"
                                )}
                              >
                                {opt.optionKey}
                              </span>
                              <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                              {showCorrect && (
                                <CheckCircle2
                                  className="size-4 shrink-0 text-success"
                                  aria-hidden="true"
                                />
                              )}
                              {showWrong && (
                                <XCircle
                                  className="size-4 shrink-0 text-destructive-text"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          )
                        })}
                      </div>

                      {!session.revealed ? (
                        <Button
                          type="button"
                          size="lg"
                          onClick={handleReveal}
                          aria-label="Reveal Answer & Explanation"
                          className="h-12 w-full rounded-xl font-extrabold"
                        >
                          <Eye data-icon="inline-start" aria-hidden="true" />
                          <span>Reveal Answer</span>
                          <Badge className="hidden bg-primary-foreground/20 text-[11px] font-bold text-primary-foreground sm:inline-flex">
                            Space
                          </Badge>
                        </Button>
                      ) : (
                        <div className="flex flex-col gap-5">
                          {/* Soft Accent Answer Reveal Panel */}
                          <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-2 rounded-2xl border border-primary/20 bg-accent/55 px-5 py-4 text-center">
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <span className="font-display text-base font-extrabold text-accent-text sm:text-lg">
                                {correct?.optionKey}: {correct?.label}
                              </span>
                              {session.selectedKey !== null && (
                                <Badge
                                  variant={
                                    isPickedCorrect ? "success" : "destructive"
                                  }
                                >
                                  {isPickedCorrect ? "Correct" : "Missed"}
                                </Badge>
                              )}
                            </div>
                            {hasExplanation && (
                              <SafeRichText
                                as="p"
                                className="text-xs leading-relaxed font-semibold text-pretty wrap-anywhere text-foreground/85 sm:text-sm"
                                content={current.question.explanation}
                              />
                            )}
                            {current.question.examSourceNames.length > 0 && (
                              <p className="text-[11px] font-semibold text-muted-foreground">
                                Asked in{" "}
                                {current.question.examSourceNames.join(", ")}
                              </p>
                            )}
                          </div>

                          {submitError && (
                            <Alert variant="destructive" role="alert">
                              <AlertDescription className="text-sm font-bold">
                                {submitError}
                              </AlertDescription>
                            </Alert>
                          )}

                          {/* 4 Soft Color-Coded FSRS Rating Buttons */}
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                                    "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-3 text-sm font-extrabold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                                    btn.className,
                                    isSuggested &&
                                      "ring-2 ring-ring ring-offset-2 ring-offset-background"
                                  )}
                                >
                                  <span>{btn.label}</span>
                                  <span className="text-[11px] font-bold tabular-nums opacity-85">
                                    {interval}
                                  </span>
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
                            <span>F bookmark</span>
                          </div>
                        </div>
                      )}
                    </article>
                  )
                })()
              )}
            </div>

            {/* Right Queue Summary Card */}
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
                  <span className="text-sm font-bold">Due Today</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {counts.due}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-accent px-4 py-3 text-accent-text">
                  <span className="text-sm font-bold">Mistakes</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {counts.mistakes}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-success-subtle px-4 py-3 text-success">
                  <span className="text-sm font-bold">
                    {session.completed > 0 ? "Completed" : "New Cards"}
                  </span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {session.completed > 0 ? session.completed : counts.new}
                  </span>
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-3 pt-2">
                {!reviewLocked && totalInSession > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground tabular-nums">
                      <span>Today&apos;s progress</span>
                      <span className="font-bold text-foreground">
                        {session.completed} / {totalInSession}
                      </span>
                    </div>
                    <Progress
                      value={progressPercent}
                      label="Review progress"
                      className="h-1.5"
                    />
                  </div>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  className="w-full border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                  onClick={() => openCreateDeck()}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Create New Deck
                </Button>
              </div>
            </aside>
          </div>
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
          if (!editingDeck) openDeck(deck.id)
        }}
      />
    </div>
  )
}
