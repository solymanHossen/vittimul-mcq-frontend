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
  Search,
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
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { SafeRichText } from "@/components/ui/safe-rich-text"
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
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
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
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-3.5">
      {/* Compact Header */}
      <header className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs sm:size-11">
          <Archive className="size-5" strokeWidth={2.2} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
              Exam Archive
            </h1>
            <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
              Practice Vault
            </Badge>
          </div>
          <p className="mt-0.5 text-xs font-bold text-muted-foreground sm:text-sm">
            Practice past model tests, review immutable answer explanations, and
            track your personal best without affecting live rankings.
          </p>
        </div>
      </header>

      {/* Compact Top Metrics */}
      <section
        aria-label="Archive summary metrics"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        <StatCard
          label="Archived Exams"
          value={facets.totalArchived}
          tone="primary"
          icon={<Archive aria-hidden="true" />}
        />
        <StatCard
          label="Attempted by You"
          value={facets.attemptedByUser}
          tone="success"
          icon={<CheckCircle2 aria-hidden="true" />}
        />
        <StatCard
          label="Saved Bookmarks"
          value={facets.bookmarkedByUser}
          tone="warning"
          icon={<BookmarkCheck aria-hidden="true" />}
        />
      </section>

      {/* Search, Quick Status Controls & Facet Filters */}
      <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
        <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <InputGroup className="h-10 flex-1 rounded-md border-border bg-background shadow-2xs">
              <InputGroupAddon align="inline-start" className="pl-3">
                <Search className="text-muted-foreground" aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search archived exams in English or বাংলা..."
                aria-label="Search archived exams"
                className="h-full text-sm font-semibold"
              />
              {searchInput && (
                <InputGroupAddon align="inline-end" className="pr-1">
                  <InputGroupButton
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Clear search"
                    onClick={() => setSearchInput("")}
                  >
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <div className="flex items-center gap-2">
              <Select
                value={sort}
                onValueChange={(value) => setSort(value as ArchiveSortOption)}
              >
                <SelectTrigger
                  aria-label="Sort archived exams"
                  className="h-10 w-full rounded-md border-border bg-background px-3 text-sm font-bold text-foreground sm:w-44"
                >
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {SORT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-3 font-bold sm:hidden"
                aria-expanded={showFiltersMobile}
                onClick={() => setShowFiltersMobile((v) => !v)}
              >
                <SlidersHorizontal
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Filters
              </Button>
            </div>
          </div>

          {/* Quick Status & Saved Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                type="single"
                value={bookmarkedOnly ? "" : attemptStatus}
                onValueChange={(value) => {
                  if (!value) return
                  setAttemptStatus(value as ArchiveAttemptFilter)
                  setBookmarkedOnly(false)
                }}
                aria-label="Filter by attempt status"
                className="inline-flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/50 p-1"
              >
                {(
                  [
                    { value: "ALL", label: "All Exams" },
                    { value: "UNATTEMPTED", label: "Unattempted" },
                    { value: "ATTEMPTED", label: "Attempted" },
                  ] as const
                ).map((pill) => (
                  <ToggleGroupItem
                    key={pill.value}
                    value={pill.value}
                    size="sm"
                    className="h-8 rounded-sm px-2.5 text-xs font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                  >
                    {pill.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Button
                type="button"
                size="sm"
                variant={bookmarkedOnly ? "default" : "outline"}
                aria-pressed={bookmarkedOnly}
                className="h-10 rounded-md px-3 text-xs font-extrabold sm:text-sm"
                onClick={() => setBookmarkedOnly((prev) => !prev)}
              >
                <Bookmark data-icon="inline-start" aria-hidden="true" />
                Saved ({facets.bookmarkedByUser})
              </Button>
            </div>
          </div>

          {/* Multi-Facet Dropdowns */}
          <div
            className={cn(
              "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5",
              showFiltersMobile ? "grid" : "hidden sm:grid"
            )}
          >
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger
                aria-label="Filter by category"
                className="h-9 w-full rounded-md border-border bg-background px-3 text-xs font-bold text-foreground sm:text-sm"
              >
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All Categories</SelectItem>
                  {facets.categories.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name} ({c.count})
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={subjectId || "ALL"}
              onValueChange={(v) => setSubjectId(v === "ALL" ? "" : v)}
            >
              <SelectTrigger
                aria-label="Filter by subject"
                className="h-9 w-full rounded-md border-border bg-background px-3 text-xs font-bold text-foreground sm:text-sm"
              >
                <SelectValue placeholder="All Subjects" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All Subjects</SelectItem>
                  {facets.subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({s.count})
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={year || "ALL"}
              onValueChange={(v) => setYear(v === "ALL" ? "" : v)}
            >
              <SelectTrigger
                aria-label="Filter by year"
                className="h-9 w-full rounded-md border-border bg-background px-3 text-xs font-bold text-foreground sm:text-sm"
              >
                <SelectValue placeholder="All Years" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All Years</SelectItem>
                  {facets.years.map((y) => (
                    <SelectItem key={y.year} value={String(y.year)}>
                      {y.year} ({y.count})
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={examType || "ALL"}
              onValueChange={(v) => setExamType(v === "ALL" ? "" : v)}
            >
              <SelectTrigger
                aria-label="Filter by exam type"
                className="h-9 w-full rounded-md border-border bg-background px-3 text-xs font-bold text-foreground sm:text-sm"
              >
                <SelectValue placeholder="All Exam Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All Exam Types</SelectItem>
                  <SelectItem value="LIVE_MODEL_TEST">
                    Live Model Test
                  </SelectItem>
                  <SelectItem value="PRACTICE">Practice Test</SelectItem>
                  <SelectItem value="MICRO_DRILL">Micro Drill</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={difficulty || "ALL"}
              onValueChange={(v) => setDifficulty(v === "ALL" ? "" : v)}
            >
              <SelectTrigger
                aria-label="Filter by difficulty"
                className="h-9 w-full rounded-md border-border bg-background px-3 text-xs font-bold text-foreground sm:text-sm"
              >
                <SelectValue placeholder="All Difficulties" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All Difficulties</SelectItem>
                  <SelectItem value="1">Easy</SelectItem>
                  <SelectItem value="2">Medium</SelectItem>
                  <SelectItem value="3">Hard</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {/* Removable Active Filter Chips */}
          {activeChips.length > 0 && (
            <>
              <Separator />
              <div className="flex flex-wrap items-center gap-1.5">
                {activeChips.map((chip) => (
                  <Badge
                    key={chip.key}
                    className="gap-1 rounded-sm border border-primary/20 bg-accent py-0.5 pr-1 pl-2 text-xs font-bold text-accent-text"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={chip.onClear}
                      aria-label={`Remove ${chip.label}`}
                      className="rounded-sm p-0.5 transition-colors hover:bg-background/70"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </Badge>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-7 rounded-md px-2 text-xs font-extrabold text-accent-text"
                  onClick={resetAllFilters}
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Reset all
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Archive Results Grid */}
      {archiveQuery.isLoading ? (
        <div
          className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          role="status"
          aria-label="Loading archived exams"
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className="h-56 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : archiveQuery.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-bold">
              Could not load archived exams right now.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="rounded-md font-extrabold"
              onClick={() => void archiveQuery.refetch()}
            >
              Try Again
            </Button>
          </AlertDescription>
        </Alert>
      ) : displayedItems.length === 0 ? (
        <EmptyState
          icon={<Archive aria-hidden="true" />}
          title="No archived exams match your filters"
          description="Try clearing one or more filters or broadening your search query."
          action={
            activeChips.length > 0 ? (
              <Button
                type="button"
                size="sm"
                className="rounded-md font-extrabold"
                onClick={resetAllFilters}
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {displayedItems.map((item) => {
              const hasInProgress = Boolean(item.userState.inProgressAttemptId)
              return (
                <Card
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40"
                >
                  <CardHeader className="flex flex-col gap-2 px-3.5 sm:px-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                          {item.categoryName}
                        </Badge>
                        {item.archiveYear && (
                          <Badge
                            variant="outline"
                            className="gap-1 rounded-sm border-border bg-background px-2 py-0.5 text-xs font-extrabold text-foreground tabular-nums"
                          >
                            <Calendar className="size-3" aria-hidden="true" />
                            {item.archiveYear}
                          </Badge>
                        )}
                        {item.userState.isBookmarked && (
                          <Badge className="rounded-sm border border-warning/30 bg-warning-subtle px-2 py-0.5 text-xs font-extrabold text-warning">
                            Bookmarked
                          </Badge>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant={
                          item.userState.isBookmarked
                            ? "outline-primary"
                            : "outline"
                        }
                        size="icon-xs"
                        aria-label={
                          item.userState.isBookmarked
                            ? `Remove ${item.title} from bookmarks`
                            : `Bookmark ${item.title}`
                        }
                        aria-pressed={item.userState.isBookmarked}
                        disabled={bookmarkBusyId === item.id}
                        onClick={() => void handleToggleBookmark(item)}
                        className={cn(
                          "shrink-0 rounded-md",
                          item.userState.isBookmarked
                            ? "border-warning/35 bg-warning-subtle text-warning hover:border-warning/55 hover:bg-warning-subtle hover:text-warning"
                            : "border-border bg-surface-elevated text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground"
                        )}
                      >
                        {item.userState.isBookmarked ? (
                          <BookmarkCheck aria-hidden="true" />
                        ) : (
                          <Bookmark aria-hidden="true" />
                        )}
                      </Button>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <CardTitle className="line-clamp-2 font-display text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                        {item.title}
                      </CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold text-muted-foreground">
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

                  <CardContent className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 sm:px-4">
                    <div className="flex flex-col gap-2">
                      {/* Status & Personal Progress Badges */}
                      {(item.userState.attempted ||
                        item.userState.bestScoreCenti !== null ||
                        item.hasSolutions) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.userState.attempted && (
                            <Badge className="gap-1 rounded-sm border border-success/30 bg-success-subtle px-2 py-0.5 text-xs font-extrabold text-success tabular-nums">
                              <CheckCircle2
                                className="size-3"
                                aria-hidden="true"
                              />
                              Attempted ({item.userState.attemptCount}x)
                            </Badge>
                          )}
                          {item.userState.bestScoreCenti !== null && (
                            <Badge className="gap-1 rounded-sm border border-primary/25 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                              <Award className="size-3" aria-hidden="true" />
                              Best: {formatCenti(item.userState.bestScoreCenti)}
                            </Badge>
                          )}
                          {item.hasSolutions && (
                            <Badge
                              variant="outline"
                              className="gap-1 rounded-sm border-border bg-muted/40 px-2 py-0.5 text-xs font-bold text-foreground"
                            >
                              <BookOpen
                                className="size-3"
                                aria-hidden="true"
                              />
                              Solutions
                            </Badge>
                          )}
                        </div>
                      )}

                      {/* Scannable Metadata Grid */}
                      <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/35 px-3 py-2 text-xs tabular-nums">
                        <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                          <FileText
                            className="size-3.5 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-extrabold text-foreground">
                              {item.questionCount}
                            </strong>{" "}
                            MCQs
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                          <Clock
                            className="size-3.5 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-extrabold text-foreground">
                              {item.durationMin}
                            </strong>{" "}
                            min
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                          <Users
                            className="size-3.5 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-extrabold text-foreground">
                              {item.totalAttempts}
                            </strong>{" "}
                            attempts
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                          <Trophy
                            className="size-3.5 shrink-0 text-warning"
                            aria-hidden="true"
                          />
                          <span>
                            Top:{" "}
                            <strong className="font-extrabold text-foreground">
                              {formatCenti(item.topScoreCenti)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="mt-auto flex items-center gap-2 pt-0.5">
                      <Button
                        asChild
                        size="sm"
                        className="h-9 flex-1 rounded-md text-xs font-extrabold sm:text-sm"
                      >
                        <Link href={`/exams/${item.id}`}>
                          {hasInProgress ? (
                            <>
                              <Play
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Resume
                            </>
                          ) : item.userState.attempted ? (
                            <>
                              <RotateCcw
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Retake Practice
                            </>
                          ) : (
                            <>
                              <Play
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Start Practice
                            </>
                          )}
                        </Link>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-md px-3 text-xs font-bold sm:text-sm"
                        onClick={() => setPreviewExamId(item.id)}
                      >
                        <BookOpen
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        Solutions
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Cursor Pagination Footer */}
          {hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 min-w-52 rounded-md font-extrabold"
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
        <DialogContent className="flex max-h-svh max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-surface-elevated p-0">
          <DialogHeader className="border-b border-border px-4 py-3.5">
            <DialogTitle className="pr-8 font-display text-lg font-extrabold tracking-tight text-foreground">
              {detailQuery.data?.exam.title ?? "Archived Exam Solutions"}
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-muted-foreground sm:text-sm">
              Immutable question snapshot &amp; explanations — practice attempts
              stay separate from live exam rankings.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-4 py-3.5">
            {detailQuery.isLoading ? (
              <div className="flex flex-col gap-2.5" role="status">
                <Skeleton className="h-24 w-full rounded-md" />
                <Skeleton className="h-24 w-full rounded-md" />
              </div>
            ) : detailQuery.isError || !detailQuery.data ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="font-bold">
                  Unable to load archived exam details.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="flex flex-col gap-4">
                {/* User Past Attempts Summary */}
                {detailQuery.data.userAttempts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-sm font-extrabold text-foreground">
                      Your Attempts
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {detailQuery.data.userAttempts.slice(0, 4).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-2 text-xs"
                        >
                          <div className="flex flex-col">
                            <span className="font-extrabold text-foreground">
                              Attempt #{att.attemptNumber} ·{" "}
                              {att.isArchivePractice ? "Practice" : "Ranked"}
                            </span>
                            <span className="font-bold text-muted-foreground tabular-nums">
                              {att.totalCorrect}✓ · {att.totalWrong}✗ ·{" "}
                              {att.totalSkipped} skipped
                            </span>
                          </div>
                          <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                            {formatCenti(att.finalScoreCenti)} pts
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Solutions List */}
                {detailQuery.data.solutionsLocked ? (
                  <Alert className="border-warning/35 bg-warning-subtle/60 text-foreground">
                    <Lock className="size-4 text-warning" aria-hidden="true" />
                    <AlertDescription className="font-bold text-foreground">
                      {detailQuery.data.solutionsLockReason}
                    </AlertDescription>
                  </Alert>
                ) : detailQuery.data.questions.length === 0 ? (
                  <p className="text-sm font-semibold text-muted-foreground">
                    No question snapshots available for this archived exam yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-extrabold text-foreground">
                        Answer Key &amp; Explanations (
                        {detailQuery.data.questions.length})
                      </h3>
                      <Button
                        asChild
                        size="xs"
                        className="h-8 rounded-md px-3 font-extrabold"
                      >
                        <Link href={`/exams/${detailQuery.data.exam.id}`}>
                          <Sparkles
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Practice Now
                        </Link>
                      </Button>
                    </div>
                    {detailQuery.data.questions.map((q) => (
                      <div
                        key={q.questionId}
                        className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs"
                      >
                        <div className="text-sm leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground">
                          <span className="mr-1.5 text-accent-text tabular-nums">
                            Q{q.position}.
                          </span>
                          <SafeRichText content={q.statement} as="span" />
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {q.options.map((opt) => (
                            <div
                              key={opt.optionKey}
                              className={cn(
                                "flex items-center gap-2 rounded-md border px-3 py-2 text-xs sm:text-sm",
                                opt.isCorrect
                                  ? "border-success/45 bg-success-subtle font-bold text-success"
                                  : "border-border bg-muted/35 font-medium text-foreground"
                              )}
                            >
                              <span className="font-mono text-xs font-extrabold">
                                {opt.optionKey}.
                              </span>
                              <span className="leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <div className="rounded-md border border-primary/20 bg-accent/45 px-3 py-2.5 text-xs leading-relaxed text-pretty wrap-anywhere text-foreground sm:text-sm">
                            <span className="font-extrabold text-accent-text">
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
