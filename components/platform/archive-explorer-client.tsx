"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Archive,
  Award,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FilterX,
  Lock,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type {
  ArchiveAttemptFilter,
  ArchiveFacets,
  ArchiveSortOption,
  ArchivedExamItem,
  QuestionOption,
} from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { SearchInput } from "@/components/ui/search-input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { cn } from "@/lib/utils"

interface ArchiveListPayload {
  items: ArchivedExamItem[]
  nextCursor: string | null
  hasMore: boolean
  facets: ArchiveFacets
}

interface ArchiveDetailPayload {
  exam: ArchivedExamItem
  userAttempts: Array<{
    id: string
    attemptNumber: number
    status: string
    isRanked: boolean
    isArchivePractice: boolean
    finalScoreCenti: number
    totalCorrect: number
    totalWrong: number
    totalSkipped: number
    durationSec: number
    submittedAtMs: number | null
    startedAtMs: number
  }>
  solutionsLocked: boolean
  solutionsLockReason?: string
  questions: Array<{
    position: number
    questionId: string
    statement: string
    explanation: string
    difficulty: number
    options: QuestionOption[]
  }>
}

interface ArchiveExplorerClientProps {
  initialData: ArchiveListPayload
}

const SORT_OPTIONS: Array<{ value: ArchiveSortOption; label: string }> = [
  { value: "newest", label: "Newest Archived" },
  { value: "oldest", label: "Oldest Archived" },
  { value: "most_attempted", label: "Most Attempted" },
  { value: "popular", label: "Most Saved" },
  { value: "highest_score", label: "Top Avg Score" },
]

const EXAM_TYPE_LABELS: Record<string, string> = {
  LIVE_MODEL_TEST: "Live Model Test",
  PRACTICE: "Practice Test",
  MICRO_DRILL: "Micro Drill",
  FIX_IT_CUSTOM: "Custom Fix-It",
  FRIEND_CHALLENGE: "Friend Challenge",
}

const DIFFICULTY_LABELS: Record<number, string> = {
  1: "Easy",
  2: "Medium",
  3: "Hard",
  4: "Expert",
  5: "Extreme",
}

function formatCenti(centi: number): string {
  return (centi / 100).toFixed(2)
}

export function ArchiveExplorerClient({
  initialData,
}: ArchiveExplorerClientProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  // Hydrate initial filter state from URL query params (shareable & bookmarkable!)
  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "")
  const [category, setCategory] = useState(searchParams.get("category") ?? "ALL")
  const [subjectId, setSubjectId] = useState(searchParams.get("subjectId") ?? "")
  const [year, setYear] = useState(searchParams.get("year") ?? "")
  const [examType, setExamType] = useState(searchParams.get("type") ?? "")
  const [difficulty, setDifficulty] = useState(
    searchParams.get("difficulty") ?? ""
  )
  const [attemptStatus, setAttemptStatus] = useState<ArchiveAttemptFilter>(
    (searchParams.get("attemptStatus") as ArchiveAttemptFilter) || "ALL"
  )
  const [bookmarkedOnly, setBookmarkedOnly] = useState(
    searchParams.get("bookmarked") === "true"
  )
  const [sort, setSort] = useState<ArchiveSortOption>(
    (searchParams.get("sort") as ArchiveSortOption) || "newest"
  )
  const [showFiltersMobile, setShowFiltersMobile] = useState(false)

  // Accumulated cursor-paginated extra pages scoped by active filter signature
  const [pagedExtra, setPagedExtra] = useState<{
    key: string
    items: ArchivedExamItem[]
    nextCursor: string | null
    hasMore: boolean
  } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  // Optimistic bookmark overrides & active solutions preview modal
  const [bookmarkOverrides, setBookmarkOverrides] = useState<
    Record<string, { isBookmarked: boolean; bookmarkCount: number }>
  >({})
  const [bookmarkBusyId, setBookmarkBusyId] = useState<string | null>(null)
  const [previewExamId, setPreviewExamId] = useState<string | null>(null)

  const debouncedSearch = useDebouncedValue(searchInput, 280)

  const filterParams = useMemo(
    () => ({
      category: category !== "ALL" ? category : undefined,
      subjectId: subjectId || undefined,
      year: year ? Number(year) : undefined,
      type: examType || undefined,
      difficulty: difficulty ? Number(difficulty) : undefined,
      attemptStatus: attemptStatus !== "ALL" ? attemptStatus : undefined,
      bookmarked: bookmarkedOnly ? "true" : undefined,
      q: debouncedSearch.trim() || undefined,
      sort,
      limit: 12,
    }),
    [
      category,
      subjectId,
      year,
      examType,
      difficulty,
      attemptStatus,
      bookmarkedOnly,
      debouncedSearch,
      sort,
    ]
  )

  const isDefaultFilter =
    category === "ALL" &&
    !subjectId &&
    !year &&
    !examType &&
    !difficulty &&
    attemptStatus === "ALL" &&
    !bookmarkedOnly &&
    !debouncedSearch.trim() &&
    sort === "newest"

  // Sync filters to URL without page reload
  useEffect(() => {
    const sp = new URLSearchParams()
    if (category && category !== "ALL") sp.set("category", category)
    if (subjectId) sp.set("subjectId", subjectId)
    if (year) sp.set("year", year)
    if (examType) sp.set("type", examType)
    if (difficulty) sp.set("difficulty", difficulty)
    if (attemptStatus !== "ALL") sp.set("attemptStatus", attemptStatus)
    if (bookmarkedOnly) sp.set("bookmarked", "true")
    if (debouncedSearch.trim()) sp.set("q", debouncedSearch.trim())
    if (sort !== "newest") sp.set("sort", sort)

    const qs = sp.toString()
    const target = qs ? `${pathname}?${qs}` : pathname
    router.replace(target, { scroll: false })
  }, [
    category,
    subjectId,
    year,
    examType,
    difficulty,
    attemptStatus,
    bookmarkedOnly,
    debouncedSearch,
    sort,
    pathname,
    router,
  ])

  const buildArchiveUrl = useCallback(
    (cursor?: string | null) => {
      const sp = new URLSearchParams()
      sp.set("limit", "12")
      sp.set("sort", sort)
      if (category && category !== "ALL") sp.set("category", category)
      if (subjectId) sp.set("subjectId", subjectId)
      if (year) sp.set("year", year)
      if (examType) sp.set("type", examType)
      if (difficulty) sp.set("difficulty", difficulty)
      if (attemptStatus !== "ALL") sp.set("attemptStatus", attemptStatus)
      if (bookmarkedOnly) sp.set("bookmarked", "true")
      if (debouncedSearch.trim()) sp.set("q", debouncedSearch.trim())
      if (cursor) sp.set("cursor", cursor)
      return `/archive/exams?${sp.toString()}`
    },
    [
      sort,
      category,
      subjectId,
      year,
      examType,
      difficulty,
      attemptStatus,
      bookmarkedOnly,
      debouncedSearch,
    ]
  )

  const archiveQuery = useQuery({
    queryKey: queryKeys.archive.list(filterParams),
    queryFn: async () => {
      const { data } = await api.get<ArchiveListPayload>(buildArchiveUrl())
      return data
    },
    initialData: isDefaultFilter ? initialData : undefined,
  })

  const filterKey = useMemo(() => JSON.stringify(filterParams), [filterParams])

  const activeExtra = pagedExtra?.key === filterKey ? pagedExtra : null
  const extraItems = useMemo(
    () => activeExtra?.items ?? [],
    [activeExtra?.items]
  )
  const nextCursor = activeExtra
    ? activeExtra.nextCursor
    : (archiveQuery.data?.nextCursor ?? null)
  const hasMore = activeExtra
    ? activeExtra.hasMore
    : (archiveQuery.data?.hasMore ?? false)

  const detailQuery = useQuery({
    queryKey: queryKeys.archive.detail(previewExamId ?? ""),
    enabled: Boolean(previewExamId),
    queryFn: async () => {
      const { data } = await api.get<ArchiveDetailPayload>(
        `/archive/exams/${previewExamId}`
      )
      return data
    },
  })

  const displayedItems = useMemo(() => {
    const firstPage = archiveQuery.data?.items ?? []
    const combined = [...firstPage, ...extraItems]
    const seen = new Set<string>()
    return combined
      .filter((item) => {
        if (seen.has(item.id)) return false
        seen.add(item.id)
        return true
      })
      .map((item) => {
        const override = bookmarkOverrides[item.id]
        if (!override) return item
        return {
          ...item,
          bookmarkCount: override.bookmarkCount,
          userState: {
            ...item.userState,
            isBookmarked: override.isBookmarked,
          },
        }
      })
  }, [archiveQuery.data?.items, extraItems, bookmarkOverrides])

  const facets = archiveQuery.data?.facets ?? initialData.facets

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const { data } = await api.get<ArchiveListPayload>(
        buildArchiveUrl(nextCursor)
      )
      setPagedExtra((prev) => ({
        key: filterKey,
        items:
          prev?.key === filterKey
            ? [...prev.items, ...data.items]
            : [...data.items],
        nextCursor: data.nextCursor,
        hasMore: data.hasMore,
      }))
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load more exams."
      )
    } finally {
      setLoadingMore(false)
    }
  }

  const handleToggleBookmark = async (item: ArchivedExamItem) => {
    if (bookmarkBusyId === item.id) return
    const prevBookmarked = item.userState.isBookmarked
    const prevCount = item.bookmarkCount
    const optimisticBookmarked = !prevBookmarked
    const optimisticCount = Math.max(
      0,
      prevCount + (optimisticBookmarked ? 1 : -1)
    )

    setBookmarkBusyId(item.id)
    setBookmarkOverrides((prev) => ({
      ...prev,
      [item.id]: {
        isBookmarked: optimisticBookmarked,
        bookmarkCount: optimisticCount,
      },
    }))

    try {
      const { data } = await api.post<{
        isBookmarked: boolean
        bookmarkCount: number
      }>(`/archive/exams/${item.id}/bookmark`)
      setBookmarkOverrides((prev) => ({
        ...prev,
        [item.id]: {
          isBookmarked: data.isBookmarked,
          bookmarkCount: data.bookmarkCount,
        },
      }))
      toast.success(
        data.isBookmarked ? "Saved to your bookmarks." : "Removed from saved."
      )
      void queryClient.invalidateQueries({ queryKey: queryKeys.archive.all })
    } catch (err) {
      // Roll back optimistic state
      setBookmarkOverrides((prev) => ({
        ...prev,
        [item.id]: { isBookmarked: prevBookmarked, bookmarkCount: prevCount },
      }))
      toast.error(
        err instanceof ApiError ? err.message : "Unable to update bookmark."
      )
    } finally {
      setBookmarkBusyId(null)
    }
  }

  const resetAllFilters = () => {
    setSearchInput("")
    setCategory("ALL")
    setSubjectId("")
    setYear("")
    setExamType("")
    setDifficulty("")
    setAttemptStatus("ALL")
    setBookmarkedOnly(false)
    setSort("newest")
  }

  const activeChips: Array<{ key: string; label: string; onClear: () => void }> =
    []
  if (category !== "ALL") {
    const catName =
      facets.categories.find((c) => c.code === category)?.name ?? category
    activeChips.push({
      key: "category",
      label: `Category: ${catName}`,
      onClear: () => setCategory("ALL"),
    })
  }
  if (subjectId) {
    const subjName =
      facets.subjects.find((s) => s.id === subjectId)?.name ?? "Subject"
    activeChips.push({
      key: "subject",
      label: `Subject: ${subjName}`,
      onClear: () => setSubjectId(""),
    })
  }
  if (year) {
    activeChips.push({
      key: "year",
      label: `Year: ${year}`,
      onClear: () => setYear(""),
    })
  }
  if (examType) {
    activeChips.push({
      key: "type",
      label: EXAM_TYPE_LABELS[examType] ?? examType,
      onClear: () => setExamType(""),
    })
  }
  if (difficulty) {
    activeChips.push({
      key: "difficulty",
      label: `Difficulty: ${DIFFICULTY_LABELS[Number(difficulty)] ?? difficulty}`,
      onClear: () => setDifficulty(""),
    })
  }
  if (attemptStatus !== "ALL") {
    activeChips.push({
      key: "attemptStatus",
      label: attemptStatus === "ATTEMPTED" ? "Attempted" : "Unattempted",
      onClear: () => setAttemptStatus("ALL"),
    })
  }
  if (bookmarkedOnly) {
    activeChips.push({
      key: "bookmarked",
      label: "Saved Only",
      onClear: () => setBookmarkedOnly(false),
    })
  }
  if (debouncedSearch.trim()) {
    activeChips.push({
      key: "q",
      label: `Search: "${debouncedSearch.trim()}"`,
      onClear: () => setSearchInput(""),
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6">
      {/* Header & Top Metrics */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <Archive className="size-3.5 text-primary" />
              Archived Practice Vault
            </Badge>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Exam Archive
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            Practice past model tests, review immutable answer explanations, and
            track your personal best — without affecting live exam leaderboards.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="Archived Exams"
            value={facets.totalArchived}
            icon={<Archive className="size-5 text-primary" />}
          />
          <StatCard
            label="Attempted by You"
            value={facets.attemptedByUser}
            icon={<CheckCircle2 className="size-5 text-success" />}
          />
          <StatCard
            label="Saved Bookmarks"
            value={facets.bookmarkedByUser}
            icon={<BookmarkCheck className="size-5 text-primary" />}
          />
        </div>
      </div>

      {/* Search, Quick Status Pills & Facet Controls */}
      <Card className="border-border/60">
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search archived exams in English or বাংলা..."
                aria-label="Search archived exams"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="archive-sort" className="sr-only">
                Sort archived exams
              </label>
              <select
                id="archive-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as ArchiveSortOption)}
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-popover text-popover-foreground"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 gap-1.5 rounded-xl sm:hidden"
                onClick={() => setShowFiltersMobile((v) => !v)}
              >
                <SlidersHorizontal className="size-4" />
                Filters
              </Button>
            </div>
          </div>

          {/* Quick Status & Saved Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: "ALL", label: "All Exams" },
                { value: "UNATTEMPTED", label: "Unattempted" },
                { value: "ATTEMPTED", label: "Attempted" },
              ] as const
            ).map((pill) => (
              <Button
                key={pill.value}
                type="button"
                size="sm"
                variant={
                  attemptStatus === pill.value && !bookmarkedOnly
                    ? "default"
                    : "outline"
                }
                className="rounded-full"
                onClick={() => {
                  setAttemptStatus(pill.value)
                  setBookmarkedOnly(false)
                }}
              >
                {pill.label}
              </Button>
            ))}

            <Button
              type="button"
              size="sm"
              variant={bookmarkedOnly ? "default" : "outline"}
              className="gap-1.5 rounded-full"
              onClick={() => setBookmarkedOnly((prev) => !prev)}
            >
              <Bookmark className="size-3.5" />
              Saved ({facets.bookmarkedByUser})
            </Button>
          </div>

          {/* Multi-Facet Dropdowns (always visible on sm+, toggleable on phone) */}
          <div
            className={cn(
              "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5",
              showFiltersMobile ? "grid" : "hidden sm:grid"
            )}
          >
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="ALL">All Categories</option>
              {facets.categories.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="">All Subjects</option>
              {facets.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="">All Years</option>
              {facets.years.map((y) => (
                <option key={y.year} value={String(y.year)}>
                  {y.year} ({y.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by exam type"
              value={examType}
              onChange={(e) => setExamType(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="">All Exam Types</option>
              <option value="LIVE_MODEL_TEST">Live Model Test</option>
              <option value="PRACTICE">Practice Test</option>
              <option value="MICRO_DRILL">Micro Drill</option>
            </select>

            <select
              aria-label="Filter by difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="">All Difficulties</option>
              <option value="1">Easy</option>
              <option value="2">Medium</option>
              <option value="3">Hard</option>
            </select>
          </div>

          {/* Removable Active Filter Chips */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
              {activeChips.map((chip) => (
                <Badge
                  key={chip.key}
                  variant="secondary"
                  className="gap-1.5 rounded-full py-1 pr-1.5 pl-3 text-xs font-semibold"
                >
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={chip.onClear}
                    aria-label={`Remove ${chip.label}`}
                    className="rounded-full p-0.5 transition-colors hover:bg-background/80"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 rounded-full px-2.5 text-xs font-semibold text-primary"
                onClick={resetAllFilters}
              >
                <FilterX className="size-3.5" />
                Reset all
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Archive Results Grid */}
      {archiveQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-64 w-full rounded-2xl" />
          ))}
        </div>
      ) : archiveQuery.isError ? (
        <Card className="border-destructive/40">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm font-semibold text-destructive">
              Could not load archived exams right now.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void archiveQuery.refetch()}
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : displayedItems.length === 0 ? (
        <EmptyState
          icon={<Archive className="size-8 text-muted-foreground" />}
          title="No archived exams match your filters"
          description="Try clearing one or more filters or broadening your search query."
          action={
            activeChips.length > 0 ? (
              <Button type="button" onClick={resetAllFilters}>
                <FilterX className="size-4" data-icon="inline-start" />
                Reset Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {displayedItems.map((item) => {
              const hasInProgress = Boolean(item.userState.inProgressAttemptId)
              return (
                <Card
                  key={item.id}
                  className="flex flex-col justify-between border-border/60 transition-colors duration-200 hover:border-primary/40"
                >
                  <CardHeader className="flex flex-col gap-2.5 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="rounded-full text-[11px] font-bold"
                        >
                          Archived Practice
                        </Badge>
                        <Badge
                          variant="outline"
                          className="rounded-full text-[11px] font-semibold"
                        >
                          {item.categoryName}
                        </Badge>
                        {item.archiveYear && (
                          <Badge
                            variant="outline"
                            className="gap-1 rounded-full text-[11px]"
                          >
                            <Calendar className="size-3" />
                            {item.archiveYear}
                          </Badge>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={
                          item.userState.isBookmarked
                            ? `Remove ${item.title} from bookmarks`
                            : `Bookmark ${item.title}`
                        }
                        disabled={bookmarkBusyId === item.id}
                        onClick={() => void handleToggleBookmark(item)}
                        className={cn(
                          "shrink-0 rounded-full",
                          item.userState.isBookmarked
                            ? "text-primary"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {item.userState.isBookmarked ? (
                          <BookmarkCheck className="size-4.5" />
                        ) : (
                          <Bookmark className="size-4.5" />
                        )}
                      </Button>
                    </div>

                    <div className="flex flex-col gap-1">
                      <CardTitle className="line-clamp-2 text-base leading-snug font-bold text-foreground">
                        {item.title}
                      </CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span>
                          {EXAM_TYPE_LABELS[item.type] ?? item.type}
                        </span>
                        {item.archiveSession && (
                          <span>· {item.archiveSession}</span>
                        )}
                        {item.subjectName && <span>· {item.subjectName}</span>}
                      </CardDescription>
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-3 pb-4">
                    {/* Status & Personal Progress Badges */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.userState.attempted && (
                        <Badge className="gap-1 rounded-full bg-success-subtle text-[11px] font-bold text-success hover:bg-success-subtle">
                          <CheckCircle2 className="size-3" />
                          Attempted ({item.userState.attemptCount}x)
                        </Badge>
                      )}
                      {item.userState.bestScoreCenti !== null && (
                        <Badge
                          variant="outline"
                          className="gap-1 rounded-full border-primary/35 text-[11px] font-bold text-primary"
                        >
                          <Award className="size-3" />
                          Best: {formatCenti(item.userState.bestScoreCenti)}
                        </Badge>
                      )}
                      {item.hasSolutions && (
                        <Badge
                          variant="outline"
                          className="gap-1 rounded-full text-[11px] text-muted-foreground"
                        >
                          <BookOpen className="size-3" />
                          Solutions Available
                        </Badge>
                      )}
                    </div>

                    {/* Scannable Metadata Grid */}
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-3 text-xs">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <FileText className="size-3.5 text-primary" />
                        <span>
                          <strong className="text-foreground">
                            {item.questionCount}
                          </strong>{" "}
                          MCQs
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Clock className="size-3.5 text-primary" />
                        <span>
                          <strong className="text-foreground">
                            {item.durationMin}
                          </strong>{" "}
                          min
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Users className="size-3.5 text-primary" />
                        <span>
                          <strong className="text-foreground">
                            {item.totalAttempts}
                          </strong>{" "}
                          attempts
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Trophy className="size-3.5 text-primary" />
                        <span>
                          Top:{" "}
                          <strong className="text-foreground">
                            {formatCenti(item.topScoreCenti)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="flex items-center gap-2 border-t border-border/50 pt-3.5">
                    <Button
                      asChild
                      size="sm"
                      className="flex-1 rounded-xl font-bold"
                    >
                      <Link href={`/exams/${item.id}`}>
                        {hasInProgress ? (
                          <>
                            <Play className="size-3.5" data-icon="inline-start" />
                            Resume
                          </>
                        ) : item.userState.attempted ? (
                          <>
                            <RotateCcw
                              className="size-3.5"
                              data-icon="inline-start"
                            />
                            Retake Practice
                          </>
                        ) : (
                          <>
                            <Play className="size-3.5" data-icon="inline-start" />
                            Start Practice
                          </>
                        )}
                      </Link>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl font-semibold"
                      onClick={() => setPreviewExamId(item.id)}
                    >
                      <BookOpen className="size-3.5" data-icon="inline-start" />
                      Solutions
                    </Button>
                  </CardFooter>
                </Card>
              )
            })}
          </div>

          {/* Cursor Pagination Footer */}
          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="min-w-52 rounded-full font-bold"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
              >
                {loadingMore && <Spinner data-icon="inline-start" />}
                {loadingMore ? "Loading more..." : "Load More Archived Exams"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Solutions & Attempt History Review Dialog */}
      <Dialog
        open={Boolean(previewExamId)}
        onOpenChange={(open) => {
          if (!open) setPreviewExamId(null)
        }}
      >
        <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col overflow-hidden p-0">
          <DialogHeader className="border-b border-border/60 px-6 py-4">
            <DialogTitle className="pr-8 text-lg font-extrabold">
              {detailQuery.data?.exam.title ?? "Archived Exam Solutions"}
            </DialogTitle>
            <DialogDescription>
              Immutable question snapshot &amp; explanations — practice attempts
              stay separate from live exam rankings.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {detailQuery.isLoading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : detailQuery.isError || !detailQuery.data ? (
              <p className="text-sm text-destructive">
                Unable to load archived exam details.
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                {/* User Past Attempts Summary */}
                {detailQuery.data.userAttempts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      Your Attempts
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {detailQuery.data.userAttempts.slice(0, 4).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-col">
                            <span className="font-bold text-foreground">
                              Attempt #{att.attemptNumber} ·{" "}
                              {att.isArchivePractice ? "Practice" : "Ranked"}
                            </span>
                            <span className="text-muted-foreground">
                              {att.totalCorrect}✓ · {att.totalWrong}✗ ·{" "}
                              {att.totalSkipped} skipped
                            </span>
                          </div>
                          <Badge variant="secondary" className="font-bold">
                            {formatCenti(att.finalScoreCenti)} pts
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Solutions List */}
                {detailQuery.data.solutionsLocked ? (
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
                    <Lock className="size-5 shrink-0 text-primary" />
                    <p className="text-muted-foreground">
                      {detailQuery.data.solutionsLockReason}
                    </p>
                  </div>
                ) : detailQuery.data.questions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No question snapshots available for this archived exam yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-foreground">
                        Answer Key &amp; Explanations (
                        {detailQuery.data.questions.length})
                      </h3>
                      <Button asChild size="sm" className="rounded-full">
                        <Link href={`/exams/${detailQuery.data.exam.id}`}>
                          <Sparkles
                            className="size-3.5"
                            data-icon="inline-start"
                          />
                          Practice Now
                        </Link>
                      </Button>
                    </div>
                    {detailQuery.data.questions.map((q) => (
                      <div
                        key={q.questionId}
                        className="flex flex-col gap-2.5 rounded-xl border border-border/60 bg-card p-4"
                      >
                        <div className="text-sm font-bold text-foreground leading-relaxed wrap-anywhere text-pretty">
                          <span className="mr-1.5 text-primary">
                            Q{q.position}.
                          </span>
                          <SafeRichText content={q.statement} as="span" />
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {q.options.map((opt) => (
                            <div
                              key={opt.optionKey}
                              className={cn(
                                "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs sm:text-sm",
                                opt.isCorrect
                                  ? "border-success/40 bg-success-subtle font-semibold text-success"
                                  : "border-border/60 bg-background text-foreground/80"
                              )}
                            >
                              <span className="font-bold">
                                {opt.optionKey}.
                              </span>
                              <span>{opt.label}</span>
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <div className="rounded-lg bg-accent/45 px-3.5 py-2.5 text-xs leading-relaxed text-foreground/85 sm:text-sm">
                            <span className="font-bold text-primary">
                              Explanation:{" "}
                            </span>
                            <SafeRichText content={q.explanation} as="span" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
