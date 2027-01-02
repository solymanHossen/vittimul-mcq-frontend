"use client"

import { ExamSectionSwitcher } from "@/components/platform/exam-section-switcher"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"

import { useEffect, useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { cn } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useIsMobile } from "@/hooks/use-mobile"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { formatCentiMarks } from "@/lib/engine/scoring"
import {
  formatResultCountdown,
  isLiveExamResultSealed,
} from "@/lib/live-exam-policy"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import type { Exam } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { CategoryBadge } from "@/components/ui/category-badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  ArrowRight,
  Award,
  BellRing,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FilterX,
  Lock,
  PlayCircle,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Target,
  Timer,
  Trophy,
  X,
} from "lucide-react"

interface ExamsCatalogClientProps {
  exams: Exam[]
  section?: "LIVE" | "UPCOMING" | "ALL"
}

type ExamTab = "LIVE" | "UPCOMING" | "ALL"

const EXAM_SCHEDULE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Dhaka",
})

const EXAM_SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Dhaka",
})

function formatExamSchedule(ms: number): string {
  return `${EXAM_SCHEDULE_FORMATTER.format(new Date(ms))} BST`
}

function formatCompactSchedule(ms: number): string {
  return `${EXAM_SHORT_DATE_FORMATTER.format(new Date(ms))} BST`
}

export function ExamsCatalogClient({
  exams: initialExams,
  section = "LIVE",
}: ExamsCatalogClientProps) {
  const {
    categories,
    selectedCode,
    activeCategory,
    setSelectedCode,
    getCategoryForExam,
  } = useWorkspaceCategory()
  const isMobile = useIsMobile()
  const tab: ExamTab = section
  const [search, setSearch] = useState("")
  const [attemptStatus, setAttemptStatus] = useState<
    "ALL" | "UNATTEMPTED" | "ATTEMPTED"
  >("ALL")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const effectiveAttemptStatus = tab === "UPCOMING" ? "ALL" : attemptStatus
  const [page, setPage] = useResettablePage(
    `${selectedCode}::${tab}::${effectiveAttemptStatus}::${debouncedSearch}`
  )
  const remindedIds = useWorkspaceStore((s) => s.remindedExamIds)
  const toggleExamReminder = useWorkspaceStore((s) => s.toggleExamReminder)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])

  const isCatalogTab = tab === "LIVE" || tab === "UPCOMING" || tab === "ALL"

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({
      category: selectedCode,
      status: isCatalogTab ? tab : "LIVE",
      attemptStatus: effectiveAttemptStatus,
      q: debouncedSearch,
      page,
      pageSize: 9,
    }),
    enabled: isCatalogTab,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedCode && selectedCode !== "ALL")
        params.set("track", selectedCode)
      params.set("tab", isCatalogTab ? tab : "LIVE")
      if (effectiveAttemptStatus !== "ALL") {
        params.set("attemptStatus", effectiveAttemptStatus)
      }
      if (debouncedSearch) params.set("q", debouncedSearch)
      params.set("page", String(page))
      params.set("pageSize", "9")
      const res = await api.get<{
        exams: Exam[]
        counts?: {
          live: number
          upcoming: number
          all: number
          attempted?: number
          unattempted?: number
        }
        pagination?: PaginationMeta
      }>(`/exams?${params.toString()}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const exams = Array.isArray(examsQuery.data?.exams)
    ? examsQuery.data.exams
    : initialExams
  const counts = examsQuery.data?.counts
  const pagination = examsQuery.data?.pagination ?? null
  const loading = examsQuery.isFetching

  const toggleReminder = (id: string) => {
    toggleExamReminder(id)
  }

  const activeFacetCount = activeCategory ? 1 : 0
  const mobileSecondaryFilterCount =
    activeFacetCount + (debouncedSearch ? 1 : 0)

  const activeChips: ActiveFilterChip[] = []
  if (activeCategory) {
    activeChips.push({
      key: "category",
      label: `Category: ${activeCategory.name}`,
      onClear: () => setSelectedCode("ALL"),
    })
  }
  if (debouncedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetAllFilters = () => {
    setSearch("")
    setAttemptStatus("ALL")
    setSelectedCode("ALL")
  }

  const showAttemptFilter = tab === "LIVE" || tab === "ALL"
  const attemptTotalCount =
    typeof counts?.attempted === "number" &&
    typeof counts?.unattempted === "number"
      ? counts.attempted + counts.unattempted
      : undefined
  const hasAnyFilterActive =
    activeChips.length > 0 || effectiveAttemptStatus !== "ALL"

  const attemptFilterOptions = [
    { value: "ALL", label: "All", shortLabel: "All", count: attemptTotalCount },
    {
      value: "UNATTEMPTED",
      label: "Not Taken",
      shortLabel: "New",
      count: counts?.unattempted,
    },
    {
      value: "ATTEMPTED",
      label: "Attempted",
      shortLabel: "Done",
      count: counts?.attempted,
    },
  ]

  return (
    <TooltipProvider>
    <div className="flex w-full min-w-0 flex-col gap-3 md:gap-5">
      {/* Unified Single-Line Bar on Phone (Section Switcher + Attempt Toggle + Filters), Full Bar on Desktop */}
      {isCatalogTab && (
        <section
          aria-label="Filter live exams"
          className="flex min-w-0 flex-col gap-2 md:gap-3"
        >
          <div className="flex items-center gap-1.5 md:flex-wrap md:justify-between md:gap-3 xl:flex-nowrap">
            <ExamSectionSwitcher section={tab} className="md:hidden" />

            {showAttemptFilter ? (
              <ToggleGroup
                type="single"
                value={effectiveAttemptStatus}
                onValueChange={(next) => {
                  if (
                    next === "ALL" ||
                    next === "UNATTEMPTED" ||
                    next === "ATTEMPTED"
                  ) {
                    setAttemptStatus(next)
                  }
                }}
                aria-label="Filter exams by attempt status"
                className="flex h-10 min-w-0 flex-1 items-center gap-0.5 rounded-full border border-border/70 bg-muted/70 p-0.5 md:w-fit md:flex-none md:gap-1 md:p-1"
              >
                {attemptFilterOptions.map((option) => (
                  <ToggleGroupItem
                    key={option.value}
                    value={option.value}
                    size="sm"
                    aria-label={
                      typeof option.count === "number"
                        ? `${option.label} (${option.count})`
                        : option.label
                    }
                    className="h-full min-h-0! flex-1 gap-1 rounded-full border border-transparent bg-transparent px-1.5 py-0 text-xs font-extrabold whitespace-nowrap text-foreground/75 tabular-nums shadow-none transition-all hover:bg-transparent hover:text-foreground data-[state=on]:border-primary/25 data-[state=on]:bg-surface-elevated data-[state=on]:text-accent-text data-[state=on]:shadow-xs sm:px-3 md:h-8 md:min-h-8! md:flex-none md:px-3.5 md:text-[13px] md:data-[state=on]:border-transparent md:data-[state=on]:text-foreground"
                  >
                    <span className="sm:hidden">{option.shortLabel}</span>
                    <span className="hidden sm:inline">{option.label}</span>
                    {typeof option.count === "number" && (
                      <span className="text-[11px] opacity-80 md:text-xs">
                        {option.count}
                      </span>
                    )}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : (
              <InputGroup className="h-10 min-w-0 flex-1 rounded-full border-border/80 bg-surface-elevated shadow-2xs md:hidden">
                <InputGroupAddon align="inline-start" className="pl-3">
                  <Search
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search upcoming…"
                  aria-label="Search live exams"
                  className="text-base font-medium"
                />
                {search && (
                  <InputGroupAddon align="inline-end" className="pr-1">
                    <InputGroupButton
                      size="icon-xs"
                      className="size-7 min-h-0! rounded-full"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                    >
                      <X aria-hidden="true" />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            )}

            <div className="flex shrink-0 items-center gap-2 md:flex-1 md:justify-end xl:max-w-2xl">
              <div className="hidden min-w-0 flex-1 md:flex">
                <FilterSearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search live exams in English or বাংলা..."
                  ariaLabel="Search live exams"
                />
              </div>

              {isMobile ? (
                <Button
                  type="button"
                  variant={
                    mobileSecondaryFilterCount > 0
                      ? "outline-primary"
                      : "outline"
                  }
                  onClick={() => setFiltersOpen(true)}
                  className="relative size-10 shrink-0 rounded-full border-border/80 bg-surface-elevated p-0 shadow-2xs"
                >
                  <SlidersHorizontal className="size-4" aria-hidden="true" />
                  <span className="sr-only">Filters</span>
                  {mobileSecondaryFilterCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 flex size-[18px] items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-primary-foreground tabular-nums shadow-xs ring-2 ring-background"
                    >
                      {mobileSecondaryFilterCount}
                    </span>
                  )}
                </Button>
              ) : (
                categories.length > 0 && (
                  <FilterPopover
                    open={filtersOpen}
                    onOpenChange={setFiltersOpen}
                    activeCount={activeFacetCount}
                    title="Filter Live Exams"
                    onClear={() => setSelectedCode("ALL")}
                  >
                    <FilterField label="Category">
                      <Select
                        value={selectedCode || "ALL"}
                        onValueChange={setSelectedCode}
                      >
                        <SelectTrigger
                          aria-label="Filter by category"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Categories</SelectItem>
                            {categories.map((cat) => (
                              <SelectItem key={cat.id} value={cat.code}>
                                {cat.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FilterPopover>
                )
              )}
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
              {activeChips.map((chip) => (
                <Badge
                  key={chip.key}
                  variant="accent"
                  className="h-7 gap-1 rounded-full pr-1 pl-2.5 text-xs font-extrabold"
                >
                  <span>{chip.label}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${chip.label}`}
                    onClick={chip.onClear}
                    className="size-5 min-h-0! rounded-full"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={resetAllFilters}
                className="h-7 min-h-0! rounded-full px-2.5 text-xs font-extrabold text-accent-text"
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset all
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Native Mobile Bottom Sheet for Search & Category Filter */}
      {isMobile && isCatalogTab && (
        <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] gap-4 overflow-y-auto rounded-t-[28px] border-t border-border/80 bg-surface-elevated px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <span
              aria-hidden="true"
              className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border"
            />
            <SheetHeader className="p-0 pr-8">
              <SheetTitle className="font-display text-base font-extrabold">
                Search &amp; Filters
              </SheetTitle>
              <SheetDescription className="text-xs">
                Find exams by title or narrow down by category.
              </SheetDescription>
            </SheetHeader>

            <InputGroup className="h-11 rounded-full border-border/80 bg-background shadow-2xs">
              <InputGroupAddon align="inline-start" className="pl-3">
                <Search className="text-muted-foreground" aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search live exams in English or বাংলা…"
                aria-label="Search live exams"
                className="text-base font-medium"
              />
              {search && (
                <InputGroupAddon align="inline-end" className="pr-1">
                  <InputGroupButton
                    size="icon-xs"
                    className="size-7 min-h-0! rounded-full"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                  >
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            {categories.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                  Category
                </span>
                <ToggleGroup
                  type="single"
                  variant="surface"
                  size="sm"
                  value={selectedCode || "ALL"}
                  onValueChange={(next) => {
                    if (next) setSelectedCode(next)
                  }}
                  aria-label="Filter by category"
                  className="grid w-full grid-cols-2 gap-1.5"
                >
                  <ToggleGroupItem
                    value="ALL"
                    className="h-10 min-h-10! w-full justify-start rounded-xl px-3 text-xs font-bold"
                  >
                    All Categories
                  </ToggleGroupItem>
                  {categories.map((cat) => (
                    <ToggleGroupItem
                      key={cat.id}
                      value={cat.code}
                      className="h-10 min-h-10! w-full justify-start rounded-xl px-3 text-xs font-bold"
                    >
                      <span className="truncate">{cat.name}</span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              {mobileSecondaryFilterCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearch("")
                    setSelectedCode("ALL")
                  }}
                  className="h-11 flex-1 rounded-full font-bold"
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Clear
                </Button>
              )}
              <Button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="h-11 flex-1 rounded-full font-bold"
              >
                Show Results
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

        <>
          {examsQuery.isError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-sm font-bold">
                  Could not refresh live exams right now.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-md font-extrabold"
                  onClick={() => void examsQuery.refetch()}
                >
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Exam Cards Grid */}
          {examsQuery.isPending ? (
            <div
              role="status"
              aria-label="Loading exams"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-3.5"
            >
              {[1, 2, 3, 4].map((id) => (
                <div
                  key={id}
                  className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className="h-6 w-24 rounded-md" />
                    <Skeleton className="h-6 w-14 rounded-md" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-5 w-4/5 rounded-md" />
                    <Skeleton className="h-4 w-3/5 rounded-md" />
                  </div>
                  <div className="mt-auto flex flex-col gap-3 border-t border-border/75 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <Skeleton className="h-4 w-16 rounded-md" />
                      <Skeleton className="h-4 w-14 rounded-md" />
                      <Skeleton className="h-4 w-20 rounded-md" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-10 w-32 rounded-xl" />
                      <Skeleton className="h-10 flex-1 rounded-xl" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : exams.length === 0 ? (
            <EmptyState
              icon={
                tab === "UPCOMING" ? (
                  <Calendar aria-hidden="true" />
                ) : (
                  <Radio aria-hidden="true" />
                )
              }
              title={
                hasAnyFilterActive
                  ? "No matching exams found"
                  : tab === "UPCOMING"
                    ? "No upcoming exams scheduled yet"
                    : tab === "LIVE"
                      ? "No live exams running right now"
                      : "No exams published yet"
              }
              description={
                hasAnyFilterActive
                  ? activeCategory
                    ? `No exams in ${activeCategory.name} match your filters right now.`
                    : "Try switching status tabs or clearing your search."
                  : "New live model tests and practice exams will appear here once published."
              }
              action={
                hasAnyFilterActive ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 rounded-md px-4 text-sm font-extrabold"
                    onClick={resetAllFilters}
                  >
                    <FilterX data-icon="inline-start" aria-hidden="true" />
                    Reset Filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div
              className={cn(
                "grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] items-stretch gap-3.5",
                "transition-opacity",
                loading && "opacity-60"
              )}
            >
              {exams.map((exam) => {
                const isUpcoming =
                  typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
                const isLive = exam.type === "LIVE_MODEL_TEST" && !isUpcoming
                const isResultSealed = isLiveExamResultSealed(
                  {
                    type: exam.type,
                    status: exam.status,
                    endsAtMs: exam.endsAtMs ?? null,
                  },
                  nowMs
                )
                const reminded = remindedIds.includes(exam.id)
                const examCat = getCategoryForExam(exam)
                const categoryLabel =
                  examCat?.name ?? exam.categoryName ?? exam.targetTrack
                const questionTotal =
                  exam.questionCount ?? exam.questionIds.length
                const requiredWatch = exam.minVideoWatchPercent ?? 80
                const watchedPct = exam.videoWatchedPercent ?? 0
                const isVideoWatched =
                  Boolean(exam.videoLesson) && watchedPct >= requiredWatch
                const hasStudyMaterial = Boolean(
                  exam.subjectId || exam.videoLesson
                )
                const materialVideoCount = exam.studyMaterialVideoCount ?? 0
                const ua = exam.userAttempt ?? null
                const hasInProgress = Boolean(
                  ua?.inProgressAttemptId &&
                    (ua.inProgressExpiresAtMs === null ||
                      ua.inProgressExpiresAtMs > nowMs)
                )
                const hasSubmitted = (ua?.attemptCount ?? 0) > 0
                const isSealedSubmitted =
                  hasSubmitted && Boolean(ua?.resultSealed || isResultSealed)
                const isScoredSubmitted =
                  hasSubmitted &&
                  !isSealedSubmitted &&
                  typeof ua?.bestScoreCenti === "number"
                const maxMarksCenti =
                  questionTotal * exam.marksPerCorrectCenti
                const resultHref = ua?.latestAttemptId
                  ? `/exams/${exam.id}?attemptId=${ua.latestAttemptId}`
                  : `/exams/${exam.id}?view=result`

                return (
                  <article
                    key={exam.id}
                    className={cn(
                      "@container/exam-card flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-150 hover:border-primary/35 hover:shadow-xs motion-reduce:transition-none",
                      hasInProgress && "border-primary/45"
                    )}
                  >
                    <div className="flex flex-col gap-2.5">
                      {/* Top Row: Category + Status pinned cleanly */}
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <CategoryBadge
                            brandColor={
                              examCat?.brandColor ?? exam.categoryColor
                            }
                            className="max-w-full gap-1 rounded-md px-2 py-0.5 text-[13px]"
                          >
                            <CategoryBrandIcon
                              iconKey={examCat?.brandIcon}
                              className="size-4"
                            />
                            <span className="truncate">{categoryLabel}</span>
                          </CategoryBadge>
                          {hasInProgress ? (
                            <Badge
                              variant="accent"
                              dot
                              className="rounded-md px-2 py-0.5 text-[12.5px] font-bold"
                            >
                              In Progress
                            </Badge>
                          ) : hasSubmitted ? (
                            <Badge
                              variant="success"
                              className="gap-1 rounded-md px-2 py-0.5 text-[12.5px] font-bold"
                            >
                              <CheckCircle2
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              {isSealedSubmitted
                                ? "Submitted"
                                : ua!.attemptCount > 1
                                  ? `Taken ${ua!.attemptCount}×`
                                  : "Taken"}
                            </Badge>
                          ) : (
                            exam.videoLesson &&
                            (isVideoWatched ? (
                              <Badge
                                variant="success"
                                className="gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium"
                              >
                                <CheckCircle2
                                  className="size-4"
                                  aria-hidden="true"
                                />
                                Watched
                              </Badge>
                            ) : (
                              <Badge
                                className={cn(
                                  "gap-1 rounded-md border px-2 py-0.5 text-[13px] font-medium",
                                  exam.requireVideoBeforeExam
                                    ? "border-warning/30 bg-warning-subtle text-warning"
                                    : "border-primary/25 bg-accent text-accent-text"
                                )}
                              >
                                <PlayCircle
                                  className="size-4"
                                  aria-hidden="true"
                                />
                                {watchedPct > 0
                                  ? `${watchedPct}% Watched`
                                  : exam.requireVideoBeforeExam
                                    ? "Watch First"
                                    : "Video Lesson"}
                              </Badge>
                            ))
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <Badge
                            className={cn(
                              "shrink-0 gap-1 rounded-md border px-2 py-0.5 text-[13px] font-medium",
                              isLive
                                ? "border-destructive/25 bg-destructive-subtle text-destructive-text"
                                : isUpcoming
                                  ? "border-warning/25 bg-warning-subtle text-warning"
                                  : "border-border bg-muted/50 text-muted-foreground"
                            )}
                          >
                            {isLive && (
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-destructive"
                              />
                            )}
                            {isUpcoming
                              ? "Upcoming"
                              : isLive
                                ? "Live"
                                : "Practice"}
                          </Badge>
                          <SaveToPreparationButton item={{ kind: "EXAM", examId: exam.id }} title={exam.title} />
                        </div>
                      </div>

                      {/* Title & Schedule Subtitle */}
                      <div className="flex flex-col gap-1.5">
                        <h2 className={cn("min-h-[2.9em] font-display text-lg leading-[1.45] font-extrabold text-pretty wrap-anywhere text-foreground")}>
                          {exam.title}
                        </h2>
                        {exam.subjectName && (
                          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                            <BookOpen
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="truncate">{exam.subjectName}</span>
                          </p>
                        )}
                        {isUpcoming && exam.startsAtMs && (
                          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-warning tabular-nums">
                            <Calendar
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{formatExamSchedule(exam.startsAtMs)}</span>
                          </p>
                        )}
                        {isLive &&
                          isResultSealed &&
                          !isSealedSubmitted &&
                          exam.endsAtMs && (
                            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground tabular-nums">
                              <Lock
                                className="size-4 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <span>
                                Result &amp; answers publish{" "}
                                {formatExamSchedule(exam.endsAtMs)}
                              </span>
                            </p>
                          )}
                      </div>
                    </div>

                    {/* Minimal, Eye-Comfort Attempt Strip (Single Calm Line) */}
                    {hasInProgress ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-accent/55 px-2.5 py-1.5 text-xs font-bold text-accent-text tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Timer
                            className="size-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          In progress
                        </span>
                        {ua?.inProgressExpiresAtMs &&
                          ua.inProgressExpiresAtMs > nowMs && (
                            <span className="text-foreground/85">
                              {formatResultCountdown(
                                ua.inProgressExpiresAtMs - nowMs
                              )}{" "}
                              left
                            </span>
                          )}
                      </div>
                    ) : isSealedSubmitted ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground tabular-nums">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Lock
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {exam.endsAtMs
                              ? `Result · ${formatCompactSchedule(exam.endsAtMs)}`
                              : "Result pending"}
                          </span>
                        </span>
                      </div>
                    ) : isScoredSubmitted ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-xs tabular-nums">
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-foreground">
                              <Trophy
                                className={cn(
                                  "size-3.5 shrink-0",
                                  ua!.passedCutoff === true
                                    ? "text-success"
                                    : "text-primary"
                                )}
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                {formatCentiMarks(ua!.bestScoreCenti!)}
                                {maxMarksCenti > 0 && (
                                  <span className="font-semibold text-muted-foreground">
                                    /{formatCentiMarks(maxMarksCenti)}
                                  </span>
                                )}
                              </span>
                              {typeof ua!.bestAccuracyPct === "number" && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="text-muted-foreground/50"
                                  >
                                    ·
                                  </span>
                                  <span className="font-bold text-muted-foreground">
                                    {ua!.bestAccuracyPct}%
                                  </span>
                                </>
                              )}
                            </span>

                            {ua!.passedCutoff !== null ? (
                              <span
                                className={cn(
                                  "shrink-0 text-[11px] font-bold",
                                  ua!.passedCutoff
                                    ? "text-success"
                                    : "text-warning"
                                )}
                              >
                                {ua!.passedCutoff ? "Passed" : "Below cutoff"}
                              </span>
                            ) : (
                              <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
                                {ua!.totalCorrect ?? 0}✓ · {ua!.totalWrong ?? 0}✗
                              </span>
                            )}
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          {ua!.totalCorrect ?? 0} correct ·{" "}
                          {ua!.totalWrong ?? 0} wrong ·{" "}
                          {ua!.totalSkipped ?? 0} skipped
                        </TooltipContent>
                      </Tooltip>
                    ) : null}

                    {/* Clean Borderless Metadata Row + Primary CTA */}
                    <div className="mt-auto flex flex-col gap-3">
                      <dl
                        aria-label="Exam details"
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/75 pt-3 text-[13px] text-muted-foreground tabular-nums"
                      >
                        <div className="flex items-center gap-1.5">
                          <dt>
                            <FileText
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="sr-only">Questions</span>
                          </dt>
                          <dd className="whitespace-nowrap">
                            <span className="font-semibold text-foreground">
                              {questionTotal}
                            </span>{" "}
                            MCQs
                          </dd>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <dt>
                            <Clock
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="sr-only">Duration</span>
                          </dt>
                          <dd className="whitespace-nowrap">
                            <span className="font-semibold text-foreground">
                              {exam.durationMin}
                            </span>{" "}
                            min
                          </dd>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <dt>
                            <Target
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="sr-only">
                              Marking: correct answer / incorrect answer
                            </span>
                          </dt>
                          <dd className="font-semibold whitespace-nowrap text-foreground">
                            +{formatCentiMarks(exam.marksPerCorrectCenti)}{" "}
                            <span className="font-normal text-muted-foreground">
                              /
                            </span>{" "}
                            −{formatCentiMarks(exam.negativeMarkCenti)}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex items-center gap-2">
                        {hasStudyMaterial &&
                          (isScoredSubmitted && !hasInProgress ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  asChild
                                  variant="outline"
                                  size="sm"
                                  className="h-10 shrink-0 rounded-xl px-3 text-sm font-bold"
                                >
                                  <Link
                                    href={`/study-materials?examId=${exam.id}`}
                                    aria-label={
                                      materialVideoCount > 0
                                        ? `Study Material (${materialVideoCount})`
                                        : "Study Material"
                                    }
                                  >
                                    <BookOpen
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    <span className="sr-only">
                                      Study Material
                                    </span>
                                    {materialVideoCount > 0 && (
                                      <span className="text-sm font-extrabold text-accent-text tabular-nums">
                                        {materialVideoCount}
                                      </span>
                                    )}
                                  </Link>
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                Study Material
                                {materialVideoCount > 0
                                  ? ` (${materialVideoCount})`
                                  : ""}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-10 shrink-0 rounded-xl px-3 text-sm font-bold"
                            >
                              <Link href={`/study-materials?examId=${exam.id}`}>
                                <BookOpen
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                Study Material
                                {materialVideoCount > 0 && (
                                  <span className="ml-0.5 text-sm font-extrabold text-accent-text tabular-nums">
                                    ({materialVideoCount})
                                  </span>
                                )}
                              </Link>
                            </Button>
                          ))}
                        {isUpcoming ? (
                          <Button
                            type="button"
                            variant={reminded ? "outline-primary" : "outline"}
                            size="sm"
                            className={cn(
                              "h-10 min-w-0 flex-1 rounded-xl text-sm font-bold",
                              reminded &&
                                "border-primary/40 bg-accent text-accent-text hover:text-accent-text"
                            )}
                            onClick={() => toggleReminder(exam.id)}
                            aria-pressed={reminded}
                          >
                            {reminded ? (
                              <BellRing
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            ) : (
                              <Calendar
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {reminded ? "Reminder Set" : "Remind Me"}
                          </Button>
                        ) : hasInProgress ? (
                          <Button
                            asChild
                            size="sm"
                            className="h-10 min-w-0 flex-1 rounded-xl text-sm font-bold"
                          >
                            <Link href={`/exams/${exam.id}`}>
                              Resume Exam
                              <ArrowRight
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Link>
                          </Button>
                        ) : isSealedSubmitted ? (
                          <Button
                            asChild
                            variant="outline-primary"
                            size="sm"
                            className="h-10 min-w-0 flex-1 rounded-xl text-sm font-bold"
                          >
                            <Link href={resultHref}>
                              <Award
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              View Status
                              <ArrowRight
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Link>
                          </Button>
                        ) : isScoredSubmitted ? (
                          <>
                            {!hasStudyMaterial && (
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-10 shrink-0 rounded-xl px-3.5 text-sm font-bold"
                              >
                                <Link href={`/exams/${exam.id}`}>
                                  <RotateCcw
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  Retake
                                </Link>
                              </Button>
                            )}
                            <Button
                              asChild
                              size="sm"
                              className="h-10 min-w-0 flex-1 rounded-xl text-sm font-bold"
                            >
                              <Link href={resultHref}>
                                <Award
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                View Result
                              </Link>
                            </Button>
                            {hasStudyMaterial && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    asChild
                                    variant="outline"
                                    size="icon"
                                    className="size-10 shrink-0 rounded-xl"
                                  >
                                    <Link
                                      href={`/exams/${exam.id}`}
                                      aria-label={`Retake Exam: ${exam.title}`}
                                    >
                                      <RotateCcw aria-hidden="true" />
                                    </Link>
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Retake Exam</TooltipContent>
                              </Tooltip>
                            )}
                          </>
                        ) : (
                          <Button
                            asChild
                            size="sm"
                            className="h-10 min-w-0 flex-1 rounded-xl text-sm font-bold"
                          >
                            <Link href={`/exams/${exam.id}`}>
                              {exam.videoLesson &&
                              exam.requireVideoBeforeExam &&
                              !isVideoWatched
                                ? "Watch & Start"
                                : "Start Exam"}
                              <ArrowRight
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          <PaginationBar
            pagination={pagination}
            onPageChange={setPage}
            loading={loading}
          />
        </>
    </div>
    </TooltipProvider>
  )
}
