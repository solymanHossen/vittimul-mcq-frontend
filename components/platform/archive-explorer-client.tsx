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
  CheckCircle2,
  Clock,
  FileText,
  FilterX,
  Lock,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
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
  const [filtersOpen, setFiltersOpen] = useState(false)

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

  const activeFacetCount = [
    category !== "ALL",
    Boolean(subjectId),
    Boolean(year),
    Boolean(examType),
    Boolean(difficulty),
  ].filter(Boolean).length

  const statusTabValue = bookmarkedOnly ? "SAVED" : attemptStatus

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Exam Archive</h1>

      {/* Minimal Unified Filter & Search Toolbar */}
      <section
        aria-label="Filter archived exams"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Quick Status Segment */}
          <ToggleGroup
            type="single"
            value={statusTabValue}
            onValueChange={(value) => {
              if (!value) return
              if (value === "SAVED") {
                setBookmarkedOnly(true)
                setAttemptStatus("ALL")
              } else {
                setBookmarkedOnly(false)
                setAttemptStatus(value as ArchiveAttemptFilter)
              }
            }}
            aria-label="Filter by archive status"
            className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/50 p-1"
          >
            <ToggleGroupItem
              value="ALL"
              size="sm"
              className="h-9 gap-1.5 rounded-md px-3.5 text-sm font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              <span>All</span>
              <span className="text-xs font-bold opacity-75 tabular-nums">
                {facets.totalArchived}
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem
              value="UNATTEMPTED"
              size="sm"
              className="h-9 rounded-md px-3.5 text-sm font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              Unattempted
            </ToggleGroupItem>
            <ToggleGroupItem
              value="ATTEMPTED"
              size="sm"
              className="h-9 gap-1.5 rounded-md px-3.5 text-sm font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              <span>Attempted</span>
              {facets.attemptedByUser > 0 && (
                <span className="text-xs font-bold opacity-75 tabular-nums">
                  {facets.attemptedByUser}
                </span>
              )}
            </ToggleGroupItem>
            <ToggleGroupItem
              value="SAVED"
              size="sm"
              className="h-9 gap-1.5 rounded-md px-3.5 text-sm font-extrabold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              <Bookmark className="size-3.5" aria-hidden="true" />
              <span>Saved</span>
              {facets.bookmarkedByUser > 0 && (
                <span className="text-xs font-bold opacity-75 tabular-nums">
                  {facets.bookmarkedByUser}
                </span>
              )}
            </ToggleGroupItem>
          </ToggleGroup>

          {/* Search + Filters Popover + Sort */}
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
            <InputGroup className="h-11 flex-1 rounded-md border-border bg-surface-elevated shadow-2xs">
              <InputGroupAddon align="inline-start" className="pl-3.5">
                <Search className="text-muted-foreground" aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search archived exams in English or বাংলা..."
                aria-label="Search archived exams"
                className="h-full text-sm font-semibold sm:text-base"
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
              <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant={activeFacetCount > 0 ? "outline-primary" : "outline"}
                    size="sm"
                    className="h-11 gap-2 rounded-md border-border bg-surface-elevated px-3.5 text-sm font-extrabold shadow-2xs"
                  >
                    <SlidersHorizontal
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    <span>Filters</span>
                    {activeFacetCount > 0 && (
                      <Badge className="rounded-sm bg-primary px-1.5 py-0 text-xs font-extrabold text-primary-foreground tabular-nums">
                        {activeFacetCount}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-84 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-4 shadow-lg sm:w-96"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-display text-base font-extrabold text-foreground">
                      Filter Archive
                    </span>
                    {activeFacetCount > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="h-7 rounded-md px-2 text-xs font-extrabold text-accent-text"
                        onClick={() => {
                          setCategory("ALL")
                          setSubjectId("")
                          setYear("")
                          setExamType("")
                          setDifficulty("")
                        }}
                      >
                        Clear all
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                        Category
                      </span>
                      <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger
                          aria-label="Filter by category"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                        Subject
                      </span>
                      <Select
                        value={subjectId || "ALL"}
                        onValueChange={(v) =>
                          setSubjectId(v === "ALL" ? "" : v)
                        }
                      >
                        <SelectTrigger
                          aria-label="Filter by subject"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                          Year
                        </span>
                        <Select
                          value={year || "ALL"}
                          onValueChange={(v) => setYear(v === "ALL" ? "" : v)}
                        >
                          <SelectTrigger
                            aria-label="Filter by year"
                            className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                          Difficulty
                        </span>
                        <Select
                          value={difficulty || "ALL"}
                          onValueChange={(v) =>
                            setDifficulty(v === "ALL" ? "" : v)
                          }
                        >
                          <SelectTrigger
                            aria-label="Filter by difficulty"
                            className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                          >
                            <SelectValue placeholder="All Levels" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">All Levels</SelectItem>
                              <SelectItem value="1">Easy</SelectItem>
                              <SelectItem value="2">Medium</SelectItem>
                              <SelectItem value="3">Hard</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                        Exam Type
                      </span>
                      <Select
                        value={examType || "ALL"}
                        onValueChange={(v) => setExamType(v === "ALL" ? "" : v)}
                      >
                        <SelectTrigger
                          aria-label="Filter by exam type"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Exam Types" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Exam Types</SelectItem>
                            <SelectItem value="LIVE_MODEL_TEST">
                              Live Model Test
                            </SelectItem>
                            <SelectItem value="PRACTICE">
                              Practice Test
                            </SelectItem>
                            <SelectItem value="MICRO_DRILL">
                              Micro Drill
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>

              <Select
                value={sort}
                onValueChange={(value) => setSort(value as ArchiveSortOption)}
              >
                <SelectTrigger
                  aria-label="Sort archived exams"
                  className="h-11 w-44 rounded-md border-border bg-surface-elevated px-3.5 text-sm font-extrabold text-foreground shadow-2xs"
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
            </div>
          </div>
        </div>

        {/* Removable Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <Badge
                key={chip.key}
                className="gap-1.5 rounded-sm border border-primary/20 bg-accent py-1 pr-1.5 pl-2.5 text-xs font-extrabold text-accent-text sm:text-sm"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onClear}
                  aria-label={`Remove ${chip.label}`}
                  className="rounded-sm p-0.5 transition-colors hover:bg-background/70"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </Badge>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-8 rounded-md px-2.5 text-xs font-extrabold text-accent-text sm:text-sm"
              onClick={resetAllFilters}
            >
              <FilterX data-icon="inline-start" aria-hidden="true" />
              Reset all
            </Button>
          </div>
        )}
      </section>

      {/* Archive Results Grid */}
      {archiveQuery.isLoading ? (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          role="status"
          aria-label="Loading archived exams"
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className="h-64 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : archiveQuery.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-sm font-bold">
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {displayedItems.map((item) => {
              const hasInProgress = Boolean(item.userState.inProgressAttemptId)
              const contextParts = [
                item.archiveSession,
                item.subjectName,
              ].filter(Boolean)
              const subtitleText =
                contextParts.length > 0
                  ? contextParts.join(" · ")
                  : (EXAM_TYPE_LABELS[item.type] ?? item.type)

              return (
                <article
                  key={item.id}
                  className="flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-xs sm:p-6"
                >
                  {/* Top Meta + Title */}
                  <div className="flex flex-col gap-3">
                    <div className="flex w-full items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Badge className="rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text sm:text-sm">
                          {item.categoryName}
                        </Badge>
                        {item.archiveYear && (
                          <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
                            {item.archiveYear}
                          </span>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={
                          item.userState.isBookmarked
                            ? `Remove ${item.title} from bookmarks`
                            : `Bookmark ${item.title}`
                        }
                        aria-pressed={item.userState.isBookmarked}
                        disabled={bookmarkBusyId === item.id}
                        onClick={() => void handleToggleBookmark(item)}
                        className={cn(
                          "size-9 shrink-0 rounded-md",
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

                    <div className="flex flex-col gap-1.5">
                      <h2 className="line-clamp-2 font-display text-xl leading-snug font-extrabold tracking-tight wrap-anywhere text-pretty text-foreground sm:text-2xl">
                        {item.title}
                      </h2>
                      <p className="truncate text-sm font-semibold text-muted-foreground sm:text-base">
                        {subtitleText}
                      </p>
                    </div>

                    {/* Personal Progress Pill (only shown when attempted) */}
                    {(item.userState.attempted ||
                      item.userState.bestScoreCenti !== null) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {item.userState.attempted && (
                          <Badge className="gap-1.5 rounded-sm border border-success/30 bg-success-subtle px-2.5 py-0.5 text-xs font-extrabold text-success tabular-nums sm:text-sm">
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Attempted ({item.userState.attemptCount}x)
                          </Badge>
                        )}
                        {item.userState.bestScoreCenti !== null && (
                          <Badge className="gap-1.5 rounded-sm border border-primary/25 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text tabular-nums sm:text-sm">
                            <Award className="size-3.5" aria-hidden="true" />
                            Best {formatCenti(item.userState.bestScoreCenti)}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean Borderless Metadata + Actions */}
                  <div className="mt-auto flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border/75 pt-4 text-sm tabular-nums sm:text-base">
                      <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                        <FileText
                          className="size-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-extrabold text-foreground">
                            {item.questionCount}
                          </strong>{" "}
                          MCQs
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                        <Clock
                          className="size-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-extrabold text-foreground">
                            {item.durationMin}
                          </strong>{" "}
                          min
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                        <Users
                          className="size-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-extrabold text-foreground">
                            {item.totalAttempts.toLocaleString()}
                          </strong>{" "}
                          attempts
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                        <Trophy
                          className="size-4 shrink-0 text-warning"
                          aria-hidden="true"
                        />
                        <span>
                          Top{" "}
                          <strong className="font-extrabold text-foreground">
                            {formatCenti(item.topScoreCenti)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <Button
                        asChild
                        size="sm"
                        className="h-11 flex-1 rounded-md text-sm font-extrabold sm:text-base"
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
                        className="h-11 rounded-md px-4 text-sm font-extrabold sm:text-base"
                        onClick={() => setPreviewExamId(item.id)}
                      >
                        <BookOpen
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        Solutions
                      </Button>
                    </div>
                  </div>
                </article>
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
                className="h-11 min-w-56 rounded-md text-sm font-extrabold sm:text-base"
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
          <DialogHeader className="border-b border-border px-5 py-4">
            <DialogTitle className="pr-8 font-display text-xl font-extrabold tracking-tight text-foreground">
              {detailQuery.data?.exam.title ?? "Archived Exam Solutions"}
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold text-muted-foreground">
              Immutable question snapshot &amp; explanations — practice attempts
              stay separate from live exam rankings.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {detailQuery.isLoading ? (
              <div className="flex flex-col gap-3" role="status">
                <Skeleton className="h-24 w-full rounded-md" />
                <Skeleton className="h-24 w-full rounded-md" />
              </div>
            ) : detailQuery.isError || !detailQuery.data ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="text-sm font-bold">
                  Unable to load archived exam details.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="flex flex-col gap-4">
                {/* User Past Attempts Summary */}
                {detailQuery.data.userAttempts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-base font-extrabold text-foreground">
                      Your Attempts
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {detailQuery.data.userAttempts.slice(0, 4).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3.5 py-2.5 text-sm"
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
                          <Badge className="rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-sm font-extrabold text-accent-text tabular-nums">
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
                    <AlertDescription className="text-sm font-bold text-foreground">
                      {detailQuery.data.solutionsLockReason}
                    </AlertDescription>
                  </Alert>
                ) : detailQuery.data.questions.length === 0 ? (
                  <p className="text-base font-semibold text-muted-foreground">
                    No question snapshots available for this archived exam yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-foreground">
                        Answer Key &amp; Explanations (
                        {detailQuery.data.questions.length})
                      </h3>
                      <Button
                        asChild
                        size="sm"
                        className="h-9 rounded-md px-3.5 text-sm font-extrabold"
                      >
                        <Link href={`/exams/${detailQuery.data.exam.id}`}>
                          <Play data-icon="inline-start" aria-hidden="true" />
                          Practice Now
                        </Link>
                      </Button>
                    </div>
                    {detailQuery.data.questions.map((q) => (
                      <div
                        key={q.questionId}
                        className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs"
                      >
                        <div className="text-base leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground">
                          <span className="mr-1.5 text-accent-text tabular-nums">
                            Q{q.position}.
                          </span>
                          <SafeRichText content={q.statement} as="span" />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt) => (
                            <div
                              key={opt.optionKey}
                              className={cn(
                                "flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-sm sm:text-base",
                                opt.isCorrect
                                  ? "border-success/45 bg-success-subtle font-extrabold text-success"
                                  : "border-border bg-muted/35 font-semibold text-foreground"
                              )}
                            >
                              <span className="font-mono text-sm font-extrabold">
                                {opt.optionKey}.
                              </span>
                              <span className="leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <div className="rounded-md border border-primary/20 bg-accent/45 px-3.5 py-3 text-sm leading-relaxed text-pretty wrap-anywhere text-foreground sm:text-base">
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
