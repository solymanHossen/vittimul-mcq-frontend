"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import type { Exam } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowRight, Calendar, Clock, Radio, Search, X } from "lucide-react"

interface ExamsCatalogClientProps {
  exams: Exam[]
}

type ExamTab = "LIVE" | "UPCOMING" | "ALL"

export function ExamsCatalogClient({
  exams: initialExams,
}: ExamsCatalogClientProps) {
  const {
    selectedCode,
    activeCategory,
    setSelectedCode,
    getCategoryForExam,
  } = useWorkspaceCategory()
  const [tab, setTab] = useState<ExamTab>("LIVE")
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [exams, setExams] = useState<Exam[]>(initialExams)
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [counts, setCounts] = useState<{
    live: number
    upcoming: number
    all: number
  }>(() => {
    const now = Date.now()
    const upcoming = initialExams.filter(
      (e) => typeof e.startsAtMs === "number" && e.startsAtMs > now
    ).length
    const live = initialExams.filter(
      (e) =>
        e.type === "LIVE_MODEL_TEST" &&
        !(typeof e.startsAtMs === "number" && e.startsAtMs > now)
    ).length
    return { live, upcoming, all: initialExams.length }
  })
  const [loading, setLoading] = useState(false)
  const [remindedIds, setRemindedIds] = useState<string[]>([])
  const [nowMs] = useState(() => Date.now())

  useEffect(() => {
    setPage(1)
  }, [selectedCode, tab, debouncedSearch])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (selectedCode && selectedCode !== "ALL") params.set("track", selectedCode)
    params.set("tab", tab)
    if (debouncedSearch) params.set("q", debouncedSearch)
    params.set("page", String(page))
    params.set("pageSize", "9")

    setLoading(true)
    api
      .get<{
        exams: Exam[]
        counts?: { live: number; upcoming: number; all: number }
        pagination?: PaginationMeta
      }>(`/exams?${params.toString()}`, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        setExams(Array.isArray(data?.exams) ? data.exams : [])
        if (data?.counts) setCounts(data.counts)
        setPagination(data?.pagination ?? null)
      })
      .catch(() => {
        // ignore aborted requests
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [selectedCode, tab, debouncedSearch, page])

  const toggleReminder = (id: string) => {
    setRemindedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Live Exams
        </h1>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exams..."
            aria-label="Search live exams"
            className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm transition-shadow focus-visible:shadow-md"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as ExamTab)}>
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1 rounded-full border-0 bg-card p-1.5 shadow-sm">
          <TabsTrigger
            value="LIVE"
            className="gap-2 rounded-full px-4 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
          >
            <span className="size-1.5 rounded-full bg-current" />
            Live
            <span className="rounded-full bg-current/15 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {counts.live}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="UPCOMING"
            className="gap-2 rounded-full px-4 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
          >
            Upcoming
            <span className="rounded-full bg-current/15 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {counts.upcoming}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="ALL"
            className="gap-2 rounded-full px-4 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
          >
            All
            <span className="rounded-full bg-current/15 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {counts.all}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {exams.length === 0 ? (
        <EmptyState
          icon={
            tab === "UPCOMING" ? (
              <Calendar className="size-5" />
            ) : (
              <Radio className="size-5" />
            )
          }
          title={
            tab === "UPCOMING"
              ? "No upcoming exams"
              : "No matching exams found"
          }
          description={
            activeCategory
              ? `No exams in ${activeCategory.name} right now.`
              : "Try another tab or clear your search."
          }
          action={
            activeCategory ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setSelectedCode("ALL")}
              >
                Show All Categories
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-5 transition-opacity xl:grid-cols-2 2xl:grid-cols-3",
            loading && "opacity-60"
          )}
        >
          {exams.map((exam) => {
            const isUpcoming =
              typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
            const isLive = exam.type === "LIVE_MODEL_TEST" && !isUpcoming
            const reminded = remindedIds.includes(exam.id)
            const examCat = getCategoryForExam(exam)
            const examCatColor = normalizeHexColor(
              examCat?.brandColor,
              DEFAULT_BRAND_COLOR
            )
            const categoryLabel =
              examCat?.name ?? exam.categoryName ?? exam.targetTrack
            return (
              <div
                key={exam.id}
                className="group flex min-w-0 flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg"
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold sm:text-[13px]"
                        style={{
                          backgroundColor: `${examCatColor}16`,
                          color: examCatColor,
                        }}
                      >
                        <CategoryBrandIcon
                          iconKey={examCat?.brandIcon}
                          className="size-3.5"
                        />
                        {categoryLabel}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                          isLive
                            ? "bg-primary/12 text-primary"
                            : "bg-secondary/80 text-muted-foreground"
                        )}
                      >
                        {isLive && (
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-primary"
                          />
                        )}
                        {isUpcoming
                          ? "Upcoming"
                          : isLive
                            ? "Live"
                            : "Practice"}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground tabular-nums">
                      <Clock className="size-4" aria-hidden="true" />
                      {exam.durationMin} min
                    </span>
                  </div>

                  <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                    {exam.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground tabular-nums">
                    <span className="rounded-full bg-secondary/75 px-3 py-1">
                      {exam.questionIds.length} Questions
                    </span>
                    <span className="rounded-full bg-secondary/75 px-3 py-1">
                      +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                      {formatCentiMarks(exam.negativeMarkCenti)}
                    </span>
                  </div>

                  {isUpcoming && exam.startsAtMs && (
                    <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Calendar className="size-4 text-primary" />
                      {new Date(exam.startsAtMs).toLocaleString()}
                    </p>
                  )}
                </div>

                <div>
                  {isUpcoming ? (
                    <Button
                      type="button"
                      variant={reminded ? "secondary" : "outline"}
                      className="h-11 w-full rounded-full text-[15px] font-medium"
                      onClick={() => toggleReminder(exam.id)}
                      aria-pressed={reminded}
                    >
                      <Calendar data-icon="inline-start" />
                      {reminded ? "Reminder Set" : "Remind Me"}
                    </Button>
                  ) : (
                    <Button
                      asChild
                      className="h-11 w-full rounded-full text-[15px] font-medium shadow-xs transition-transform duration-200 group-hover:scale-[1.01]"
                    >
                      <Link href={`/exams/${exam.id}`}>
                        Start Exam
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <PaginationBar
        pagination={pagination}
        onPageChange={setPage}
        loading={loading}
      />
    </div>
  )
}
