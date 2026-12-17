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
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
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
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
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
    className: "bg-destructive-subtle/85 text-destructive",
  },
  DUE: {
    label: "Due",
    className: "bg-primary/12 text-primary",
  },
  FAVORITE: {
    label: "Saved",
    className: "bg-warning-subtle/85 text-warning",
  },
  NEW: {
    label: "New",
    className: "bg-success-subtle/85 text-success",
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

function getDifficultyMeta(difficulty: number) {
  if (difficulty <= 2) {
    return { label: "Easy", className: "bg-success-subtle/75 text-success" }
  }
  if (difficulty === 3) {
    return { label: "Medium", className: "bg-warning-subtle/80 text-warning" }
  }
  return {
    label: "Hard",
    className: "bg-destructive-subtle/75 text-destructive",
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
        "mx-auto flex w-full min-w-0 flex-col gap-6",
        view === "decks" ? "max-w-5xl" : "max-w-3xl"
      )}
    >
      {/* Unified Header */}
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Spaced Review
              </h1>

            {activeCategory && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-2xs"
                style={{
                  backgroundColor: `${normalizeHexColor(activeCategory.brandColor, DEFAULT_BRAND_COLOR)}18`,
                  color: normalizeHexColor(
                    activeCategory.brandColor,
                    DEFAULT_BRAND_COLOR
                  ),
                }}
              >
                <CategoryBrandIcon
                  iconKey={activeCategory.brandIcon}
                  className="size-3.5"
                />
                {activeCategory.name}
              </span>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="How Spaced Review works"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-card text-muted-foreground shadow-2xs transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <HelpCircle className="size-4" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-80 rounded-2xl border-0 bg-card p-5 shadow-xl"
              >
                <div className="flex flex-col gap-3 text-sm">
                  <p className="font-semibold text-foreground">
                    Anki Memory System (FSRS)
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    Create your own subject decks, write manual flashcards, or
                    import MCQs from any category, chapter, or Favorites. Cards
                    return right before you forget them.
                  </p>
                  <div className="flex flex-col gap-1.5 rounded-xl bg-secondary/55 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-primary">New</span>
                      <span className="text-muted-foreground">
                        Not studied yet
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold text-destructive">
                        Learn
                      </span>
                      <span className="text-muted-foreground">
                        Missed / repeats inside session
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold text-success">Due</span>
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
            <p className="text-sm text-muted-foreground">
              Revise questions right before you forget them.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="secondary"
              className="h-10 rounded-full px-4 text-sm font-medium"
            >
              <Link href="/favorites">
                <Star className="size-3.5 fill-current text-warning" />
                Favorites
              </Link>
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingDeck(null)
                setDeckDialogOpen(true)
              }}
              className="h-10 rounded-full px-4.5 text-sm font-medium shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md"
            >
              <Plus className="size-4" />
              New Deck
            </Button>
          </div>
        </div>

        {/* Top Switcher: My Decks vs Quick Review */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-full bg-card p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => setView("decks")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-all",
                view === "decks"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
              )}
            >
              <Layers className="size-3.5" />
              My Decks
              {decks.length > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    view === "decks"
                      ? "bg-primary-foreground/20"
                      : "bg-secondary"
                  )}
                >
                  {decks.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setView("review")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-all",
                view === "review"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
              )}
            >
              <Play className="size-3.5" />
              Quick Review
            </button>
          </div>

          {view === "review" && current && (
            <div className="inline-flex items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-sm font-medium text-foreground shadow-sm tabular-nums">
              <span>
                {session.completed + 1} / {totalInSession}
              </span>
              <span className="size-1 rounded-full bg-muted-foreground/40" />
              <span className="text-muted-foreground">{remaining} left</span>
            </div>
          )}
        </div>
      </header>

      {/* VIEW 1: ANKI MY DECKS HOME */}
      {view === "decks" ? (
        <div className="flex flex-col gap-6">
          {/* Calm 3-Step First-Time Micro-Guide (dismissible) */}
          {hasHydrated && !hideReviewGuide && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card/85 px-4 py-3 text-xs text-muted-foreground shadow-2xs sm:px-5">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
                    1
                  </span>
                  <span className="font-medium text-foreground">
                    Test your memory
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
                    2
                  </span>
                  <span className="font-medium text-foreground">
                    Rate how easy it felt
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
                    3
                  </span>
                  <span className="font-medium text-foreground">
                    Returns before you forget
                  </span>
                </span>
              </div>
              <button
                type="button"
                aria-label="Dismiss guide"
                onClick={dismissReviewGuide}
                className="flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {/* Hero Daily Action Banner */}
          <section className="flex flex-col justify-between gap-5 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.065] p-6 shadow-sm sm:flex-row sm:items-center sm:p-7">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {counts.due > 0
                  ? `${counts.due} card${counts.due === 1 ? "" : "s"} waiting for review today`
                  : counts.mistakes > 0
                    ? `All caught up — ${counts.mistakes} mistake${counts.mistakes === 1 ? "" : "s"} to practice`
                    : "All caught up for today"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {counts.due > 0
                  ? "Start your daily queue — missed questions repeat until you remember them."
                  : "Review new questions or open one of your own Anki decks below."}
              </p>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={() => {
                setMode(counts.due > 0 ? "DUE" : "TODAY")
                setView("review")
              }}
              className="h-12 shrink-0 rounded-full px-6 text-[15px] shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            >
              {counts.due > 0 ? "Start Today's Review" : "Practice New Cards"}
              <ArrowRight className="size-4" />
            </Button>
          </section>

          {/* 4 Crystal-Clear Smart Study Tiles */}
          <section
            aria-label="Smart review sets"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            {(
              [
                {
                  mode: "DUE" as const,
                  title: "Due Today",
                  hint: "Ready to revise now",
                  count: counts.due,
                  icon: Clock,
                  iconClass: "bg-success-subtle text-success",
                  countClass: "text-success",
                },
                {
                  mode: "MISTAKES" as const,
                  title: "Mistakes",
                  hint: "Questions you missed",
                  count: counts.mistakes,
                  icon: RotateCcw,
                  iconClass: "bg-destructive-subtle text-destructive",
                  countClass: "text-destructive",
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
                  icon: BookOpen,
                  iconClass: "bg-primary/12 text-primary",
                  countClass: "text-primary",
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
                  className="group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.03] p-4 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-lg active:scale-[0.98] sm:p-5"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={cn(
                        "flex size-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105",
                        tile.iconClass
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-4.5",
                          tile.mode === "FAVORITES" && "fill-current"
                        )}
                      />
                    </span>
                    <span
                      className={cn(
                        "text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl",
                        tile.countClass
                      )}
                    >
                      {tile.count}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-semibold tracking-tight text-foreground">
                      {tile.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {tile.hint}
                    </span>
                  </div>
                </button>
              )
            })}
          </section>

          {/* Personal Decks Grid */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  Your Anki Decks
                </h2>
                <p className="text-xs text-muted-foreground">
                  Group your own flashcards and saved MCQs by subject or chapter.
                </p>
              </div>
              {activeCategory && decks.length === 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCode("ALL")}
                  className="cursor-pointer text-xs font-medium text-primary hover:underline"
                >
                  Show all categories
                </button>
              )}
            </div>

            {decksQuery.isPending && !decksQuery.data ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-56 w-full rounded-3xl" />
                ))}
              </div>
            ) : decks.length === 0 ? (
              <div className="flex flex-col items-center gap-5 rounded-3xl bg-card p-8 text-center shadow-sm sm:p-11">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                  <Layers className="size-7" />
                </span>
                <div className="flex max-w-md flex-col gap-1.5">
                  <h3 className="text-xl font-semibold tracking-tight text-foreground">
                    Create Your First Deck
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Make a folder for any topic you want to master — pick a
                    quick name below or create your own.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {STARTER_DECK_NAMES.map((presetName) => (
                    <button
                      key={presetName}
                      type="button"
                      onClick={() => {
                        setEditingDeck(null)
                        setStarterDeckName(presetName)
                        setDeckDialogOpen(true)
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-secondary/75 px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-primary/12 hover:text-primary"
                    >
                      <Plus className="size-3.5" />
                      {presetName}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => {
                    setEditingDeck(null)
                    setStarterDeckName("")
                    setDeckDialogOpen(true)
                  }}
                  className="h-11 rounded-full px-6"
                >
                  <Plus className="size-4" />
                  Custom Deck
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {decks.map((deck) => {
                  const color = normalizeHexColor(
                    deck.accentColor,
                    DEFAULT_BRAND_COLOR
                  )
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
                      className="group flex cursor-pointer flex-col justify-between gap-5 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.04] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-lg"
                    >
                      <div className="flex flex-col gap-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className="flex size-11 items-center justify-center rounded-2xl text-white shadow-xs transition-transform duration-300 group-hover:scale-105"
                            style={{ backgroundColor: color }}
                          >
                            <CategoryBrandIcon
                              iconKey={deck.iconKey}
                              className="size-5"
                            />
                          </span>

                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {deck.categoryName && (
                              <span className="max-w-[110px] truncate rounded-full bg-secondary/75 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                                {deck.categoryName}
                              </span>
                            )}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={`${deck.name} options`}
                                  className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                                >
                                  <MoreHorizontal className="size-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="w-40 rounded-2xl border-0 p-1.5 shadow-xl"
                              >
                                <DropdownMenuItem
                                  onClick={() => {
                                    setEditingDeck(deck)
                                    setDeckDialogOpen(true)
                                  }}
                                  className="rounded-xl"
                                >
                                  <Pencil className="size-3.5" />
                                  Edit Deck
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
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
                                  className="rounded-xl text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="size-3.5" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <h3 className="line-clamp-2 text-lg leading-snug font-semibold tracking-tight text-foreground">
                            {deck.name}
                          </h3>
                          {deck.description && (
                            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {deck.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-3.5">
                        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/50 px-3 py-2.5 text-center text-xs font-semibold tabular-nums">
                          <div title="Cards you have not studied yet">
                            <span className="block text-base text-primary">
                              {deck.newCount}
                            </span>
                            <span className="text-[10px] font-medium text-muted-foreground">
                              New
                            </span>
                          </div>
                          <div title="Cards you missed and need to retry">
                            <span className="block text-base text-destructive">
                              {deck.learningCount}
                            </span>
                            <span className="text-[10px] font-medium text-muted-foreground">
                              Learn
                            </span>
                          </div>
                          <div title="Cards ready for review today">
                            <span className="block text-base text-success">
                              {deck.dueCount}
                            </span>
                            <span className="text-[10px] font-medium text-muted-foreground">
                              Due
                            </span>
                          </div>
                        </div>

                        {deck.totalCards > 0 && (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>
                                {mastered} of {deck.totalCards} learned
                              </span>
                              <span>{masteryPct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/80">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${masteryPct}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {deck.totalCards > 0 ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  openDeck(deck.id, true, ready === 0)
                                }
                                className="h-9 flex-1 rounded-full text-xs font-semibold"
                              >
                                <Play className="size-3 fill-current" />
                                {ready > 0 ? `Study (${ready})` : "Practice"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => openDeck(deck.id, false, false)}
                                className="h-9 rounded-full px-3.5 text-xs font-medium"
                              >
                                Manage
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => openDeck(deck.id, false, false)}
                              className="h-9 w-full rounded-full text-xs font-semibold"
                            >
                              <Plus className="size-3.5" />
                              Add Cards
                            </Button>
                          )}
                        </div>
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
            <div
              role="tablist"
              aria-label="Review deck mode"
              className="inline-flex w-full max-w-full flex-wrap items-center gap-1 rounded-full bg-card p-1.5 shadow-sm sm:w-fit"
            >
              {MODE_TABS.map((tab) => {
                const active = mode === tab.value
                const count = counts[tab.countKey]
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSubmitError("")
                      setMode(tab.value)
                    }}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200",
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                    )}
                  >
                    {tab.value === "FAVORITES" && (
                      <Star
                        className={cn("size-3.5", active && "fill-current")}
                        aria-hidden="true"
                      />
                    )}
                    <span>{tab.label}</span>
                    {reviewsQuery.data?.counts && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          active
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-secondary text-muted-foreground"
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {subjects.length > 0 && (
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger
                  aria-label="Filter by subject"
                  className="h-10 w-full rounded-full border-0 bg-card px-4 text-sm shadow-sm sm:w-52"
                >
                  <SelectValue placeholder="All Subjects" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-0 shadow-xl">
                  <SelectItem value="ALL">All Subjects</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
            <span>{MODE_DESCRIPTIONS[mode]}</span>
            {mode === "FAVORITES" && (
              <Link
                href="/favorites"
                className="font-medium text-primary hover:underline"
              >
                Open full list →
              </Link>
            )}
          </div>

          {current && (
            <div
              role="progressbar"
              aria-label="Review progress"
              aria-valuenow={session.completed}
              aria-valuemin={0}
              aria-valuemax={Math.max(1, totalInSession)}
              className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/85"
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          {loadingReviews ? (
            <div
              className="flex flex-col gap-5 rounded-3xl bg-card p-6 shadow-sm sm:p-8"
              aria-label="Loading review deck"
            >
              <Skeleton className="h-8 w-11/12 rounded-xl" />
              <div className="flex flex-col gap-3">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
              </div>
              <Skeleton className="h-12 w-full rounded-full" />
            </div>
          ) : reviewsQuery.isError && !reviewsQuery.data ? (
            <section className="flex flex-col items-center gap-4 rounded-3xl bg-card p-10 text-center shadow-sm">
              <span className="flex size-14 items-center justify-center rounded-full bg-warning-subtle text-warning">
                <Lock className="size-6" />
              </span>
              <h2 className="text-xl font-semibold">
                {reviewsQuery.error instanceof ApiError &&
                reviewsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                  ? "Review Paused During Exam"
                  : "Could Not Load Cards"}
              </h2>
              <p className="max-w-md text-sm text-muted-foreground">
                {reviewsQuery.error instanceof ApiError
                  ? reviewsQuery.error.message
                  : "Please try again."}
              </p>
              <Button asChild className="h-10 rounded-full px-6">
                <Link href="/exams">Go to Live Exams</Link>
              </Button>
            </section>
          ) : !current ? (
            <section
              className={cn(
                "flex flex-col items-center gap-6 rounded-3xl bg-linear-to-br from-card via-card to-success/[0.06] p-8 text-center shadow-sm sm:p-12",
                switching && "opacity-60"
              )}
            >
              <span
                className={cn(
                  "flex size-16 items-center justify-center rounded-full shadow-xs",
                  mode === "FAVORITES"
                    ? "bg-warning-subtle text-warning"
                    : "bg-success-subtle text-success"
                )}
              >
                {mode === "FAVORITES" ? (
                  <Star className="size-8" />
                ) : (
                  <CheckCircle2 className="size-8" />
                )}
              </span>
              <div className="flex max-w-md flex-col gap-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {session.reviewed > 0
                    ? "All Due Cards Reviewed!"
                    : activeTabMeta.emptyTitle}
                </h2>
                <p className="text-[15px] leading-relaxed text-muted-foreground">
                  {activeCategory && session.reviewed === 0
                    ? `No ${activeTabMeta.label.toLowerCase()} cards in ${activeCategory.name} right now.`
                    : activeTabMeta.emptyHint}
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
                {activeCategory && session.reviewed === 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSelectedCode("ALL")}
                    className="h-11 rounded-full px-6"
                  >
                    Show All Categories
                  </Button>
                )}
                {mode !== "NEW" && counts.new > 0 && (
                  <Button
                    type="button"
                    onClick={() => setMode("NEW")}
                    className="h-11 rounded-full px-6"
                  >
                    Study New Cards
                    <ArrowRight className="size-4" />
                  </Button>
                )}
                <Button
                  asChild
                  variant={
                    mode !== "NEW" && counts.new > 0 ? "secondary" : "default"
                  }
                  className="h-11 rounded-full px-6"
                >
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
                {session.reviewed > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void reviewsQuery.refetch()}
                    className="h-11 rounded-full px-5 text-muted-foreground"
                  >
                    <RotateCcw className="size-4" />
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
                    "flex flex-col gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-5 shadow-sm transition-all duration-200 sm:p-8",
                    switching && "opacity-60"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/12 px-2.5 text-xs font-semibold text-primary tabular-nums">
                        {String(session.completed + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold",
                          cardStateMeta.className
                        )}
                      >
                        {cardStateMeta.label}
                      </span>
                      {contextTag && (
                        <span className="max-w-[200px] truncate rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-muted-foreground sm:max-w-xs">
                          {contextTag}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-semibold",
                          difficulty.className
                        )}
                      >
                        {difficulty.label}
                      </span>
                      <AddToDeckButton questionId={current.question.id} />
                      <FavoriteQuestionButton
                        saved={saved}
                        onToggle={() => handleToggleFavorite(current)}
                      />
                    </div>
                  </div>

                  <h2 className="study-copy text-xl leading-relaxed font-medium tracking-tight text-foreground sm:text-[23px]">
                    {current.question.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2.5 sm:gap-3">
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
                            "group flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left text-[15px] transition-all duration-200 sm:px-5 sm:text-base",
                            !session.revealed &&
                              "cursor-pointer bg-secondary/55 font-normal text-foreground hover:bg-secondary active:scale-[0.985]",
                            showCorrect &&
                              "bg-success-subtle font-medium text-success shadow-xs",
                            showWrong &&
                              "bg-destructive-subtle font-medium text-destructive",
                            showDimmed &&
                              "bg-secondary/35 text-muted-foreground/75"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                              !session.revealed &&
                                "bg-card text-foreground shadow-xs group-hover:bg-primary group-hover:text-primary-foreground",
                              showCorrect && "bg-success text-success-subtle",
                              showWrong &&
                                "bg-destructive text-destructive-subtle",
                              showDimmed && "bg-card/70 text-muted-foreground"
                            )}
                          >
                            {opt.optionKey}
                          </span>
                          <span className="study-copy flex-1 leading-snug">
                            {opt.label}
                          </span>
                          {showCorrect && (
                            <CheckCircle2 className="size-5 shrink-0 text-success" />
                          )}
                          {showWrong && (
                            <XCircle className="size-5 shrink-0 text-destructive" />
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {!session.revealed ? (
                    <div className="flex flex-col gap-2.5 pt-1">
                      <p className="text-center text-xs text-muted-foreground">
                        Tap an option to test yourself, or reveal the answer
                        below.
                      </p>
                      <Button
                        type="button"
                        size="lg"
                        onClick={handleReveal}
                        aria-label="Reveal Answer & Explanation"
                        className="h-12 w-full gap-2.5 rounded-full bg-primary text-[15px] font-medium text-primary-foreground shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <Eye className="size-4.5" />
                        <span>Reveal Answer</span>
                        <span className="hidden rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[11px] font-medium sm:inline-flex">
                          Space
                        </span>
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-5 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
                      <div className="flex flex-col gap-2.5 rounded-2xl bg-secondary/55 p-5 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[15px] font-semibold text-foreground sm:text-base">
                            <CheckCircle2 className="size-4.5 shrink-0 text-success" />
                            <span className="study-copy">
                              {correct?.optionKey} — {correct?.label}
                            </span>
                          </div>
                          {session.selectedKey !== null && (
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

                      <div className="flex flex-col gap-2.5">
                        <p className="text-center text-xs font-medium text-muted-foreground">
                          {session.selectedKey !== null && !isPickedCorrect
                            ? "Missed it — tap Again so it comes back soon in this session."
                            : isPickedCorrect
                              ? "Nice! Tap Good for normal review, or Easy if it felt effortless."
                              : "How easily did you remember this? We will schedule it accordingly."}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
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
                                  "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-3 py-3.5 text-sm font-semibold shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] disabled:opacity-60",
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
