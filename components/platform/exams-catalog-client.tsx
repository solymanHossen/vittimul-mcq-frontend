"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import api from "@/lib/api"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import type { Exam } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { SearchInput } from "@/components/ui/search-input"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight, Calendar, Clock, Radio } from "lucide-react"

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
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Live Exams" />
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ExamTab)}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-3xl p-1.5">
            <TabsTrigger
              value="LIVE"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              <span className="size-1.5 rounded-full bg-current" />
              Live exams
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs tabular-nums"
              >
                {counts.live}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="UPCOMING"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              Upcoming
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs tabular-nums"
              >
                {counts.upcoming}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="ALL"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              All exams
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs tabular-nums"
              >
                {counts.all}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search exams or categories..."
          aria-label="Search live exams"
          containerClassName="w-full xl:max-w-80"
        />
      </div>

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
              ? "No upcoming exams scheduled"
              : "No exams match your search"
          }
          description={
            activeCategory
              ? `No exams found under ${activeCategory.name} in this tab.`
              : tab === "UPCOMING"
                ? "Explore the available practice tests."
                : "Clear your search or switch tabs."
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
          className={
            loading
              ? "grid grid-cols-1 gap-5 opacity-60 transition-opacity xl:grid-cols-2 2xl:grid-cols-3"
              : "grid grid-cols-1 gap-5 transition-opacity xl:grid-cols-2 2xl:grid-cols-3"
          }
        >
          {exams.map((exam) => {
            const isUpcoming =
              typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
            const reminded = remindedIds.includes(exam.id)
            const examCat = getCategoryForExam(exam)
            const examCatColor = normalizeHexColor(
              examCat?.brandColor,
              DEFAULT_BRAND_COLOR
            )
            const categoryLabel =
              examCat?.name ?? exam.categoryName ?? exam.targetTrack
            return (
              <Card
                key={exam.id}
                className="flex min-w-0 flex-col justify-between rounded-2xl border-0 bg-linear-to-br from-card via-card to-primary/[0.04] shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-lg"
              >
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{
                          backgroundColor: `${examCatColor}16`,
                          color: examCatColor,
                        }}
                      >
                        <CategoryBrandIcon
                          iconKey={examCat?.brandIcon}
                          className="size-3"
                        />
                        {categoryLabel}
                      </span>
                      <Badge
                        variant={isUpcoming ? "secondary" : "default"}
                        className="rounded-full text-xs"
                      >
                        {isUpcoming
                          ? "Upcoming"
                          : exam.type === "LIVE_MODEL_TEST"
                            ? "Live"
                            : "Practice"}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <Clock className="size-3.5" />
                      {exam.durationMin} min
                    </span>
                  </div>
                  <CardTitle className="pt-2 text-lg leading-snug">
                    {exam.title}
                  </CardTitle>
                  <CardDescription>
                    {exam.questionIds.length} Questions · +
                    {formatCentiMarks(exam.marksPerCorrectCenti)} / -
                    {formatCentiMarks(exam.negativeMarkCenti)} marking
                    {isUpcoming && exam.startsAtMs
                      ? ` · Starts ${new Date(exam.startsAtMs).toLocaleString()}`
                      : ""}
                  </CardDescription>
                </CardHeader>

                <CardFooter>
                  {isUpcoming ? (
                    <Button
                      type="button"
                      variant={reminded ? "secondary" : "outline"}
                      className="w-full rounded-full"
                      onClick={() => toggleReminder(exam.id)}
                      aria-pressed={reminded}
                    >
                      <Calendar data-icon="inline-start" />
                      {reminded ? "Marked for later" : "Mark for later"}
                    </Button>
                  ) : (
                    <Button asChild className="w-full rounded-full">
                      <Link href={`/exams/${exam.id}`}>
                        Start Exam <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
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
