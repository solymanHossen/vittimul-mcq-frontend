"use client"

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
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
import { buildDeckTree, flattenDeckTree } from "@/lib/anki-deck-tree"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { useAnkiSync } from "@/hooks/use-anki-sync"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { usePreparationSaved } from "@/components/platform/preparation-saved-context"
import {
  DeckFormDialog,
  ImportQuestionsDialog,
} from "@/components/platform/anki-deck-dialogs"
import { AnkiSettingsDialog } from "@/components/platform/anki-settings-dialog"
import { AnkiDeckWorkspace } from "@/components/platform/anki-deck-workspace"
import {
  ZenAddCardView,
  ZenBrowseCardsView,
  ZenStatsView,
  ZenTopNav,
  type ZenNavTab,
} from "@/components/platform/anki-zen-views"
import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { FavoritesClient } from "@/components/platform/favorites-client"
import { WrongUnansweredPanel } from "@/components/platform/wrong-unanswered-panel"
import {
  createInitialProgress,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import type {
  FsrsRating,
  OptionKey,
  QuestionOption,
  Subject,
  UserQuestionProgress,
} from "@/types/domain"
import type { DeckOverviewPayload, StudyDeckSummary } from "@/types/study-deck"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
  FilterSearchInput,
  UnifiedFilterBar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import {
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardPlus,
  FolderPlus,
  Globe,
  HelpCircle,
  Layers,
  Lock,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Star,
  Target,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react"

export type ReviewDeckMode = "TODAY" | "DUE" | "MISTAKES" | "FAVORITES" | "NEW"
type ReviewCardState = "RELEARN" | "DUE" | "FAVORITE" | "NEW"
type SpacedView =
  | "decks"
  | "add"
  | "browse"
  | "stats"
  | "saved"
  | "wrong"
  | "review"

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
const EMPTY_TEMPLATES: string[] = []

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
    emptyHint: "You have finished today's review queue.",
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

const RATING_OPTIONS: Array<{
  rating: FsrsRating
  label: string
}> = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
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
  const ankiSync = useAnkiSync()
  const preparationSaved = usePreparationSaved()

  const [view, setView] = useState<SpacedView>(
    initialMode ? "review" : initialDeckId ? "decks" : initialView
  )
  const [activeDeckId, setActiveDeckId] = useState<string | null>(
    initialDeckId ?? null
  )
  const [activeDeckStartStudy, setActiveDeckStartStudy] = useState(
    Boolean(initialDeckId && initialView === "review")
  )
  const [activeDeckStudyAll, setActiveDeckStudyAll] = useState(false)
  const [deckDialogOpen, setDeckDialogOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editingDeck, setEditingDeck] = useState<StudyDeckSummary | null>(null)
  const [starterDeckName, setStarterDeckName] = useState("")
  const [deckSearch, setDeckSearch] = useState("")
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(
    () => new Set()
  )
  const [sharedOpen, setSharedOpen] = useState(false)
  const [importTargetDeckId, setImportTargetDeckId] = useState<string | null>(
    null
  )
  const [syncing, setSyncing] = useState(false)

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
    enabled:
      view === "decks" ||
      view === "add" ||
      view === "browse" ||
      Boolean(activeDeckId),
    staleTime: 60 * 1000,
    refetchOnMount: "always",
  })

  const overviewQuery = useQuery({
    queryKey: queryKeys.decks.overview(false),
    queryFn: async ({ signal }) => {
      const res = await api.get<DeckOverviewPayload>("/decks/overview", {
        signal,
      })
      return res.data
    },
    enabled: view === "decks" || sharedOpen,
    staleTime: 30 * 1000,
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

  const deckTree = useMemo(
    () => buildDeckTree(filteredDecks),
    [filteredDecks]
  )

  const expandedPaths = useMemo(() => {
    const allParents = new Set<string>()
    const collect = (nodes: typeof deckTree) => {
      for (const n of nodes) {
        if (n.children.length > 0) {
          if (!collapsedPaths.has(n.path)) allParents.add(n.path)
          collect(n.children)
        }
      }
    }
    collect(deckTree)
    return allParents
  }, [deckTree, collapsedPaths])

  const visibleRows = useMemo(
    () => flattenDeckTree(deckTree, expandedPaths),
    [deckTree, expandedPaths]
  )

  const toggleTreePath = (path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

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
          const nowMs = Date.now()
          const nextProg = scheduleFsrsReview(
            {
              ...createInitialProgress(active.question.id, nowMs),
              ...active.progress,
            },
            1,
            nowMs
          )
          const requeuedCard: ReviewCard = {
            ...active,
            cardState: "RELEARN",
            progress: nextProg,
            intervalPreviews: previewFsrsIntervals(nextProg, nowMs),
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
      void queryClient.invalidateQueries({ queryKey: ["decks", "overview"] })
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

  const saveDeckToPreparation = useMutation({
    mutationFn: async (deck: StudyDeckSummary) => {
      const res = await api.post<{ item?: { id: string } }>("/preparation", {
        kind: "REVIEW",
        deckId: deck.id,
      })
      return { deck, id: res.data?.item?.id }
    },
    onSuccess: ({ deck, id }) => {
      if (preparationSaved && id) {
        preparationSaved.markSavedLocally({ kind: "REVIEW", deckId: deck.id }, id)
      }
      void queryClient.invalidateQueries({ queryKey: ["preparation"] })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      toast.success("আমার প্রস্তুতিতে যোগ করা হয়েছে")
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "যোগ করা যায়নি। আবার চেষ্টা করুন।"
      )
    },
  })

  const openDeck = (deckId: string, startStudy = false, studyAll = false) => {
    setActiveDeckStartStudy(startStudy)
    setActiveDeckStudyAll(studyAll)
    setActiveDeckId(deckId)
  }

  const handleSyncAll = async () => {
    setSyncing(true)
    try {
      await ankiSync.flushAndRefresh()
    } finally {
      setSyncing(false)
    }
  }

  if (activeDeckId) {
    return (
      <AnkiDeckWorkspace
        deckId={activeDeckId}
        allDecks={decks}
        initialStudying={activeDeckStartStudy}
        initialStudyAll={activeDeckStudyAll}
        onNavigateTab={(tab) => {
          setActiveDeckId(null)
          setActiveDeckStartStudy(false)
          setActiveDeckStudyAll(false)
          setView(tab)
        }}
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
  const reviewUnavailable = reviewsQuery.isError && !reviewsQuery.data
  const totalDeckCards = decks.reduce((sum, d) => sum + d.totalCards, 0)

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

  const selectView = (next: SpacedView) => {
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

  const openCreateDeck = (prefillName = "") => {
    setEditingDeck(null)
    setStarterDeckName(prefillName)
    setDeckDialogOpen(true)
  }

  const openImportMcqs = () => {
    if (decks.length === 0) {
      openCreateDeck()
      toast.info("Create a deck first, then import MCQs into it.")
      return
    }
    setImportTargetDeckId(decks[0]!.id)
  }

  const todayStats = overviewQuery.data?.today
  const suggestedDeckPaths =
    overviewQuery.data?.suggestedDeckPaths ?? EMPTY_TEMPLATES
  const activeNavValue: ZenNavTab =
    view === "review" || view === "wrong" ? "decks" : view

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] w-full min-w-0 flex-col justify-between gap-6">
      <div className="flex flex-1 flex-col gap-5">
        <h1 className="sr-only">Spaced Review</h1>

        <ZenTopNav
          activeTab={activeNavValue}
          savedCount={hasCounts ? counts.favorites : 0}
          pendingCount={ankiSync.pendingCount}
          syncing={syncing}
          onSelectTab={(tab) => selectView(tab)}
          onSync={() => void handleSyncAll()}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {((view === "decks" && decksQuery.isError) ||
          subjectsQuery.isError ||
          (reviewsQuery.isError && !reviewLocked)) && (
          <div className="mx-auto w-full max-w-3xl">
            <QueryErrorAlert
              title="Could not load practice data"
              description="Try refreshing your decks or review queue."
              onRetry={() => {
                if (decksQuery.isError) void decksQuery.refetch()
                if (reviewsQuery.isError) void reviewsQuery.refetch()
                if (subjectsQuery.isError) void subjectsQuery.refetch()
              }}
            />
          </div>
        )}

        {/* ── 07: DECKS (Simple Anki Nested Deck Tree) ───────────────────────── */}
        {view === "decks" ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {overviewQuery.data?.activeLiveExam && (
              <Alert className="rounded-2xl border-warning/35 bg-warning-subtle/70">
                <Lock className="text-warning" aria-hidden="true" />
                <AlertTitle className="text-sm font-bold text-foreground">
                  Live exam in progress — MCQ reviews are paused
                </AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Finish or submit{" "}
                    {overviewQuery.data.activeLiveExam.title} to unlock MCQ
                    decks, Review, and Saved answers. Custom flashcards still
                    work right now.
                  </span>
                  <Button
                    asChild
                    size="xs"
                    variant="outline"
                    className="rounded-full"
                  >
                    <Link
                      href={`/exams/${overviewQuery.data.activeLiveExam.examId}`}
                    >
                      Resume exam
                    </Link>
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {/* Compact quiet daily review + deck search bar */}
            <section
              aria-label="Daily review"
              className="flex flex-wrap items-center justify-between gap-3 px-1"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span>Ready today</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {loadingReviews || reviewUnavailable ? "—" : counts.today}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span>Cards</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {decksQuery.isPending ||
                    (decksQuery.isError && !decksQuery.data)
                      ? "—"
                      : totalDeckCards}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={loadingReviews || reviewUnavailable}
                  onClick={() => startReview("TODAY")}
                  className="rounded-full px-2.5 text-primary hover:text-primary"
                >
                  <Play data-icon="inline-start" aria-hidden="true" />
                  Study now
                </Button>
              </div>

              {decks.length > 0 && (
                <div className="w-full sm:w-56">
                  <FilterSearchInput
                    value={deckSearch}
                    onChange={setDeckSearch}
                    placeholder="Filter decks..."
                    ariaLabel="Search your Anki decks"
                    className="h-9 rounded-full text-xs"
                  />
                </div>
              )}
            </section>

            {/* Single Calm Elevated Deck Tree Card */}
            {decksQuery.isPending && !decksQuery.data ? (
              <div
                className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-2 p-5")}
                role="status"
                aria-label="Loading decks"
              >
                {[0, 1, 2, 3, 4].map((index) => (
                  <Skeleton key={index} className="h-9 w-full rounded-lg" />
                ))}
              </div>
            ) : decksQuery.isError && !decksQuery.data ? null : decks.length ===
              0 ? (
              <Empty
                className={cn(CARD_SURFACE_CLASS, "border-dashed p-8 sm:p-10")}
              >
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Create your first deck</EmptyTitle>
                  <EmptyDescription>
                    Use Parent::Child names (like Bangla::Grammar) to build
                    nested Anki folders.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  {suggestedDeckPaths.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2">
                      {suggestedDeckPaths.map((name) => (
                        <Button
                          key={name}
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          onClick={() => openCreateDeck(name)}
                        >
                          {name}
                        </Button>
                      ))}
                    </div>
                  )}
                  <Button
                    size="default"
                    className="rounded-full px-6"
                    onClick={() => openCreateDeck()}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Create Deck
                  </Button>
                </EmptyContent>
              </Empty>
            ) : filteredDecks.length === 0 ? (
              <Empty className={cn(CARD_SURFACE_CLASS, "border-dashed p-8")}>
                <EmptyHeader>
                  <EmptyTitle>No matching decks</EmptyTitle>
                  <EmptyDescription>Try another name.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setDeckSearch("")}
                  >
                    Clear search
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <section
                aria-label="Personal decks"
                className={cn(CARD_SURFACE_CLASS, "overflow-hidden")}
              >
                {/* Header Row — exact pixel-matched tracks & padding with every body row */}
                <div className="grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem_2.75rem_2.25rem] items-center gap-2 border-b border-border px-4 py-3 text-xs font-bold text-foreground sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_3.25rem_6.75rem] sm:px-6">
                  <span>Deck</span>
                  <span className="text-right">New</span>
                  <span className="text-right">Learn</span>
                  <span className="text-right">Due</span>
                  <span className="text-right">
                    <span className="sr-only">Actions</span>
                  </span>
                </div>

                {/* Hierarchical Rows */}
                <div className="flex flex-col py-1">
                  {visibleRows.map(({ node, hasChildren, isExpanded }, idx) => {
                    const isRoot = node.depth === 0
                    const deck = node.deck
                    const ready =
                      node.newCount + node.learningCount + node.dueCount
                    const studyLabel =
                      deck && deck.totalCards > 0
                        ? ready > 0
                          ? `Study (${ready})`
                          : "Study all"
                        : null

                    return (
                      <Fragment key={node.path}>
                        {idx > 0 && isRoot && (
                          <Separator className="my-1 opacity-65" />
                        )}
                        <div
                          className={cn(
                            "group grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem_2.75rem_2.25rem] items-center gap-2 px-4 transition-colors hover:bg-muted/55 sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_3.25rem_6.75rem] sm:px-6",
                            isRoot ? "py-2.5" : "py-1.5"
                          )}
                        >
                          {/* Expand toggle + Deck title (nested indent strictly inside col 1) */}
                          <div
                            className="flex min-w-0 items-center gap-1.5"
                            style={{
                              paddingLeft: `${Math.min(node.depth, 4) * 18}px`,
                            }}
                          >
                            {hasChildren ? (
                              <button
                                type="button"
                                aria-label={
                                  isExpanded
                                    ? `Collapse ${node.label}`
                                    : `Expand ${node.label}`
                                }
                                aria-expanded={isExpanded}
                                onClick={() => toggleTreePath(node.path)}
                                className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                {isExpanded ? (
                                  <Minus className="size-3" aria-hidden="true" />
                                ) : (
                                  <Plus className="size-3" aria-hidden="true" />
                                )}
                              </button>
                            ) : (
                              <span
                                className="size-5 shrink-0"
                                aria-hidden="true"
                              />
                            )}

                            <h3 className="min-w-0 truncate">
                              {deck ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openDeck(
                                      deck.id,
                                      deck.totalCards > 0,
                                      deck.totalCards > 0 && ready === 0
                                    )
                                  }
                                  className={cn(
                                    "cursor-pointer truncate rounded text-left text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring",
                                    isRoot
                                      ? "font-bold text-foreground"
                                      : "font-medium text-foreground/90"
                                  )}
                                >
                                  {node.label}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleTreePath(node.path)}
                                  className="cursor-pointer truncate text-left text-sm font-bold text-foreground hover:text-primary"
                                >
                                  {node.label}
                                </button>
                              )}
                            </h3>
                          </div>

                          {/* New / Learn / Due Counts */}
                          <span
                            className={cn(
                              "text-right text-xs font-semibold tabular-nums sm:text-[13px]",
                              node.newCount > 0
                                ? "text-primary"
                                : "text-muted-foreground/55"
                            )}
                          >
                            {node.newCount}
                          </span>
                          <span
                            className={cn(
                              "text-right text-xs font-semibold tabular-nums sm:text-[13px]",
                              node.learningCount > 0
                                ? "text-destructive-text"
                                : "text-muted-foreground/55"
                            )}
                          >
                            {node.learningCount}
                          </span>
                          <span
                            className={cn(
                              "text-right text-xs font-semibold tabular-nums sm:text-[13px]",
                              node.dueCount > 0
                                ? "text-success"
                                : "text-muted-foreground/55"
                            )}
                          >
                            {node.dueCount}
                          </span>

                          {/* Right Action Slot (aligned cleanly with column header) */}
                          <div className="flex items-center justify-end gap-1">
                            {deck && studyLabel && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() =>
                                  openDeck(deck.id, true, ready === 0)
                                }
                                className="hidden rounded-full px-2 text-xs font-semibold whitespace-nowrap text-primary opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 sm:inline-flex"
                              >
                                {studyLabel}
                              </Button>
                            )}
                            {deck ? (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={`${deck.name} options`}
                                    className="rounded-full text-muted-foreground transition-opacity hover:text-foreground sm:opacity-65 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                                  >
                                    <Settings aria-hidden="true" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                  align="end"
                                  className="w-48 rounded-xl p-1"
                                >
                                  <DropdownMenuGroup>
                                    {deck.totalCards > 0 && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          openDeck(deck.id, true, ready === 0)
                                        }
                                      >
                                        <Play aria-hidden="true" />
                                        Study now
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                      onClick={() => openDeck(deck.id)}
                                    >
                                      <Layers aria-hidden="true" />
                                      Manage cards
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      disabled={
                                        saveDeckToPreparation.isPending ||
                                        Boolean(
                                          preparationSaved?.isActiveSaved({
                                            kind: "REVIEW",
                                            deckId: deck.id,
                                          })
                                        )
                                      }
                                      onClick={() =>
                                        saveDeckToPreparation.mutate(deck)
                                      }
                                    >
                                      <ClipboardPlus aria-hidden="true" />
                                      {preparationSaved?.isActiveSaved({
                                        kind: "REVIEW",
                                        deckId: deck.id,
                                      })
                                        ? "প্রস্তুতিতে আছে"
                                        : "আমার প্রস্তুতিতে রাখুন"}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() =>
                                        openCreateDeck(`${deck.name}::`)
                                      }
                                    >
                                      <FolderPlus aria-hidden="true" />
                                      Add sub-deck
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
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Add sub-deck under ${node.label}`}
                                onClick={() => openCreateDeck(`${node.path}::`)}
                                className="rounded-full text-muted-foreground transition-opacity hover:text-foreground sm:opacity-65 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                              >
                                <Plus aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </Fragment>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Calm Daily Summary Line */}
            <p className="pt-1 text-center text-xs font-medium text-muted-foreground tabular-nums sm:text-[13px]">
              {todayStats && todayStats.reviewedCount > 0
                ? `Studied ${todayStats.reviewedCount} cards in ${(todayStats.studySec / 60).toFixed(2)} minutes today (${todayStats.avgSecPerCard}s/card)`
                : "No cards reviewed yet today — click any deck to begin"}
            </p>
          </div>
        ) : view === "add" ? (
          <ZenAddCardView
            decks={decks}
            onClose={() => selectView("decks")}
            onCreateDeck={() => openCreateDeck()}
          />
        ) : view === "browse" ? (
          <ZenBrowseCardsView
            decks={decks}
            onOpenDeckStudy={(id) => openDeck(id, true, false)}
          />
        ) : view === "stats" ? (
          <ZenStatsView />
        ) : view === "wrong" ? (
          <WrongUnansweredPanel />
        ) : view === "saved" ? (
          <FavoritesClient
            embedded
            onStartReview={() => startReview("FAVORITES")}
          />
        ) : (
          /* ── REVIEW QUEUE (Zen v4 Study Front/Back matching 07b & 07c) ─── */
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4">
            <UnifiedFilterBar
              aria-label="Filter spaced review queue"
              chips={reviewChips}
              onResetAll={resetReviewFilters}
              segments={{
                value: mode,
                onValueChange: (next) => {
                  setSubmitError("")
                  setMode(next as ReviewDeckMode)
                },
                options: reviewModeOptions,
                ariaLabel: "Review deck mode",
              }}
              filters={
                subjects.length > 0 || categories.length > 0
                  ? {
                      open: reviewFiltersOpen,
                      onOpenChange: setReviewFiltersOpen,
                      activeCount: activeReviewFacetCount,
                      title: "Review filters",
                      mobileDescription:
                        "Focus your review queue by subject or category.",
                      onClear: resetReviewFilters,
                      content: (
                        <>
                          {subjects.length > 0 && (
                            <FilterField label="Subject">
                              <Select
                                value={subjectId}
                                onValueChange={setSubjectId}
                              >
                                <SelectTrigger
                                  aria-label="Filter by subject"
                                  className="h-10 w-full rounded-xl"
                                >
                                  <SelectValue placeholder="All subjects" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectGroup>
                                    <SelectItem value="ALL">
                                      All subjects
                                    </SelectItem>
                                    {subjects.map((subject) => (
                                      <SelectItem
                                        key={subject.id}
                                        value={subject.id}
                                      >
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
                                    <SelectItem value="ALL">
                                      All categories
                                    </SelectItem>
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
                        </>
                      ),
                    }
                  : undefined
              }
              actions={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="How Spaced Review works"
                  className="size-10 rounded-full"
                  onClick={() => setSharedOpen(true)}
                >
                  <HelpCircle aria-hidden="true" />
                </Button>
              }
            />

            {loadingReviews || switching ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading review deck"
                className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 py-12"
              >
                <Skeleton className="h-10 w-3/4 rounded-xl" />
                <div className="grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((index) => (
                    <Skeleton key={index} className="h-12 rounded-xl" />
                  ))}
                </div>
                <Skeleton className="h-10 w-44 rounded-full" />
              </div>
            ) : reviewLocked || reviewUnavailable ? (
              <Empty className="mx-auto max-w-lg py-10">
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
                    <Button asChild size="lg" className="rounded-full px-6">
                      <Link href="/exams">Go to Live Exams</Link>
                    </Button>
                  ) : (
                    <Button
                      size="lg"
                      className="rounded-full px-6"
                      onClick={() => void reviewsQuery.refetch()}
                    >
                      Retry
                    </Button>
                  )}
                </EmptyContent>
              </Empty>
            ) : !current ? (
              <Empty className="mx-auto max-w-lg py-10">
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
                  <dl className="grid w-full max-w-sm grid-cols-3 gap-3 py-2 text-center">
                    <div className="rounded-xl border border-border bg-muted/40 px-3 py-2.5">
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Reviewed
                      </dt>
                      <dd className="mt-0.5 font-display text-xl font-extrabold tabular-nums">
                        {session.completed}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-success/25 bg-success-subtle px-3 py-2.5">
                      <dt className="text-xs font-semibold text-success">
                        Recalled
                      </dt>
                      <dd className="mt-0.5 font-display text-xl font-extrabold text-success tabular-nums">
                        {session.remembered}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-warning/25 bg-warning-subtle px-3 py-2.5">
                      <dt className="text-xs font-semibold text-warning">
                        Repeated
                      </dt>
                      <dd className="mt-0.5 font-display text-xl font-extrabold text-warning tabular-nums">
                        {session.again}
                      </dd>
                    </div>
                  </dl>
                )}
                <EmptyContent>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="outline"
                      className="rounded-full px-5"
                      onClick={() => selectView("decks")}
                    >
                      Decks
                    </Button>
                    {mode !== "NEW" && counts.new > 0 && (
                      <Button
                        variant="outline"
                        className="rounded-full px-5"
                        onClick={() => startReview("NEW")}
                      >
                        Study new
                      </Button>
                    )}
                    {session.reviewed > 0 && (
                      <Button
                        variant="ghost"
                        className="rounded-full px-5"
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
                const isPickedCorrect =
                  session.selectedKey !== null &&
                  correct?.optionKey === session.selectedKey
                const hasExplanation =
                  current.question.explanation.trim().length > 0
                const saved = isCardSaved(current)
                const remainingNew = session.queue.filter(
                  (c) => c.cardState === "NEW"
                ).length
                const remainingLearn = session.queue.filter(
                  (c) => c.cardState === "RELEARN"
                ).length
                const remainingDue =
                  session.queue.length - remainingNew - remainingLearn

                return (
                  <div
                    className={cn(
                      CARD_SURFACE_CLASS,
                      "flex flex-1 flex-col justify-between gap-10 px-5 py-7 sm:px-10 sm:py-9"
                    )}
                  >
                    <article
                      aria-busy={submitting}
                      key={`${current.question.id}-${session.reviewed}`}
                      className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-6 pt-3 pb-4 text-center"
                    >
                      <h2
                        className={cn(
                          "max-w-3xl font-display leading-snug tracking-tight text-pretty wrap-anywhere text-foreground",
                          session.revealed
                            ? "text-lg font-medium sm:text-xl"
                            : "text-xl font-semibold sm:text-2xl"
                        )}
                      >
                        {current.question.statement}
                      </h2>

                      <div className="grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                                "group flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                !session.revealed &&
                                  "cursor-pointer border-border bg-surface-elevated font-medium text-foreground hover:border-primary/45 hover:bg-muted/40",
                                showCorrect &&
                                  "border-success/45 bg-success-subtle font-bold text-success",
                                showWrong &&
                                  "border-destructive/45 bg-destructive-subtle font-bold text-destructive-text",
                                showDimmed &&
                                  "border-border/60 text-muted-foreground"
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
                                  showCorrect
                                    ? "bg-success text-success-subtle"
                                    : showWrong
                                      ? "bg-destructive text-destructive-foreground"
                                      : "bg-muted text-muted-foreground"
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

                      {session.revealed && (
                        <section
                          aria-label="Answer"
                          aria-live="polite"
                          className="flex w-full max-w-3xl flex-col items-center gap-4"
                        >
                          <Separator className="my-1" />
                          <p className="font-display text-2xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-[26px]">
                            {correct?.optionKey}: {correct?.label}
                          </p>
                          {hasExplanation && (
                            <SafeRichText
                              as="p"
                              className="max-w-2xl text-sm leading-relaxed font-medium text-pretty wrap-anywhere text-foreground/85 sm:text-base"
                              content={current.question.explanation}
                            />
                          )}
                          {submitError && (
                            <Alert
                              variant="destructive"
                              role="alert"
                              className="max-w-xl"
                            >
                              <AlertDescription className="text-sm font-bold">
                                {submitError}
                              </AlertDescription>
                            </Alert>
                          )}
                        </section>
                      )}
                    </article>

                    {/* Bottom 3-Zone Anki Dock — mathematically dead-center middle column */}
                    <footer className="grid grid-cols-1 items-end gap-4 pt-2 sm:grid-cols-[1fr_auto_1fr]">
                      <div className="flex items-center justify-center gap-2 sm:justify-self-start">
                        <AddToDeckButton
                          questionId={current.question.id}
                          className="size-9 rounded-full"
                        />
                        <FavoriteQuestionButton
                          saved={saved}
                          disabled={submitting}
                          className="size-9 rounded-full"
                          onToggle={() => handleToggleFavorite(current)}
                        />
                      </div>

                      <div className="flex flex-col items-center gap-2 sm:justify-self-center">
                        {!session.revealed ? (
                          <>
                            <div className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                              <span className="text-primary">
                                {remainingNew}
                              </span>
                              <span className="text-muted-foreground/60">+</span>
                              <span className="text-destructive-text">
                                {remainingLearn}
                              </span>
                              <span className="text-muted-foreground/60">+</span>
                              <span className="text-success">
                                {remainingDue}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={handleReveal}
                              aria-label="Reveal Answer & Explanation"
                              className="rounded-full border-border bg-surface-elevated px-8 font-bold shadow-xs"
                            >
                              Show Answer
                            </Button>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-end justify-center gap-2">
                            {RATING_OPTIONS.map((btn) => {
                              const interval =
                                current.intervalPreviews[btn.rating]
                              const isSuggested =
                                (session.selectedKey !== null &&
                                  !isPickedCorrect &&
                                  btn.rating === 1) ||
                                (isPickedCorrect && btn.rating === 3) ||
                                (session.selectedKey === null &&
                                  btn.rating === 3)
                              return (
                                <div
                                  key={btn.rating}
                                  className="flex flex-col items-center gap-1"
                                >
                                  <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                                    {interval}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={submitting}
                                    aria-label={`[${btn.rating}] ${btn.label} (${interval})`}
                                    onClick={() => rateCard(btn.rating)}
                                    className={cn(
                                      "min-w-21 rounded-full px-5 font-semibold shadow-xs",
                                      isSuggested &&
                                        "border-primary bg-accent font-bold text-accent-text hover:bg-accent/90"
                                    )}
                                  >
                                    {btn.label}
                                  </Button>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-center sm:justify-self-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="rounded-full px-4 font-semibold"
                            >
                              More
                              <ChevronDown
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-52 rounded-xl p-1"
                          >
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => selectView("decks")}
                              >
                                <Layers aria-hidden="true" />
                                Back to decks
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => selectView("wrong")}
                              >
                                <Target aria-hidden="true" />
                                Wrong bank
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openCreateDeck()}
                              >
                                <Plus aria-hidden="true" />
                                Create deck
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <div className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
                              Space reveal, 1–4 rate, F save
                            </div>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </footer>
                  </div>
                )
              })()
            )}
          </div>
        )}
      </div>

      {/* Bottom Centered Pill Action Bar on Decks Home (exact Figma v4 match) */}
      {view === "decks" && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pb-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full bg-surface-elevated px-5 font-semibold shadow-xs"
            onClick={() => setSharedOpen(true)}
          >
            <Globe data-icon="inline-start" aria-hidden="true" />
            Get Shared
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full bg-surface-elevated px-5 font-semibold shadow-xs"
            onClick={() => openCreateDeck()}
          >
            <FolderPlus data-icon="inline-start" aria-hidden="true" />
            Create Deck
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full bg-surface-elevated px-5 font-semibold shadow-xs"
            onClick={openImportMcqs}
          >
            <Upload data-icon="inline-start" aria-hidden="true" />
            Import File
          </Button>
        </div>
      )}

      {/* Smart Queues / Shared Dialog */}
      <Dialog open={sharedOpen} onOpenChange={setSharedOpen}>
        <DialogContent className="rounded-2xl p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              Smart Queues &amp; Shared Sets
            </DialogTitle>
            <DialogDescription className="text-sm">
              Jump directly into auto-built memory queues or starter nested
              decks.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  mode: "DUE" as const,
                  label: "Due today",
                  count: counts.due,
                  icon: CalendarCheck,
                },
                {
                  mode: "MISTAKES" as const,
                  label: "Mistakes",
                  count: counts.mistakes,
                  icon: Target,
                },
                {
                  mode: "FAVORITES" as const,
                  label: "Saved",
                  count: counts.favorites,
                  icon: Star,
                },
                {
                  mode: "NEW" as const,
                  label: "New cards",
                  count: counts.new,
                  icon: Layers,
                },
              ]
            ).map(({ mode: m, label, count, icon: Icon }) => (
              <Button
                key={m}
                type="button"
                variant="outline"
                className="h-auto justify-between rounded-xl px-4 py-3"
                onClick={() => {
                  setSharedOpen(false)
                  startReview(m)
                }}
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </span>
                <Badge variant="outline" className="tabular-nums">
                  {count}
                </Badge>
              </Button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full rounded-xl"
            onClick={() => {
              setSharedOpen(false)
              selectView("wrong")
            }}
          >
            Open full Wrong Bank
          </Button>
          {suggestedDeckPaths.length > 0 && (
            <>
              <Separator />
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-muted-foreground">
                  From Curriculum Topics
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedDeckPaths.map((tpl) => (
                    <Button
                      key={tpl}
                      type="button"
                      variant="outline"
                      size="xs"
                      className="rounded-full"
                      onClick={() => {
                        setSharedOpen(false)
                        openCreateDeck(tpl)
                      }}
                    >
                      {tpl}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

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

      {importTargetDeckId && (
        <ImportQuestionsDialog
          open={Boolean(importTargetDeckId)}
          onOpenChange={(open) => {
            if (!open) setImportTargetDeckId(null)
          }}
          deckId={importTargetDeckId}
          allDecks={decks}
        />
      )}

      <AnkiSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        prefs={ankiSync.prefs}
        pendingCount={ankiSync.pendingCount}
        lastSyncedAtMs={ankiSync.lastSyncedAtMs}
        isSaving={ankiSync.isSavingPrefs}
        isSyncing={syncing}
        onSave={ankiSync.savePrefsAsync}
        onSyncNow={handleSyncAll}
      />
    </div>
  )
}
