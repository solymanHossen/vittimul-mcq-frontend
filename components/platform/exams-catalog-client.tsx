"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { cn } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import type { Exam } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowRight,
  BellRing,
  Calendar,
  Clock,
  FileText,
  PlayCircle,
  Radio,
  Search,
  Target,
  X,
} from "lucide-react"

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
  const [page, setPage] = useResettablePage(
    `${selectedCode}::${tab}::${debouncedSearch}`
  )
  const remindedIds = useWorkspaceStore((s) => s.remindedExamIds)
  const toggleExamReminder = useWorkspaceStore((s) => s.toggleExamReminder)
  const [nowMs] = useState(() => Date.now())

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

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({
      category: selectedCode,
      status: tab,
      q: debouncedSearch,
      page,
      pageSize: 9,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedCode && selectedCode !== "ALL")
        params.set("track", selectedCode)
      params.set("tab", tab)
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

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {/* Compact Header + Search */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs sm:size-11">
            <Radio className="size-5" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                Live Exams
              </h1>
              {counts.live > 0 && (
                <Badge className="rounded-sm border border-destructive/25 bg-destructive-subtle px-2 py-0.5 text-xs font-extrabold text-destructive-text tabular-nums">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-destructive"
                  />
                  {counts.live} Live
                </Badge>
              )}
              {activeCategory && (
                <Badge
                  variant="outline"
                  className="rounded-sm border-category-badge-bg/25 bg-category-badge-subtle px-2 py-0.5 text-xs font-extrabold text-category-badge-subtle-fg"
                >
                  {activeCategory.code}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground sm:text-sm">
              Timed model tests, live merit rankings, and scheduled sessions.
            </p>
          </div>
        </div>

        <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:w-80">
          <InputGroupAddon align="inline-start" className="pl-3">
            <Search className="text-muted-foreground" aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exams..."
            aria-label="Search live exams"
            className="h-full text-sm font-semibold"
          />
          {search && (
            <InputGroupAddon align="inline-end" className="pr-1">
              <InputGroupButton
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </header>

      {examsQuery.isError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-bold">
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

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ExamTab)}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1 rounded-md border border-border bg-muted/50 p-1">
            <TabsTrigger
              value="LIVE"
              className="gap-1.5 rounded-sm px-3 py-1.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs sm:text-sm"
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-destructive"
              />
              Live
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-extrabold text-foreground tabular-nums">
                {counts.live}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="UPCOMING"
              className="gap-1.5 rounded-sm px-3 py-1.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs sm:text-sm"
            >
              Upcoming
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-extrabold text-foreground tabular-nums">
                {counts.upcoming}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="ALL"
              className="gap-1.5 rounded-sm px-3 py-1.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs sm:text-sm"
            >
              All
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-extrabold text-foreground tabular-nums">
                {counts.all}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {activeCategory && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-8 rounded-md font-bold"
            onClick={() => setSelectedCode("ALL")}
          >
            Showing {activeCategory.name}
            <X data-icon="inline-end" aria-hidden="true" />
          </Button>
        )}
      </div>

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
                type="button"
                variant="outline"
                size="sm"
                className="rounded-md font-bold"
                onClick={() => setSelectedCode("ALL")}
              >
                Show All Categories
              </Button>
            ) : search ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-md font-bold"
                onClick={() => setSearch("")}
              >
                Clear Search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-3 transition-opacity xl:grid-cols-2 2xl:grid-cols-3",
            loading && "opacity-60"
          )}
        >
          {exams.map((exam) => {
            const isUpcoming =
              typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
            const isLive = exam.type === "LIVE_MODEL_TEST" && !isUpcoming
            const reminded = remindedIds.includes(exam.id)
            const examCat = getCategoryForExam(exam)
            const categoryLabel =
              examCat?.name ?? exam.categoryName ?? exam.targetTrack
            const questionTotal =
              exam.questionCount ?? exam.questionIds.length

            return (
              <Card
                key={exam.id}
                className="flex min-w-0 flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40"
              >
                <CardHeader className="flex flex-col gap-2 px-3.5 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className="gap-1.5 rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                        <CategoryBrandIcon
                          iconKey={examCat?.brandIcon}
                          className="size-3.5"
                        />
                        {categoryLabel}
                      </Badge>
                      <Badge
                        className={cn(
                          "gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-extrabold",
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
                      {exam.videoLesson && (
                        <Badge
                          className={cn(
                            "gap-1 rounded-sm border px-2 py-0.5 text-xs font-extrabold",
                            exam.requireVideoBeforeExam
                              ? "border-warning/30 bg-warning-subtle text-warning"
                              : "border-primary/25 bg-accent text-accent-text"
                          )}
                        >
                          <PlayCircle className="size-3.5" aria-hidden="true" />
                          {exam.requireVideoBeforeExam
                            ? "Watch First"
                            : "Video Lesson"}
                        </Badge>
                      )}
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-muted-foreground tabular-nums">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {exam.durationMin} min
                    </span>
                  </div>

                  <CardTitle className="font-display text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                    <h2 className="line-clamp-2 text-pretty wrap-anywhere">
                      {exam.title}
                    </h2>
                  </CardTitle>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-3 px-3.5 sm:px-4">
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/35 px-3 py-2 text-xs tabular-nums">
                      <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                        <FileText
                          className="size-3.5 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-extrabold text-foreground">
                            {questionTotal}
                          </strong>{" "}
                          Questions
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 font-bold text-muted-foreground">
                        <Target
                          className="size-3.5 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span className="font-extrabold text-foreground">
                          +{formatCentiMarks(exam.marksPerCorrectCenti)} / −
                          {formatCentiMarks(exam.negativeMarkCenti)}
                        </span>
                      </div>
                    </div>

                    {isUpcoming && exam.startsAtMs && (
                      <p className="inline-flex items-center gap-1.5 rounded-md border border-warning/25 bg-warning-subtle/60 px-2.5 py-1.5 text-xs font-bold text-warning tabular-nums">
                        <Calendar
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {new Date(exam.startsAtMs).toLocaleString()}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-0.5">
                    {isUpcoming ? (
                      <Button
                        type="button"
                        variant={reminded ? "outline-primary" : "outline"}
                        size="sm"
                        className={cn(
                          "h-9 w-full rounded-md text-sm font-extrabold",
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
                        className="h-9 w-full rounded-md text-sm font-extrabold"
                      >
                        <Link href={`/exams/${exam.id}`}>
                          {exam.videoLesson && exam.requireVideoBeforeExam
                            ? "Watch & Start Exam"
                            : "Start Exam"}
                          <ArrowRight
                            data-icon="inline-end"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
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
