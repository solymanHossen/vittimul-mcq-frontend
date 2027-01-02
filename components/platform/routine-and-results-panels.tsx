"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { PaginationBar } from "@/components/ui/pagination-bar"
import type { PaginationMeta } from "@/lib/pagination"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { ExamSectionSwitcher } from "@/components/platform/exam-section-switcher"
import { PrintableOmrDialog } from "@/components/platform/question-tools"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { cn } from "@/lib/utils"
import type {
  CentralResultItem,
  Exam,
  ExamModeType,
  RoutineExamItem,
  Subject,
  TodayAgendaSummary,
} from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterField,
  UnifiedFilterBar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Printer,
} from "lucide-react"

interface RoutineResponse {
  todayAgenda: TodayAgendaSummary
  items: RoutineExamItem[]
  pagination?: PaginationMeta
  availableDates: string[]
}

function formatDateHeading(iso: string): string {
  const parts = iso.split("-").map(Number)
  if (parts.length !== 3) return iso
  const date = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!))
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

/* -------------------------------------------------------------------------- */
/* 1. Global Routine Calendar + Today's Activities + Multi-Filter             */
/* -------------------------------------------------------------------------- */

export function ExamRoutinePanel() {
  const router = useRouter()
  const { categories, selectedCode } = useWorkspaceCategory()
  const [dateFilter, setDateFilter] = useState("")
  const [search, setSearch] = useState("")
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [launchingPracticeId, setLaunchingPracticeId] = useState<string | null>(
    null
  )
  const [modeExam, setModeExam] = useState<RoutineExamItem | null>(null)
  const [chosenMode, setChosenMode] = useState<ExamModeType>("IN_APP")
  const [omrPrintExam, setOmrPrintExam] = useState<RoutineExamItem | null>(null)

  const subjectsQuery = useQuery({
    queryKey: ["routine-subjects-list"],
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ subjects?: Subject[]; allSubjects?: Subject[] }>(
        "/curriculum?pageSize=30",
        { signal }
      )
      return res.data.allSubjects ?? res.data.subjects ?? []
    },
  })

  const effectiveCategories = useMemo(() => {
    if (selectedCategories.length > 0) return selectedCategories
    if (selectedCode && selectedCode !== "ALL") return [selectedCode]
    return []
  }, [selectedCategories, selectedCode])

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(JSON.stringify([dateFilter, effectiveCategories, selectedSubjects, debouncedSearch]))

  const routineQuery = useQuery({
    queryKey: queryKeys.routine.list({
      date: dateFilter,
      categories: effectiveCategories,
      subjects: selectedSubjects,
      q: debouncedSearch,
      page, pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), pageSize: "12" })
      if (dateFilter) params.set("date", dateFilter)
      if (effectiveCategories.length > 0) {
        params.set("categories", effectiveCategories.join(","))
      }
      if (selectedSubjects.length > 0) {
        params.set("subjects", selectedSubjects.join(","))
      }
      if (debouncedSearch) params.set("q", debouncedSearch)
      const qs = params.toString()
      const res = await api.get<RoutineResponse>(
        qs ? `/routine?${qs}` : "/routine",
        { signal }
      )
      return res.data
    },
  })

  const agenda = routineQuery.data?.todayAgenda
  const items = useMemo(
    () => routineQuery.data?.items ?? [],
    [routineQuery.data?.items]
  )
  const subjects = subjectsQuery.data ?? []

  const groupedByDate = useMemo(() => {
    const map = new Map<string, RoutineExamItem[]>()
    for (const item of items) {
      const arr = map.get(item.dateIso) ?? []
      arr.push(item)
      map.set(item.dateIso, arr)
    }
    return Array.from(map.entries())
  }, [items])

  const toggleCat = (code: string) => {
    setSelectedCategories((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }
  const toggleSub = (id: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    )
  }

  const activeFilterCount =
    selectedCategories.length + selectedSubjects.length + (dateFilter ? 1 : 0)

  const chips: ActiveFilterChip[] = []
  if (dateFilter) {
    chips.push({
      key: "date",
      label: `Date: ${dateFilter}`,
      onClear: () => setDateFilter(""),
    })
  }
  if (selectedCategories.length > 0) {
    chips.push({
      key: "cats",
      label: `${selectedCategories.length} categories`,
      onClear: () => setSelectedCategories([]),
    })
  }
  if (selectedSubjects.length > 0) {
    chips.push({
      key: "subs",
      label: `${selectedSubjects.length} subjects`,
      onClear: () => setSelectedSubjects([]),
    })
  }

  const handleQuickPracticeForExam = async (exam: RoutineExamItem) => {
    setLaunchingPracticeId(exam.id)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        subjectId: exam.subjectId ?? undefined,
        maxQuestions: Math.min(20, Math.max(5, exam.questionCount)),
        title: `Practice Quiz: ${exam.title}`.slice(0, 160),
      })
      router.push(`/exams/${res.data.exam.id}`)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "প্র্যাকটিস কুইজ শুরু করা যায়নি।"
      )
    } finally {
      setLaunchingPracticeId(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {agenda && (
        <section aria-label="Today's activities summary" className={cn(CARD_SURFACE_CLASS, "@container/agenda rounded-2xl p-4 shadow-none")}>
          <div className="flex flex-col gap-4 @min-[52rem]/agenda:flex-row @min-[52rem]/agenda:items-center @min-[52rem]/agenda:gap-8">
            <div className="shrink-0">
              <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground">Today&apos;s activities</h2>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">{formatDateHeading(agenda.dateIso)}</p>
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-x-5 gap-y-4 @min-[32rem]/agenda:grid-cols-4">
              {[
                { label: "Live exams", value: agenda.totalLiveExams },
                { label: "Remaining", value: agenda.remainingLiveExams },
                { label: "Total marks", value: agenda.totalMarks },
                { label: "Total time", value: `${Math.floor(agenda.totalDurationMin / 60)}h ${agenda.totalDurationMin % 60}m` },
              ].map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground tabular-nums sm:text-3xl">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {/* Unified Single-Line Routine Toolbar (Phone) + Full Toolbar (Desktop) */}
      <UnifiedFilterBar
        aria-label="Filter exam routine"
        foldSearchOnMobile
        chips={chips}
        onResetAll={() => {
          setDateFilter("")
          setSelectedCategories([])
          setSelectedSubjects([])
          setSearch("")
        }}
        leading={
          <div className="flex min-w-0 flex-1 items-center gap-1.5 md:flex-none md:gap-2">
            <ExamSectionSwitcher section="ROUTINE" className="md:hidden" />
            <div
              role="group"
              aria-label="Routine dates"
              className="inline-flex h-10 min-w-0 flex-1 items-center gap-0.5 rounded-full border border-border/70 bg-muted/70 p-0.5 md:flex-none md:gap-1 md:p-1"
            >
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={!dateFilter}
                onClick={() => setDateFilter("")}
                className={cn(
                  "h-full min-h-0! flex-1 rounded-full px-2.5 text-xs font-extrabold md:h-8 md:flex-none md:px-3.5 md:text-[13px]",
                  !dateFilter
                    ? "border border-primary/25 bg-surface-elevated text-accent-text shadow-xs md:border-transparent md:text-foreground"
                    : "text-foreground/75 hover:bg-transparent hover:text-foreground"
                )}
              >
                All dates
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={dateFilter === agenda?.dateIso}
                disabled={!agenda}
                onClick={() => agenda && setDateFilter(agenda.dateIso)}
                className={cn(
                  "h-full min-h-0! flex-1 rounded-full px-2.5 text-xs font-extrabold md:h-8 md:flex-none md:px-3.5 md:text-[13px]",
                  dateFilter === agenda?.dateIso
                    ? "border border-primary/25 bg-surface-elevated text-accent-text shadow-xs md:border-transparent md:text-foreground"
                    : "text-foreground/75 hover:bg-transparent hover:text-foreground"
                )}
              >
                Today
              </Button>
            </div>
          </div>
        }
        desktopExtra={
          <DatePicker
            value={dateFilter}
            onChange={setDateFilter}
            placeholder="Go to date"
            aria-label="Go to date"
            className="h-10 w-44 rounded-full text-sm font-bold"
          />
        }
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search exams or syllabus…",
          ariaLabel: "Search routine",
        }}
        filters={{
          open: filtersOpen,
          onOpenChange: setFiltersOpen,
          activeCount: activeFilterCount,
          title: "Filter exams",
          mobileTitle: "Search & Filter Routine",
          mobileDescription: "Pick a date or filter by category and subject.",
          onClear: () => {
            setSelectedCategories([])
            setSelectedSubjects([])
            setDateFilter("")
          },
          content: (
            <Tabs defaultValue="categories" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="categories" className="text-sm font-bold">
                  ক্যাটাগরি
                </TabsTrigger>
                <TabsTrigger value="subjects" className="text-sm font-bold">
                  বিষয়
                </TabsTrigger>
              </TabsList>
              <TabsContent
                value="categories"
                className="mt-2.5 flex max-h-56 flex-col gap-2 overflow-y-auto pr-1"
              >
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2.5 text-sm font-bold hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={selectedCategories.includes(cat.code)}
                      onCheckedChange={() => toggleCat(cat.code)}
                    />
                    <span className="truncate">{cat.name}</span>
                  </label>
                ))}
              </TabsContent>
              <TabsContent
                value="subjects"
                className="mt-2.5 flex max-h-56 flex-col gap-2 overflow-y-auto pr-1"
              >
                {subjects.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2.5 text-sm font-bold hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={selectedSubjects.includes(sub.id)}
                      onCheckedChange={() => toggleSub(sub.id)}
                    />
                    <span className="truncate">{sub.name}</span>
                  </label>
                ))}
              </TabsContent>
            </Tabs>
          ),
          mobileContent: (
            <>
              <FilterField label="Date">
                <DatePicker
                  value={dateFilter}
                  onChange={setDateFilter}
                  placeholder="Go to date"
                  aria-label="Go to date"
                  className="h-10 rounded-full text-sm font-bold"
                />
              </FilterField>
              <Tabs defaultValue="categories" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="categories" className="text-sm font-bold">
                    ক্যাটাগরি
                  </TabsTrigger>
                  <TabsTrigger value="subjects" className="text-sm font-bold">
                    বিষয়
                  </TabsTrigger>
                </TabsList>
                <TabsContent
                  value="categories"
                  className="mt-2.5 flex max-h-48 flex-col gap-2 overflow-y-auto pr-1"
                >
                  {categories.map((cat) => (
                    <label
                      key={cat.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-sm font-bold hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={selectedCategories.includes(cat.code)}
                        onCheckedChange={() => toggleCat(cat.code)}
                      />
                      <span className="truncate">{cat.name}</span>
                    </label>
                  ))}
                </TabsContent>
                <TabsContent
                  value="subjects"
                  className="mt-2.5 flex max-h-48 flex-col gap-2 overflow-y-auto pr-1"
                >
                  {subjects.map((sub) => (
                    <label
                      key={sub.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-sm font-bold hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={selectedSubjects.includes(sub.id)}
                        onCheckedChange={() => toggleSub(sub.id)}
                      />
                      <span className="truncate">{sub.name}</span>
                    </label>
                  ))}
                </TabsContent>
              </Tabs>
            </>
          ),
        }}
      />

      {/* Date-Grouped Routine Cards */}
      {routineQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
      ) : routineQuery.isError ? (
        <EmptyState
          icon={<Calendar aria-hidden="true" />}
          title="রুটিন লোড করা যায়নি"
          description={
            routineQuery.error instanceof ApiError
              ? routineQuery.error.message
              : "নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।"
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void routineQuery.refetch()}
              className="rounded-md font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={<Calendar aria-hidden="true" />}
          title="এই তারিখে কোনো রুটিন পরীক্ষা নেই"
          description="অন্য তারিখ সিলেক্ট করুন অথবা ফিল্টার রিসেট করে সব চলমান পরীক্ষা দেখুন।"
        />
      ) : (
        <div className="flex flex-col gap-6">
          {groupedByDate.map(([dateIso, dayExams]) => (
            <section key={dateIso} className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-border/70 pb-2">
                <h2 className="font-display text-lg font-extrabold text-foreground sm:text-xl">
                  {formatDateHeading(dateIso)}
                </h2>
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-bold tabular-nums"
                >
                  {dayExams.length} exams on this page
                </Badge>
              </div>

              <div className="@container/routine-view overflow-hidden rounded-2xl border border-border bg-surface-elevated">
                <Table className="@max-[64rem]/routine-view:block">
                  <TableHeader className="@max-[64rem]/routine-view:sr-only">
                    <TableRow className="bg-muted/35 hover:bg-muted/35">
                      <TableHead className="w-[45%] px-5 text-sm font-bold">Exam</TableHead>
                      <TableHead className="text-sm font-bold">Details</TableHead>
                      <TableHead className="text-sm font-bold">Status</TableHead>
                      <TableHead className="px-5 text-right text-sm font-bold">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="@max-[64rem]/routine-view:grid @max-[64rem]/routine-view:grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
                    {dayExams.map((exam) => {
                      const isLaunching = launchingPracticeId === exam.id
                      return (
                        <TableRow key={exam.id} className="@max-[64rem]/routine-view:flex @max-[64rem]/routine-view:min-w-0 @max-[64rem]/routine-view:flex-col @max-[64rem]/routine-view:gap-3 @max-[64rem]/routine-view:p-4 @max-[64rem]/routine-view:[&>td]:p-0">
                          <TableCell className="px-5 py-4 whitespace-normal">
                            <h3 className="font-display text-lg leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground">{exam.title}</h3>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-muted-foreground">
                              <span>{exam.categoryName}</span>
                              {exam.supportsOmr && <span>· OMR</span>}
                              {exam.seasonTag && <span>· {exam.seasonTag}</span>}
                            </p>
                            <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1">
                              <Link href={`/study-materials?examId=${exam.id}&view=resources`} className="inline-flex min-h-8 items-center gap-1.5 rounded-sm text-sm font-bold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                                <BookOpen className="size-4" aria-hidden="true" />
                                Study materials{exam.studyMaterialCount > 0 ? ` (${exam.studyMaterialCount})` : ""}
                              </Link>
                              {exam.syllabusSummary && (
                                <details>
                                  <summary className="min-h-8 cursor-pointer py-1 text-sm font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">Syllabus</summary>
                                  <p className="max-w-xl py-2 text-sm leading-relaxed text-muted-foreground">{exam.syllabusSummary}</p>
                                </details>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-4 whitespace-normal text-sm font-semibold text-muted-foreground tabular-nums">
                            <div className="flex flex-col gap-1 @max-[64rem]/routine-view:flex-row @max-[64rem]/routine-view:flex-wrap @max-[64rem]/routine-view:gap-x-4">
                              <span><strong className="font-bold text-foreground">{exam.questionCount}</strong> questions · {exam.totalMarks} marks</span>
                              <span><strong className="font-bold text-foreground">{exam.durationMin}</strong> min</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={cn("inline-flex items-center gap-1.5 text-sm font-bold", exam.scheduleStatus === "LIVE" ? "text-destructive-text" : "text-muted-foreground")}>
                                {exam.scheduleStatus === "LIVE" && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
                                {exam.scheduleStatus === "LIVE" ? "Live" : exam.scheduleStatus === "UPCOMING" ? "Upcoming" : "Completed"}
                              </span>
                              {exam.userAttempted && <span className="text-xs font-semibold text-success">Attempted</span>}
                            </div>
                          </TableCell>
                          <TableCell className="px-5 py-4 @max-[64rem]/routine-view:mt-auto">
                            <div className="flex flex-wrap items-center justify-end gap-2 @max-[64rem]/routine-view:justify-start">
                              <SaveToPreparationButton
                                item={{ kind: "EXAM", examId: exam.id }}
                                title={exam.title}
                              />
                              <Button type="button" variant="outline" size="sm" disabled={isLaunching} onClick={() => void handleQuickPracticeForExam(exam)} className="h-11 rounded-lg px-3 text-sm font-bold @max-[64rem]/routine-view:flex-1">
                                {isLaunching && <Spinner data-icon="inline-start" />}প্র্যাকটিস কুইজ
                              </Button>
                              <Button type="button" size="sm" disabled={exam.scheduleStatus === "UPCOMING"} onClick={() => { setChosenMode("IN_APP"); setModeExam(exam) }} className="h-11 rounded-lg px-4 text-sm font-extrabold @max-[64rem]/routine-view:flex-1">
                                {exam.scheduleStatus === "UPCOMING" ? "Upcoming" : exam.userInProgress ? "Resume Exam" : "লাইভ পরীক্ষা দিন"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </section>
          ))}
        </div>
      )}

      {!routineQuery.isError && <PaginationBar pagination={routineQuery.data?.pagination} onPageChange={setPage} loading={routineQuery.isFetching} />}

      {/* Pre-Exam Mode Selector Modal (In-App vs OMR) */}
      <Dialog
        open={Boolean(modeExam)}
        onOpenChange={(open) => {
          if (!open) setModeExam(null)
        }}
      >
        <DialogContent className="rounded-xl border border-border bg-surface-elevated p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              আপনি কীভাবে পরীক্ষা দিতে চান?
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold">
              {modeExam?.title}
            </DialogDescription>
          </DialogHeader>

          {modeExam && (
            <div className="flex flex-col gap-3 py-1">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setChosenMode("IN_APP")}
                  className={cn(
                    "rounded-lg border p-3.5 text-left transition-colors",
                    chosenMode === "IN_APP"
                      ? "border-primary bg-accent/65 text-foreground"
                      : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <p className="font-display text-sm font-extrabold">In-App</p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    সময়: {modeExam.durationMin} মিনিট
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setChosenMode("OMR")}
                  className={cn(
                    "rounded-lg border p-3.5 text-left transition-colors",
                    chosenMode === "OMR"
                      ? "border-primary bg-accent/65 text-foreground"
                      : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <p className="font-display text-sm font-extrabold">
                    OMR Mode
                  </p>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    সময়: {modeExam.durationMin + modeExam.omrExtraMin} মিনিট (+
                    {modeExam.omrExtraMin}m)
                  </p>
                </button>
              </div>

              <div className="rounded-md bg-muted/40 px-3.5 py-2.5 text-xs font-semibold text-muted-foreground tabular-nums">
                প্রশ্ন সংখ্যা: {modeExam.questionCount} টি · সঠিক +
                {formatCentiMarks(modeExam.marksPerCorrectCenti)} · ভুল −
                {formatCentiMarks(modeExam.negativeMarkCenti)}
              </div>

              {chosenMode === "OMR" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOmrPrintExam(modeExam)}
                  className="h-9 w-full rounded-md text-xs font-bold"
                >
                  <Printer data-icon="inline-start" aria-hidden="true" />
                  প্রিন্টেবল OMR শিট প্রিভিউ / ডাউনলোড
                </Button>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModeExam(null)}
              className="rounded-md font-bold"
            >
              না
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (!modeExam) return
                const target =
                  chosenMode === "OMR"
                    ? `/exams/${modeExam.id}?mode=omr`
                    : `/exams/${modeExam.id}`
                setModeExam(null)
                router.push(target)
              }}
              className="rounded-md font-extrabold"
            >
              হ্যাঁ, শুরু করুন
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintableOmrDialog
        open={Boolean(omrPrintExam)}
        onOpenChange={(open) => {
          if (!open) setOmrPrintExam(null)
        }}
        totalQuestions={omrPrintExam?.questionCount ?? 200}
        examTitle={omrPrintExam?.title ?? "Vittimul MCQ OMR Sheet"}
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. Central My Results & Mark Sheets History Panel                          */
/* -------------------------------------------------------------------------- */

export function CentralResultsPanel() {
  const { selectedCode } = useWorkspaceCategory()
  const [search, setSearch] = useState("")

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(`${selectedCode}::${debouncedSearch}`)
  const resultsQuery = useQuery({
    queryKey: queryKeys.results.list({
      category: selectedCode,
      q: debouncedSearch,
      page, pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), pageSize: "12" })
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      if (debouncedSearch) params.set("q", debouncedSearch)
      const qs = params.toString()
      const res = await api.get<{ results: CentralResultItem[]; pagination?: PaginationMeta }>(
        qs ? `/results?${qs}` : "/results",
        { signal }
      )
      return res.data
    },
  })

  const results = resultsQuery.data?.results ?? []

  return (
    <div className="flex flex-col gap-4">
      <UnifiedFilterBar
        aria-label="Search past results"
        leading={<ExamSectionSwitcher section="RESULTS" className="md:hidden" />}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "রেজাল্ট বা পরীক্ষার নাম খুঁজুন...",
          ariaLabel: "Search exam results",
        }}
      />

      {resultsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : resultsQuery.isError ? (
        <EmptyState
          icon={<Award aria-hidden="true" />}
          title="রেজাল্ট তালিকা লোড করা যায়নি"
          description={
            resultsQuery.error instanceof ApiError
              ? resultsQuery.error.message
              : "নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।"
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void resultsQuery.refetch()}
              className="rounded-md font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Award aria-hidden="true" />}
          title="এখনো কোনো পরীক্ষার রেজাল্ট জমা হয়নি"
          description="যেকোনো লাইভ মডেল টেস্ট বা আর্কাইভ পরীক্ষা দিলে আপনার বিষয়ভিত্তিক মার্কশিট এখানে সংরক্ষিত হবে।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {results.map((r) => (
            <article
              key={r.attemptId}
              className={cn(
                CARD_SURFACE_CLASS,
                CARD_INTERACTIVE_CLASS,
                "flex flex-col justify-between gap-4 p-4 transition-colors"
              )}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="accent"
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {r.categoryName}
                    </Badge>
                    {r.examMode === "OMR" && (
                      <Badge
                        variant="warning"
                        className="rounded-sm text-xs font-extrabold"
                      >
                        OMR
                      </Badge>
                    )}
                  </div>
                  {r.passed !== null && (
                    <Badge
                      variant={r.passed ? "success" : "warning"}
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {r.passed ? "Passed Cutoff ✓" : "Below Cutoff"}
                    </Badge>
                  )}
                </div>

                <h3 className="font-display text-base font-extrabold text-foreground">
                  {r.examTitle}
                </h3>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-center tabular-nums">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      Marks
                    </p>
                    <p className="font-display text-base font-extrabold text-accent-text">
                      {formatCentiMarks(r.finalScoreCenti)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      Cutoff
                    </p>
                    <p className="font-display text-base font-extrabold text-foreground">
                      {r.cutoffMarkCenti !== null
                        ? formatCentiMarks(r.cutoffMarkCenti)
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      Accuracy
                    </p>
                    <p className="font-display text-base font-extrabold text-success">
                      {r.accuracyPct}%
                    </p>
                  </div>
                </div>

                {r.subjectPreview.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.subjectPreview.map((sp) => (
                      <span
                        key={sp.subjectName}
                        className="rounded-sm border border-border/70 bg-muted/35 px-2 py-0.5 text-[11px] font-bold text-muted-foreground tabular-nums"
                      >
                        {sp.subjectName}: {formatCentiMarks(sp.marksCenti)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-3">
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                  {r.totalCorrect}✓ · {r.totalWrong}✗ · {r.totalSkipped} skipped
                </span>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-md px-3 text-xs font-extrabold"
                >
                  <Link href={`/exams/${r.examId}?attemptId=${r.attemptId}`}>
                    Full Mark Sheet
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {!resultsQuery.isError && <PaginationBar pagination={resultsQuery.data?.pagination} onPageChange={setPage} loading={resultsQuery.isFetching} />}
    </div>
  )
}
