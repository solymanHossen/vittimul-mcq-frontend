"use client"


import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import {
  CentralResultsPanel,
  ExamRoutinePanel,
} from "@/components/platform/routine-and-results-panels"
import { cn } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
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
  FilterSegmentGroup,
  FilterToolbar,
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
import {
  ArrowRight,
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
  Target,
} from "lucide-react"

interface ExamsCatalogClientProps {
  exams: Exam[]
}

type ExamTab = "LIVE" | "ROUTINE" | "UPCOMING" | "RESULTS" | "ALL"

const EXAM_SCHEDULE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Dhaka",
})

function formatExamSchedule(ms: number): string {
  return `${EXAM_SCHEDULE_FORMATTER.format(new Date(ms))} BST`
}

export function ExamsCatalogClient({
  exams: initialExams,
}: ExamsCatalogClientProps) {
  const {
    categories,
    selectedCode,
    activeCategory,
    setSelectedCode,
    getCategoryForExam,
  } = useWorkspaceCategory()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const rawUrlTab = (searchParams.get("tab") ?? "").trim().toUpperCase()
  const urlTab: ExamTab | null =
    rawUrlTab === "LIVE" ||
    rawUrlTab === "ROUTINE" ||
    rawUrlTab === "UPCOMING" ||
    rawUrlTab === "RESULTS" ||
    rawUrlTab === "ALL"
      ? (rawUrlTab as ExamTab)
      : null
  const [localTab, setLocalTab] = useState<ExamTab>("LIVE")
  const tab: ExamTab = urlTab ?? localTab
  const setTab = (next: ExamTab) => {
    setLocalTab(next)
    const params = new URLSearchParams(searchParams.toString())
    if (next === "LIVE") params.delete("tab")
    else params.set("tab", next.toLowerCase())
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  const [search, setSearch] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(
    `${selectedCode}::${tab}::${debouncedSearch}`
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

  const fallbackCounts = useMemo(() => {
    const upcoming = initialExams.filter(
      (e) => typeof e.startsAtMs === "number" && e.startsAtMs > nowMs
    ).length
    const live = initialExams.filter(
      (e) =>
        e.type === "LIVE_MODEL_TEST" &&
        !(typeof e.startsAtMs === "number" && e.startsAtMs > nowMs)
    ).length
    return { live, upcoming, all: initialExams.length }
  }, [initialExams, nowMs])

  const isCatalogTab = tab === "LIVE" || tab === "UPCOMING" || tab === "ALL"

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({
      category: selectedCode,
      status: isCatalogTab ? tab : "LIVE",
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
      if (debouncedSearch) params.set("q", debouncedSearch)
      params.set("page", String(page))
      params.set("pageSize", "9")
      const res = await api.get<{
        exams: Exam[]
        counts?: { live: number; upcoming: number; all: number }
        pagination?: PaginationMeta
      }>(`/exams?${params.toString()}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const exams = Array.isArray(examsQuery.data?.exams)
    ? examsQuery.data.exams
    : initialExams
  const counts = examsQuery.data?.counts ?? fallbackCounts
  const pagination = examsQuery.data?.pagination ?? null
  const loading = examsQuery.isFetching

  const toggleReminder = (id: string) => {
    toggleExamReminder(id)
  }

  const statusOptions: FilterSegmentOption[] = useMemo(
    () => [
      {
        value: "LIVE",
        label: "Live",
        count: counts.live,
        icon: (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full bg-destructive"
          />
        ),
      },
      {
        value: "ROUTINE",
        label: "Routine",
      },
      {
        value: "UPCOMING",
        label: "Upcoming",
        count: counts.upcoming,
      },
      {
        value: "RESULTS",
        label: "My Results",
      },
      {
        value: "ALL",
        label: "All",
        count: counts.all,
      },
    ],
    [counts.live, counts.upcoming, counts.all]
  )

  const activeFacetCount = activeCategory ? 1 : 0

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
    setSelectedCode("ALL")
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Live Exams</h1>

      <FilterToolbar
        aria-label="Filter live exams"
        chips={isCatalogTab ? activeChips : []}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={tab}
          onValueChange={(value) => setTab(value as ExamTab)}
          options={statusOptions}
          ariaLabel="Filter exams by status"
        />

        {isCatalogTab && (
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search live exams in English or বাংলা..."
              ariaLabel="Search live exams"
            />

            {categories.length > 0 && (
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
            )}
          </div>
        )}
      </FilterToolbar>

      {tab === "ROUTINE" ? (
        <ExamRoutinePanel />
      ) : tab === "RESULTS" ? (
        <CentralResultsPanel />
      ) : (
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
          {exams.length === 0 ? (
            <EmptyState
              icon={
                tab === "UPCOMING" ? (
                  <Calendar aria-hidden="true" />
                ) : (
                  <Radio aria-hidden="true" />
                )
              }
              title={
                activeChips.length > 0
                  ? "No matching exams found"
                  : tab === "UPCOMING"
                    ? "No upcoming exams scheduled yet"
                    : tab === "LIVE"
                      ? "No live exams running right now"
                      : "No exams published yet"
              }
              description={
                activeChips.length > 0
                  ? activeCategory
                    ? `No exams in ${activeCategory.name} match your filters right now.`
                    : "Try switching status tabs or clearing your search."
                  : "New live model tests and practice exams will appear here once published."
              }
              action={
                activeChips.length > 0 ? (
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

                return (
                  <article
                    key={exam.id}
                    className="@container/exam-card flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 transition-[border-color] duration-150 hover:border-primary/35 motion-reduce:transition-none"
                  >
                    <div className="flex flex-col gap-2.5">
                      {/* Top Row: Category + Status pinned cleanly */}
                      <div className="flex w-full items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                          {exam.videoLesson &&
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
                            ))}
                        </div>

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
                        {isLive && isResultSealed && exam.endsAtMs && (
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

                    {/* Clean Borderless Metadata Row + Primary CTA */}
                    <div className="mt-auto flex flex-col gap-3">
                      <dl
                        aria-label="Exam details"
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3 text-[13px] text-muted-foreground tabular-nums"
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

                      <div className="grid grid-cols-1 gap-2 @min-[19.5rem]/exam-card:grid-cols-[auto_minmax(0,1fr)] [&>*]:min-h-11 [&>*]:w-full [&>*]:min-w-0 [&>*]:rounded-[10px] [&>*]:text-sm [&>*]:font-bold [&>:only-child]:col-span-full">
                        {hasStudyMaterial && (
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-11 rounded-xl px-3 text-sm font-bold"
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
                        )}
                        {isUpcoming ? (
                          <Button
                            type="button"
                            variant={reminded ? "outline-primary" : "outline"}
                            size="sm"
                            className={cn(
                              "h-11 flex-1 rounded-xl text-sm font-bold",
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
                        ) : (
                          <Button
                            asChild
                            size="sm"
                            className="h-11 flex-1 rounded-xl text-sm font-bold"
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
      )}
    </div>
  )
}
