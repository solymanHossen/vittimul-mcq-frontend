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
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { DeckFormDialog } from "@/components/platform/anki-deck-dialogs"
import { AnkiDeckWorkspace } from "@/components/platform/anki-deck-workspace"
import { FavoritesClient } from "@/components/platform/favorites-client"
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
  initialView?: "decks" | "review" | "saved"
} = {}) {
  const queryClient = useQueryClient()
  const { selectedCode, activeCategory, setSelectedCode } =
    useWorkspaceCategory()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })
  const hasHydrated = useWorkspaceStore((s) => s.hasHydrated)
  const hideReviewGuide = useWorkspaceStore((s) => s.hideReviewGuide)
  const dismissReviewGuide = useWorkspaceStore((s) => s.dismissReviewGuide)

  const [view, setView] = useState<"decks" | "review" | "saved">(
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
        "flex w-full min-w-0 flex-col gap-3.5",
        view === "review" && "mx-auto max-w-3xl"
      )}
    >
      {/* Unified Compact Swiss Header */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-lg shadow-2xs",
                activeCategory
                  ? "bg-category-badge-bg text-category-badge-fg"
                  : "bg-accent text-accent-text"
              )}
            >
              {activeCategory ? (
                <CategoryBrandIcon
                  iconKey={activeCategory.brandIcon}
                  className="size-5.5"
                />
              ) : (
                <Layers className="size-5.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Spaced Review
                </h1>

                {activeCategory && (
                  <Badge className="border border-category-badge-bg/25 bg-category-badge-subtle text-xs font-extrabold text-category-badge-subtle-fg">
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
                      className="rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    >
                      <HelpCircle aria-hidden="true" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-80 rounded-lg border border-border bg-popover p-3.5 shadow-md"
                  >
                    <div className="flex flex-col gap-2.5 text-sm">
                      <p className="font-display font-extrabold text-foreground">
                        Anki Memory System (FSRS)
                      </p>
                      <p className="text-xs leading-relaxed font-medium text-muted-foreground">
                        Create your own subject decks, write manual flashcards,
                        or import MCQs from any category, chapter, or Favorites.
                        Cards return right before you forget them.
                      </p>
                      <div className="flex flex-col gap-1.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="font-extrabold text-accent-text">
                            New
                          </span>
                          <span className="font-medium text-muted-foreground">
                            Not studied yet
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-extrabold text-destructive-text">
                            Learn
                          </span>
                          <span className="font-medium text-muted-foreground">
                            Missed / repeats inside session
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-extrabold text-success">
                            Due
                          </span>
                          <span className="font-medium text-muted-foreground">
                            Ready for memory review today
                          </span>
                        </div>
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Shortcuts: <strong>Space</strong> reveal ·{" "}
                        <strong>1–4</strong> rate · <strong>F</strong> favorite
                      </p>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <p className="mt-0.5 text-sm font-medium text-muted-foreground">
                Revise questions right before you forget them.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingDeck(null)
                setDeckDialogOpen(true)
              }}
              className="h-9 rounded-md px-3.5 font-extrabold"
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              New Deck
            </Button>
          </div>
        </div>

        {/* View Switcher Tabs: My Decks | Quick Review | Saved */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
          <Tabs
            value={view}
            onValueChange={(next) =>
              setView(next as "decks" | "review" | "saved")
            }
          >
            <TabsList className="rounded-md bg-muted/60 p-1">
              <TabsTrigger
                value="decks"
                className="gap-1.5 rounded-sm px-3 text-xs font-extrabold sm:text-sm"
              >
                <Layers aria-hidden="true" />
                My Decks
                {decks.length > 0 && (
                  <Badge
                    variant="accent"
                    className="px-1.5 py-0 text-xs font-extrabold text-accent-text tabular-nums"
                  >
                    {decks.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="review"
                className="gap-1.5 rounded-sm px-3 text-xs font-extrabold sm:text-sm"
              >
                <Play aria-hidden="true" />
                Quick Review
              </TabsTrigger>
              <TabsTrigger
                value="saved"
                className="gap-1.5 rounded-sm px-3 text-xs font-extrabold sm:text-sm"
              >
                <Star className="fill-current text-warning" aria-hidden="true" />
                Saved
                {counts.favorites > 0 && (
                  <Badge
                    variant="warning"
                    className="px-1.5 py-0 text-xs font-extrabold tabular-nums"
                  >
                    {counts.favorites}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {view === "review" && current && (
            <Badge
              variant="outline"
              className="gap-2 px-2.5 py-1 text-xs font-extrabold text-foreground tabular-nums"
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
        <div className="flex flex-col gap-3">
          {/* Calm 3-Step Micro-Guide (dismissible) */}
          {hasHydrated && !hideReviewGuide && (
            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-muted/35 px-3.5 py-2.5 shadow-2xs sm:flex-row sm:items-center sm:px-4">
              <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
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
                  <div key={item.step} className="flex items-start gap-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-foreground sm:text-sm">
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
                className="shrink-0 self-end rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground sm:self-center"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          )}

          {/* Hero Daily Action Banner */}
          <section
            className={cn(
              "flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 shadow-2xs sm:px-4 lg:flex-row lg:items-center",
              counts.due > 0
                ? "border-l-4 border-l-warning bg-linear-to-r from-warning-subtle/45 via-surface-elevated to-surface-elevated"
                : "border-l-4 border-l-success bg-linear-to-r from-success-subtle/45 via-surface-elevated to-surface-elevated"
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-lg",
                  counts.due > 0
                    ? "bg-warning-subtle text-warning"
                    : "bg-success-subtle text-success"
                )}
              >
                <Layers className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <Separator
                orientation="vertical"
                className="hidden h-8 sm:block"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                  {counts.due > 0
                    ? `${counts.due} card${counts.due === 1 ? "" : "s"} waiting for review today`
                    : counts.mistakes > 0
                      ? `All caught up — ${counts.mistakes} mistake${counts.mistakes === 1 ? "" : "s"} to practice`
                      : "All caught up for today"}
                </h2>
                <p className="mt-0.5 text-sm font-medium text-muted-foreground">
                  {counts.due > 0
                    ? "Start your daily queue — missed questions repeat until you remember them."
                    : "Review new questions or open one of your own Anki decks below."}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setMode(counts.due > 0 ? "DUE" : "TODAY")
                setView("review")
              }}
              className="h-9 w-full shrink-0 rounded-md px-3.5 text-sm font-extrabold lg:w-auto"
            >
              {counts.due > 0 ? "Start Today's Review" : "Practice New Cards"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </section>

          {/* 4 Color-Coded Smart Review KPI Cards */}
          <section
            aria-label="Smart review sets"
            className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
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
                  className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-md",
                        tile.iconClass
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-4.5",
                          tile.mode === "FAVORITES" && "fill-current"
                        )}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground">
                        {tile.title}
                      </p>
                      <p className="truncate text-xs font-medium text-muted-foreground">
                        {tile.hint}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl",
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
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Layers className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    Your Anki Decks
                  </h2>
                  <p className="text-xs font-medium text-muted-foreground">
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
              <div className="flex flex-col gap-2.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton
                    key={i}
                    className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs"
                  />
                ))}
              </div>
            ) : decks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-surface-elevated px-4 py-5 shadow-2xs">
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
                  <EmptyContent className="flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {STARTER_DECK_NAMES.map((presetName) => (
                        <Button
                          key={presetName}
                          type="button"
                          variant="outline"
                          size="xs"
                          className="rounded-md font-bold"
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
                      className="h-9 rounded-md font-extrabold"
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
              <div className="flex flex-col gap-2.5">
                {decks.map((deck) => {
                  const ready =
                    deck.newCount + deck.learningCount + deck.dueCount
                  const mastered = Math.max(0, deck.totalCards - ready)
                  const masteryPct =
                    deck.totalCards > 0
                      ? Math.round((mastered / deck.totalCards) * 100)
                      : 0
                  const dotColor = normalizeHexColor(
                    deck.accentColor,
                    DEFAULT_BRAND_COLOR
                  )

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
                      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-4 lg:flex-row lg:items-center lg:gap-4"
                    >
                      {/* Left: Icon + Name */}
                      <div className="flex min-w-0 items-center gap-3 lg:w-64 lg:shrink-0">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
                          <CategoryBrandIcon
                            iconKey={deck.iconKey}
                            className="size-5"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden="true"
                            />
                            <h3 className="truncate font-display text-sm font-extrabold text-foreground sm:text-base">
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
                      <div className="grid grid-cols-3 gap-3 text-center tabular-nums lg:w-44 lg:shrink-0">
                        <div title="Cards you have not studied yet">
                          <span className="block text-base leading-tight font-extrabold text-accent-text">
                            {deck.newCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            New
                          </span>
                        </div>
                        <div title="Cards you missed and need to retry">
                          <span className="block text-base leading-tight font-extrabold text-destructive-text">
                            {deck.learningCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            Learn
                          </span>
                        </div>
                        <div title="Cards ready for review today">
                          <span className="block text-base leading-tight font-extrabold text-success">
                            {deck.dueCount}
                          </span>
                          <span className="text-xs font-bold text-muted-foreground">
                            Due
                          </span>
                        </div>
                      </div>

                      <Separator
                        orientation="vertical"
                        className="hidden h-8 lg:block"
                      />

                      {/* Middle-right: Progress bar */}
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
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
                          className="h-1.5"
                        />
                      </div>

                      {/* Right: Study CTA + Options Menu */}
                      <div
                        className="flex shrink-0 items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {deck.totalCards > 0 ? (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline-primary"
                            onClick={() =>
                              openDeck(deck.id, true, ready === 0)
                            }
                            className="h-8 rounded-md px-3 font-extrabold text-accent-text hover:text-accent-text"
                          >
                            <Play data-icon="inline-start" aria-hidden="true" />
                            {ready > 0 ? `Study (${ready})` : "Study"}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => openDeck(deck.id, false, false)}
                            className="h-8 rounded-md px-3 font-bold"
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
                              size="icon-xs"
                              aria-label={`${deck.name} options`}
                              className="rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                            >
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-44 rounded-lg border border-border bg-popover p-1 shadow-md"
                          >
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => openDeck(deck.id, false, false)}
                                className="rounded-md font-semibold"
                              >
                                <Layers aria-hidden="true" />
                                Manage Cards
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingDeck(deck)
                                  setDeckDialogOpen(true)
                                }}
                                className="rounded-md font-semibold"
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
                                variant="destructive"
                                className="rounded-md font-semibold"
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
      ) : view === "saved" ? (
        /* VIEW 3: SAVED / FAVORITE QUESTIONS REFERENCE LIST */
        <FavoritesClient
          embedded
          onStartReview={() => {
            setSubmitError("")
            setMode("FAVORITES")
            setView("review")
          }}
        />
      ) : (
        /* VIEW 2: QUICK PLATFORM REVIEW (Anki Modes + Subject Filter) */
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              value={mode}
              onValueChange={(next) => {
                setSubmitError("")
                setMode(next as ReviewDeckMode)
              }}
            >
              <TabsList
                aria-label="Review deck mode"
                className="flex h-auto flex-wrap rounded-md bg-muted/60 p-1"
              >
                {MODE_TABS.map((tab) => {
                  const active = mode === tab.value
                  const count = counts[tab.countKey]
                  return (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="gap-1.5 rounded-sm px-2.5 py-1 text-xs font-extrabold sm:text-sm"
                    >
                      {tab.value === "FAVORITES" && (
                        <Star
                          className={cn(active && "fill-current")}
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
                  className="h-9 w-full rounded-md border-border bg-surface-elevated px-3 text-xs font-bold sm:w-52 sm:text-sm"
                >
                  <SelectValue placeholder="All Subjects" />
                </SelectTrigger>
                <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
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
              <button
                type="button"
                onClick={() => setView("saved")}
                className="cursor-pointer font-extrabold text-accent-text hover:underline"
              >
                Open Saved list →
              </button>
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
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs"
              role="status"
              aria-label="Loading review deck"
              aria-busy="true"
            >
              <Skeleton className="h-7 w-11/12 rounded-md" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-12 w-full rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
              </div>
              <Skeleton className="h-10 w-full rounded-md" />
            </div>
          ) : reviewsQuery.isError && !reviewsQuery.data ? (
            <section className="flex flex-col items-center gap-3.5 rounded-lg border border-border bg-surface-elevated px-4 py-5 text-center shadow-2xs sm:px-5">
              <span className="flex size-11 items-center justify-center rounded-lg bg-warning-subtle text-warning">
                <Lock className="size-5.5" aria-hidden="true" />
              </span>
              <div className="flex max-w-md flex-col gap-1">
                <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                  {reviewsQuery.error instanceof ApiError &&
                  reviewsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                    ? "Review Paused During Exam"
                    : "Could Not Load Cards"}
                </h2>
                <p className="text-sm font-medium text-muted-foreground">
                  {reviewsQuery.error instanceof ApiError
                    ? reviewsQuery.error.message
                    : "Please try again."}
                </p>
              </div>
              <Button asChild size="sm" className="h-9 rounded-md font-bold">
                <Link href="/exams">Go to Live Exams</Link>
              </Button>
            </section>
          ) : !current ? (
            <section
              className={cn(
                "flex flex-col items-center gap-4 rounded-lg border border-border bg-surface-elevated px-4 py-5 text-center shadow-2xs sm:px-5",
                switching && "opacity-60"
              )}
            >
              <span
                className={cn(
                  "flex size-11 items-center justify-center rounded-lg",
                  mode === "FAVORITES"
                    ? "bg-warning-subtle text-warning"
                    : "bg-success-subtle text-success"
                )}
              >
                {mode === "FAVORITES" ? (
                  <Star className="size-6" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-6" aria-hidden="true" />
                )}
              </span>
              <div className="flex max-w-md flex-col gap-1">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  {session.reviewed > 0
                    ? "All Due Cards Reviewed!"
                    : activeTabMeta.emptyTitle}
                </h2>
                <p className="text-sm font-medium text-muted-foreground">
                  {activeCategory && session.reviewed === 0
                    ? `No ${activeTabMeta.label.toLowerCase()} cards in ${activeCategory.name} right now.`
                    : activeTabMeta.emptyHint}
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

              <div className="flex flex-wrap items-center justify-center gap-2">
                {activeCategory && session.reviewed === 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedCode("ALL")}
                    className="h-9 rounded-md font-bold"
                  >
                    Show All Categories
                  </Button>
                )}
                {mode !== "NEW" && counts.new > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setMode("NEW")}
                    className="h-9 rounded-md font-extrabold"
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
                  className="h-9 rounded-md font-bold"
                >
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
                {session.reviewed > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void reviewsQuery.refetch()}
                    className="h-9 rounded-md font-bold text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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
                    "flex flex-col gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs sm:p-5",
                    switching && "opacity-60"
                  )}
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

                  <h2 className="font-display text-lg leading-relaxed font-extrabold tracking-tight text-foreground wrap-anywhere text-pretty sm:text-xl">
                    {current.question.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2">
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
                            "group flex min-h-12 w-full items-center gap-3 rounded-md border px-3.5 py-2.5 text-left text-sm transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-base",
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
                              "flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-extrabold transition-colors",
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
                        className="h-10 w-full rounded-md text-sm font-extrabold"
                      >
                        <Eye data-icon="inline-start" aria-hidden="true" />
                        <span>Reveal Answer</span>
                        <Badge className="hidden bg-primary-foreground/20 text-xs font-bold text-primary-foreground sm:inline-flex">
                          Space
                        </Badge>
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3.5">
                      <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3.5 sm:p-4">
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
                            className="text-sm leading-relaxed font-medium text-muted-foreground wrap-anywhere text-pretty"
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

                      <div className="flex flex-col gap-2">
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
