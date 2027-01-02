"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Archive,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  FilterX,
  Lock,
  Play,
  RotateCcw,
  X,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type {
  ArchiveAttemptFilter,
  ArchiveFacets,
  ArchiveSortOption,
  ArchivedExamItem,
  QuestionOption,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CategoryBadge } from "@/components/ui/category-badge"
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
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import {
  FilterField,
  UnifiedFilterBar,
} from "@/components/ui/filter-toolbar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AskAiQuestionButton,
  PlayQuestionAudioButton,
  QuestionAnalyticsButton,
  ReadingComfortPopover,
  ReportQuestionButton,
} from "@/components/platform/question-tools"
import {
  AudioStudyPlayer,
  type AudioQuestionItem,
} from "@/components/platform/audio-study-player"
import {
  formatOptionKeyLabel,
  formatQuestionNumber,
  readingFontClass,
  readingSurfaceClass,
} from "@/lib/bangla"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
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
  const [category, setCategory] = useState(
    searchParams.get("category") ?? "ALL"
  )
  const [subjectId, setSubjectId] = useState(
    searchParams.get("subjectId") ?? ""
  )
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
  const [checkedOverride, setCheckedOverride] = useState<
    Record<string, boolean>
  >({})
  const [audioQueue, setAudioQueue] = useState<AudioQuestionItem[] | null>(null)
  const [audioStartIndex, setAudioStartIndex] = useState(0)
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)
  const readingTheme = useWorkspaceStore((s) => s.readingTheme)
  const readingFontScale = useWorkspaceStore((s) => s.readingFontScale)

  const readStatusQuery = useQuery({
    queryKey: queryKeys.readStatus.type("EXAM"),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ checkedIds: string[] }>(
        "/read-status?entityType=EXAM",
        { signal }
      )
      return res.data.checkedIds ?? []
    },
  })

  const checkedExamIds = useMemo(() => {
    const set = new Set<string>(readStatusQuery.data ?? [])
    for (const [id, val] of Object.entries(checkedOverride)) {
      if (val) set.add(id)
      else set.delete(id)
    }
    return set
  }, [readStatusQuery.data, checkedOverride])

  const toggleExamChecked = async (examId: string, nextChecked: boolean) => {
    const prevVal = checkedExamIds.has(examId)
    setCheckedOverride((prev) => ({ ...prev, [examId]: nextChecked }))
    try {
      await api.post("/read-status", {
        entityType: "EXAM",
        entityId: examId,
        checked: nextChecked,
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.readStatus.type("EXAM"),
      })
    } catch {
      setCheckedOverride((prev) => ({ ...prev, [examId]: prevVal }))
      toast.error("রিড স্ট্যাটাস আপডেট করা যায়নি।")
    }
  }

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

  const activeChips: Array<{
    key: string
    label: string
    onClear: () => void
  }> = []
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

  const quickCategories = useMemo(
    () => facets.categories.slice(0, 3),
    [facets.categories]
  )

  const loadedAvgPct = useMemo(() => {
    const pcts: number[] = []
    for (const item of displayedItems) {
      if (!item.userState.attempted || item.userState.bestScoreCenti === null) {
        continue
      }
      const perCorrect =
        item.marksPerCorrectCenti > 0 ? item.marksPerCorrectCenti : 100
      const maxMarksCenti = item.questionCount * perCorrect
      if (maxMarksCenti <= 0) continue
      const pct = Math.max(
        0,
        Math.min(100, (item.userState.bestScoreCenti / maxMarksCenti) * 100)
      )
      pcts.push(pct)
    }
    if (pcts.length === 0) return null
    const avg = pcts.reduce((sum, v) => sum + v, 0) / pcts.length
    return avg > 0 ? avg : null
  }, [displayedItems])

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Exam Archive"
        subtitle={
          facets.totalArchived > 0
            ? `Browse ${facets.totalArchived.toLocaleString()} past exams with full merit lists and explanations.`
            : "Browse past exams with full merit lists and explanations."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {facets.totalArchived > 0 && (
              <Badge
                variant="accent"
                className="px-3 py-1 text-xs font-extrabold tabular-nums"
              >
                {facets.totalArchived.toLocaleString()}{" "}
                {facets.totalArchived === 1 ? "Paper" : "Papers"}
              </Badge>
            )}
            {loadedAvgPct !== null && (
              <Badge
                variant="success"
                className="px-3 py-1 text-xs font-extrabold tabular-nums"
              >
                Avg {loadedAvgPct.toFixed(1)}%
              </Badge>
            )}
          </div>
        }
      />

      {/* Unified Global Filter & Search Bar */}
      <UnifiedFilterBar
        aria-label="Filter archived exams"
        chips={activeChips}
        onResetAll={resetAllFilters}
        segments={{
          value: statusTabValue,
          onValueChange: (value) => {
            if (value === "SAVED") {
              setBookmarkedOnly(true)
              setAttemptStatus("ALL")
            } else {
              setBookmarkedOnly(false)
              setAttemptStatus(value as ArchiveAttemptFilter)
            }
          },
          ariaLabel: "Filter by archive status",
          options: [
            { value: "ALL", label: "All", count: facets.totalArchived },
            { value: "UNATTEMPTED", label: "Unattempted", shortLabel: "New" },
            {
              value: "ATTEMPTED",
              label: "Attempted",
              shortLabel: "Done",
              count:
                facets.attemptedByUser > 0 ? facets.attemptedByUser : undefined,
            },
            {
              value: "SAVED",
              label: "Saved",
              icon: <Bookmark className="size-3.5" aria-hidden="true" />,
              count:
                facets.bookmarkedByUser > 0
                  ? facets.bookmarkedByUser
                  : undefined,
            },
          ],
        }}
        search={{
          value: searchInput,
          onChange: setSearchInput,
          placeholder: "Search archived exams in English or বাংলা...",
          ariaLabel: "Search archived exams",
        }}
        desktopExtra={
          <Select
            value={sort}
            onValueChange={(value) => setSort(value as ArchiveSortOption)}
          >
            <SelectTrigger
              aria-label="Sort archived exams"
              className="h-10 w-44 rounded-full border-border/80 bg-surface-elevated px-3.5 text-sm font-bold text-foreground shadow-2xs"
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
        }
        filters={{
          open: filtersOpen,
          onOpenChange: setFiltersOpen,
          activeCount: activeFacetCount,
          title: "Filter Archive",
          mobileTitle: "Search & Filter Archive",
          mobileDescription:
            "Search archived exams or filter by category, subject, year, and sort order.",
          onClear: () => {
            setCategory("ALL")
            setSubjectId("")
            setYear("")
            setExamType("")
            setDifficulty("")
          },
          content: (
            <>
              <FilterField label="Category">
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger
                    aria-label="Filter by category"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>

              <FilterField label="Subject">
                <Select
                  value={subjectId || "ALL"}
                  onValueChange={(v) => setSubjectId(v === "ALL" ? "" : v)}
                >
                  <SelectTrigger
                    aria-label="Filter by subject"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>

              <div className="grid grid-cols-2 gap-2.5">
                <FilterField label="Year">
                  <Select
                    value={year || "ALL"}
                    onValueChange={(v) => setYear(v === "ALL" ? "" : v)}
                  >
                    <SelectTrigger
                      aria-label="Filter by year"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                </FilterField>

                <FilterField label="Difficulty">
                  <Select
                    value={difficulty || "ALL"}
                    onValueChange={(v) => setDifficulty(v === "ALL" ? "" : v)}
                  >
                    <SelectTrigger
                      aria-label="Filter by difficulty"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                </FilterField>
              </div>

              <FilterField label="Exam Type">
                <Select
                  value={examType || "ALL"}
                  onValueChange={(v) => setExamType(v === "ALL" ? "" : v)}
                >
                  <SelectTrigger
                    aria-label="Filter by exam type"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>
            </>
          ),
          mobileContent: (
            <>
              <FilterField label="Sort by">
                <Select
                  value={sort}
                  onValueChange={(value) => setSort(value as ArchiveSortOption)}
                >
                  <SelectTrigger
                    aria-label="Sort archived exams"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>

              <FilterField label="Category">
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger
                    aria-label="Filter by category"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>

              <FilterField label="Subject">
                <Select
                  value={subjectId || "ALL"}
                  onValueChange={(v) => setSubjectId(v === "ALL" ? "" : v)}
                >
                  <SelectTrigger
                    aria-label="Filter by subject"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>

              <div className="grid grid-cols-2 gap-2.5">
                <FilterField label="Year">
                  <Select
                    value={year || "ALL"}
                    onValueChange={(v) => setYear(v === "ALL" ? "" : v)}
                  >
                    <SelectTrigger
                      aria-label="Filter by year"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                </FilterField>

                <FilterField label="Difficulty">
                  <Select
                    value={difficulty || "ALL"}
                    onValueChange={(v) => setDifficulty(v === "ALL" ? "" : v)}
                  >
                    <SelectTrigger
                      aria-label="Filter by difficulty"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                </FilterField>
              </div>

              <FilterField label="Exam Type">
                <Select
                  value={examType || "ALL"}
                  onValueChange={(v) => setExamType(v === "ALL" ? "" : v)}
                >
                  <SelectTrigger
                    aria-label="Filter by exam type"
                    className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
              </FilterField>
            </>
          ),
        }}
      />

      {(quickCategories.length > 0 || year) && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Quick category and year filters"
        >
          <Button
            type="button"
            size="sm"
            variant={
              category === "ALL" && !year ? "outline-primary" : "outline"
            }
            onClick={() => {
              setCategory("ALL")
              setYear("")
            }}
            className={cn(
              "h-8 rounded-full px-3.5 text-xs font-bold",
              category === "ALL" && !year
                ? "border-primary/40 bg-accent text-accent-text hover:bg-accent"
                : "border-border bg-surface-elevated text-foreground hover:border-primary/35 hover:bg-muted/50"
            )}
          >
            {year ? `Year: ${year}` : "All Years"}
          </Button>
          {quickCategories.map((cat) => {
            const active = category === cat.code
            return (
              <Button
                key={cat.code}
                type="button"
                size="sm"
                variant={active ? "outline-primary" : "outline"}
                aria-pressed={active}
                onClick={() => setCategory(active ? "ALL" : cat.code)}
                className={cn(
                  "h-8 rounded-full px-3.5 text-xs font-bold",
                  active
                    ? "border-primary/40 bg-accent text-accent-text hover:bg-accent"
                    : "border-border bg-surface-elevated text-foreground hover:border-primary/35 hover:bg-muted/50"
                )}
              >
                {cat.name}
              </Button>
            )
          })}
        </div>
      )}

      {/* Archive Results Table */}
      {archiveQuery.isLoading ? (
        <div
          className={cn(CARD_SURFACE_CLASS, "overflow-hidden")}
          role="status"
          aria-label="Loading archived exams"
          aria-busy="true"
        >
          <div className="flex flex-col divide-y divide-border/50">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 px-6 py-4"
              >
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-56 rounded-full" />
                  <Skeleton className="h-3 w-36 rounded-full" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
                <Skeleton className="h-4 w-16 rounded-full" />
                <Skeleton className="h-4 w-24 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-9 w-28 rounded-[10px]" />
              </div>
            ))}
          </div>
        </div>
      ) : archiveQuery.isError ? (
        <Alert variant="destructive" role="alert" className="rounded-[20px]">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-sm font-bold">
              Could not load archived exams right now.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="font-bold"
              onClick={() => void archiveQuery.refetch()}
            >
              Try Again
            </Button>
          </AlertDescription>
        </Alert>
      ) : displayedItems.length === 0 ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed py-12")}
          icon={<Archive aria-hidden="true" />}
          title={
            activeChips.length > 0
              ? "No archived exams match your filters"
              : "No archived exams yet"
          }
          description={
            activeChips.length > 0
              ? "Try clearing one or more filters or broadening your search query."
              : "Concluded live exams and past model tests will appear here once archived."
          }
          action={
            activeChips.length > 0 ? (
              <Button type="button" size="sm" onClick={resetAllFilters}>
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={cn(CARD_SURFACE_CLASS, "overflow-hidden")}>
            <Table className="block md:table">
              <TableHeader className="sr-only md:not-sr-only md:table-header-group">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="min-w-[260px] pl-6">
                    Exam Paper
                  </TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Questions</TableHead>
                  <TableHead>Your Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-6 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="block md:table-row-group">
                {displayedItems.map((item) => {
                  const hasInProgress = Boolean(
                    item.userState.inProgressAttemptId
                  )
                  const isChecked = checkedExamIds.has(item.id)
                  const perCorrect =
                    item.marksPerCorrectCenti > 0
                      ? item.marksPerCorrectCenti
                      : 100
                  const maxMarksCenti = item.questionCount * perCorrect
                  const scorePct =
                    item.userState.bestScoreCenti !== null && maxMarksCenti > 0
                      ? Math.max(
                          0,
                          Math.min(
                            100,
                            (item.userState.bestScoreCenti / maxMarksCenti) *
                              100
                          )
                        )
                      : null
                  const contextParts = [
                    item.archiveSession,
                    item.subjectName,
                  ].filter(Boolean)
                  const subtitleText =
                    contextParts.length > 0
                      ? contextParts.join(", ")
                      : (EXAM_TYPE_LABELS[item.type] ?? item.type)

                  return (
                    <TableRow
                      key={item.id}
                      className="grid grid-cols-2 gap-3 p-4 md:table-row md:p-0"
                    >
                      <TableCell className="col-span-2 flex min-w-0 flex-col items-start gap-1 p-0 whitespace-normal md:table-cell md:min-w-[260px] md:px-4 md:py-4 md:pl-6">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={`/exams/${item.id}`}
                            className="font-display text-base leading-snug font-extrabold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:text-sm"
                          >
                            {item.title}
                          </Link>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground">
                            <span>{subtitleText}</span>
                            {item.archiveYear && (
                              <span className="tabular-nums">
                                {item.archiveYear}
                              </span>
                            )}
                            <span className="tabular-nums">
                              {item.durationMin} min
                            </span>
                            <span className="tabular-nums">
                              {item.totalAttempts.toLocaleString()} attempts
                            </span>
                            {item.supportsOmr !== false && (
                              <Badge variant="warning">OMR</Badge>
                            )}
                            <button
                              type="button"
                              aria-pressed={isChecked}
                              onClick={() =>
                                void toggleExamChecked(item.id, !isChecked)
                              }
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                                isChecked
                                  ? "border-primary/25 bg-accent text-accent-text"
                                  : "border-border bg-muted/45 text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {isChecked && (
                                <Check className="size-3" aria-hidden="true" />
                              )}
                              {isChecked ? "Checked" : "Unchecked"}
                            </button>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="flex min-w-0 flex-col items-start gap-1 p-0 whitespace-normal md:table-cell md:px-4 md:py-4 md:whitespace-nowrap">
                        <span className="text-xs font-semibold text-muted-foreground md:hidden">
                          Category
                        </span>
                        <CategoryBadge brandColor={item.categoryColor}>
                          {item.categoryName}
                        </CategoryBadge>
                      </TableCell>

                      <TableCell className="flex min-w-0 flex-col items-start gap-1 p-0 text-sm font-semibold whitespace-normal text-foreground tabular-nums md:table-cell md:px-4 md:py-4 md:whitespace-nowrap">
                        <span className="text-xs font-semibold text-muted-foreground md:hidden">
                          Questions
                        </span>
                        {item.questionCount} Qs
                      </TableCell>

                      <TableCell className="flex min-w-0 flex-col items-start gap-1 p-0 whitespace-normal tabular-nums md:table-cell md:px-4 md:py-4 md:whitespace-nowrap">
                        <span className="text-xs font-semibold text-muted-foreground md:hidden">
                          Your score
                        </span>
                        {item.userState.bestScoreCenti !== null ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="text-sm font-extrabold text-foreground">
                              {formatCenti(item.userState.bestScoreCenti)}
                              {maxMarksCenti > 0 && (
                                <span className="font-semibold text-muted-foreground">
                                  {" "}
                                  /{" "}
                                  {(maxMarksCenti / 100).toFixed(
                                    maxMarksCenti % 100 === 0 ? 0 : 2
                                  )}
                                </span>
                              )}
                            </span>
                            {scorePct !== null && (
                              <Progress
                                value={scorePct}
                                label={`${item.title} score percentage`}
                                className="h-1 w-24"
                                indicatorClassName={
                                  scorePct >= 60 ? "bg-success" : "bg-primary"
                                }
                              />
                            )}
                            <span className="text-[11px] font-medium text-muted-foreground">
                              Top {formatCenti(item.topScoreCenti)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-muted-foreground">
                              Not attempted
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground">
                              Top {formatCenti(item.topScoreCenti)}
                            </span>
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="flex min-w-0 flex-col items-start gap-1 p-0 whitespace-normal md:table-cell md:px-4 md:py-4 md:whitespace-nowrap">
                        <span className="text-xs font-semibold text-muted-foreground md:hidden">
                          Status
                        </span>
                        {hasInProgress ? (
                          <Badge variant="accent">In Progress</Badge>
                        ) : item.userState.attempted ? (
                          <div className="flex items-center gap-1.5">
                            <Badge variant="success">Completed</Badge>
                            {item.userState.attemptCount > 1 && (
                              <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                                {item.userState.attemptCount}x
                              </span>
                            )}
                          </div>
                        ) : (
                          <Badge variant="secondary">New</Badge>
                        )}
                      </TableCell>

                      <TableCell className="col-span-2 flex min-w-0 flex-col items-start gap-1 p-0 whitespace-normal md:table-cell md:px-4 md:py-4 md:pr-6 md:text-right md:whitespace-nowrap">
                        <div className="flex w-full flex-wrap items-center justify-start gap-2 md:w-auto md:flex-nowrap md:justify-end">
                          <SaveToPreparationButton
                            item={{ kind: "EXAM", examId: item.id }}
                            title={item.title}
                          />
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
                              item.userState.isBookmarked
                                ? "border-warning/35 bg-warning-subtle text-warning hover:border-warning/55 hover:bg-warning-subtle hover:text-warning"
                                : "text-muted-foreground"
                            )}
                          >
                            {item.userState.isBookmarked ? (
                              <BookmarkCheck aria-hidden="true" />
                            ) : (
                              <Bookmark aria-hidden="true" />
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                            onClick={() => {
                              setPreviewExamId(item.id)
                              if (!isChecked) {
                                void toggleExamChecked(item.id, true)
                              }
                            }}
                          >
                            <BookOpen
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Solutions
                          </Button>

                          <Button
                            asChild
                            size="sm"
                            variant={
                              item.userState.attempted && !hasInProgress
                                ? "outline"
                                : "default"
                            }
                            className={cn(
                              item.userState.attempted &&
                                !hasInProgress &&
                                "border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                            )}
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
                                  Retake
                                </>
                              ) : (
                                <>
                                  <Play
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  Start Test
                                </>
                              )}
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Cursor Pagination Footer */}
          {hasMore && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="default"
                className="min-w-56 font-bold"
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
          if (!open) {
            setPreviewExamId(null)
            setAudioQueue(null)
          }
        }}
      >
        <DialogContent className="flex max-h-svh max-w-3xl flex-col overflow-hidden rounded-[20px] border border-border bg-surface-elevated p-0">
          <DialogHeader className="border-b border-border/70 px-6 py-4">
            <DialogTitle className="pr-8 font-display text-xl font-extrabold tracking-tight text-foreground">
              {detailQuery.data?.exam.title ?? "Archived Exam Solutions"}
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-muted-foreground">
              Immutable question snapshot and explanations. Practice attempts
              stay separate from live exam rankings.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {detailQuery.isLoading ? (
              <div className="flex flex-col gap-3" role="status">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : detailQuery.isError || !detailQuery.data ? (
              <Alert variant="destructive" role="alert" className="rounded-xl">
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
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/35 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="flex items-center gap-2 font-extrabold text-foreground">
                              <span>Attempt #{att.attemptNumber}</span>
                              <Badge variant="outline">
                                {att.isArchivePractice ? "Practice" : "Ranked"}
                              </Badge>
                            </span>
                            <span className="flex items-center gap-3 text-xs font-bold text-muted-foreground tabular-nums">
                              <span className="inline-flex items-center gap-1 text-success">
                                <Check className="size-3" aria-hidden="true" />
                                {att.totalCorrect}
                              </span>
                              <span className="inline-flex items-center gap-1 text-destructive-text">
                                <X className="size-3" aria-hidden="true" />
                                {att.totalWrong}
                              </span>
                              <span>{att.totalSkipped} skipped</span>
                            </span>
                          </div>
                          <Badge variant="accent" className="tabular-nums">
                            {formatCenti(att.finalScoreCenti)} pts
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Solutions List */}
                {detailQuery.data.solutionsLocked ? (
                  <Alert className="rounded-xl border-warning/35 bg-warning-subtle/60 text-foreground">
                    <Lock className="size-4 text-warning" aria-hidden="true" />
                    <AlertDescription className="text-sm font-bold text-foreground">
                      {detailQuery.data.solutionsLockReason}
                    </AlertDescription>
                  </Alert>
                ) : detailQuery.data.questions.length === 0 ? (
                  <p className="text-sm font-medium text-muted-foreground">
                    No question snapshots available for this archived exam yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-foreground">
                        Answer Key &amp; Explanations (
                        {detailQuery.data.questions.length})
                      </h3>
                      <div className="flex items-center gap-2">
                        <ReadingComfortPopover compact />
                        <Button asChild size="sm">
                          <Link href={`/exams/${detailQuery.data.exam.id}`}>
                            <Play data-icon="inline-start" aria-hidden="true" />
                            Practice Now
                          </Link>
                        </Button>
                      </div>
                    </div>
                    {detailQuery.data.questions.map((q, qIdx) => (
                      <div
                        key={q.questionId}
                        className={cn(
                          CARD_SURFACE_CLASS,
                          "flex flex-col gap-3 p-4",
                          readingSurfaceClass(readingTheme)
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={cn(
                              "flex-1 font-extrabold text-pretty wrap-anywhere text-foreground",
                              readingFontClass(readingFontScale)
                            )}
                          >
                            <span className="mr-1.5 text-accent-text tabular-nums">
                              {formatQuestionNumber(
                                q.position,
                                optionLabelStyle,
                                q.statement
                              )}
                            </span>
                            <SafeRichText content={q.statement} as="span" />
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <QuestionAnalyticsButton
                              questionId={q.questionId}
                              statementHint={q.statement}
                            />
                            <PlayQuestionAudioButton
                              onPlay={() => {
                                const queue: AudioQuestionItem[] =
                                  detailQuery.data!.questions.map((item) => ({
                                    id: item.questionId,
                                    statement: item.statement,
                                    correctLabel: item.options.find(
                                      (o) => o.isCorrect
                                    )?.label,
                                    explanation: item.explanation,
                                  }))
                                setAudioQueue(queue)
                                setAudioStartIndex(qIdx)
                              }}
                            />
                            <AskAiQuestionButton
                              statement={q.statement}
                              correctLabel={
                                q.options.find((o) => o.isCorrect)?.label
                              }
                            />
                            <ReportQuestionButton
                              questionId={q.questionId}
                              statementPreview={q.statement}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt) => (
                            <div
                              key={opt.optionKey}
                              className={cn(
                                "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm sm:text-base",
                                opt.isCorrect
                                  ? "border-success/45 bg-success-subtle font-extrabold text-success"
                                  : "border-border bg-muted/35 font-semibold text-foreground"
                              )}
                            >
                              <span className="font-mono text-sm font-extrabold">
                                {formatOptionKeyLabel(
                                  opt.optionKey,
                                  optionLabelStyle,
                                  q.statement
                                )}
                                .
                              </span>
                              <span className="leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <div
                            className={cn(
                              "rounded-xl border border-primary/20 bg-accent/45 px-3.5 py-3 text-pretty wrap-anywhere text-foreground",
                              readingFontClass(readingFontScale)
                            )}
                          >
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

          {audioQueue && (
            <div className="border-t border-border bg-surface-elevated p-3">
              <AudioStudyPlayer
                key={`${previewExamId ?? ""}-${audioStartIndex}-${audioQueue.length}`}
                queue={audioQueue}
                startIndex={audioStartIndex}
                embedded
                onClose={() => setAudioQueue(null)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
