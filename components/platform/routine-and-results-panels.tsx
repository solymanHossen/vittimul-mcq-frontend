"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { PrintableOmrDialog } from "@/components/platform/question-tools"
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
  FilterPopover,
  FilterSearchInput,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Play,
  Printer,
  Radio,
  CalendarDays,
  Trophy,
  Zap,
} from "lucide-react"

interface RoutineResponse {
  todayAgenda: TodayAgendaSummary
  items: RoutineExamItem[]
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
  const [expandedSyllabusIds, setExpandedSyllabusIds] = useState<string[]>([])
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

  const routineQuery = useQuery({
    queryKey: queryKeys.routine.list({
      date: dateFilter,
      categories: effectiveCategories,
      subjects: selectedSubjects,
      q: search.trim(),
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (dateFilter) params.set("date", dateFilter)
      if (effectiveCategories.length > 0) {
        params.set("categories", effectiveCategories.join(","))
      }
      if (selectedSubjects.length > 0) {
        params.set("subjects", selectedSubjects.join(","))
      }
      if (search.trim()) params.set("q", search.trim())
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
  const availableDates = routineQuery.data?.availableDates ?? []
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
      {/* Today's Activities Summary Banner */}
      {agenda && (
        <section
          aria-label="Today's activities summary"
          className={cn(
            CARD_SURFACE_CLASS,
            "grid grid-cols-2 gap-3 border-primary/20 p-4 sm:grid-cols-5"
          )}
        >
          <div className="col-span-2 flex flex-col justify-center sm:col-span-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-text uppercase">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Today&apos;s Activities
            </span>
            <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
              {formatDateHeading(agenda.dateIso)}
            </p>
          </div>
          <div className="rounded-lg bg-muted/40 px-3 py-2 text-center tabular-nums">
            <p className="text-[11px] font-bold text-muted-foreground">
              Live Exams
            </p>
            <p className="font-display text-lg font-extrabold text-foreground">
              {agenda.totalLiveExams}
            </p>
          </div>
          <div className="rounded-lg bg-warning-subtle/60 px-3 py-2 text-center tabular-nums">
            <p className="text-[11px] font-bold text-warning">Remaining</p>
            <p className="font-display text-lg font-extrabold text-warning">
              {agenda.remainingLiveExams}
            </p>
          </div>
          <div className="rounded-lg bg-accent/60 px-3 py-2 text-center tabular-nums">
            <p className="text-[11px] font-bold text-accent-text">
              Total Marks
            </p>
            <p className="font-display text-lg font-extrabold text-accent-text">
              {agenda.totalMarks}
            </p>
          </div>
          <div className="rounded-lg bg-muted/40 px-3 py-2 text-center tabular-nums">
            <p className="text-[11px] font-bold text-muted-foreground">
              Total Time
            </p>
            <p className="font-display text-lg font-extrabold text-foreground">
              {Math.floor(agenda.totalDurationMin / 60)}h{" "}
              {agenda.totalDurationMin % 60}m
            </p>
          </div>
        </section>
      )}

      {/* Routine Filter Toolbar: Go to Date + Multi-Category/Subject Filter */}
      <FilterToolbar
        aria-label="Filter exam routine"
        chips={chips}
        onResetAll={() => {
          setDateFilter("")
          setSelectedCategories([])
          setSelectedSubjects([])
          setSearch("")
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Calendar
              className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Go to date"
              className="h-10 w-44 rounded-md pl-9 text-sm font-bold"
            />
          </div>
          {availableDates.slice(0, 4).map((iso) => (
            <Button
              key={iso}
              type="button"
              size="xs"
              variant={dateFilter === iso ? "default" : "outline"}
              onClick={() => setDateFilter(dateFilter === iso ? "" : iso)}
              className="h-9 rounded-md px-2.5 text-xs font-bold tabular-nums"
            >
              {iso.slice(5)}
            </Button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="রুটিন বা সিলেবাস খুঁজুন..."
            ariaLabel="Search routine"
          />

          <FilterPopover
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFilterCount}
            title="ফিল্টার (ক্যাটাগরি ও বিষয়)"
            onClear={() => {
              setSelectedCategories([])
              setSelectedSubjects([])
              setDateFilter("")
            }}
          >
            <Tabs defaultValue="categories" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="categories" className="text-xs font-bold">
                  ক্যাটাগরি ভিত্তিক
                </TabsTrigger>
                <TabsTrigger value="subjects" className="text-xs font-bold">
                  বিষয় ভিত্তিক
                </TabsTrigger>
              </TabsList>
              <TabsContent
                value="categories"
                className="mt-2.5 flex max-h-56 flex-col gap-2 overflow-y-auto pr-1"
              >
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-bold hover:bg-muted/50"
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
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-bold hover:bg-muted/50"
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
          </FilterPopover>
        </div>
      </FilterToolbar>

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
                <h2 className="font-display text-base font-extrabold text-foreground">
                  {formatDateHeading(dateIso)}
                </h2>
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-bold tabular-nums"
                >
                  {dayExams.length} exams
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {dayExams.map((exam) => {
                  const expanded = expandedSyllabusIds.includes(exam.id)
                  const isLaunching = launchingPracticeId === exam.id
                  return (
                    <article
                      key={exam.id}
                      className={cn(
                        CARD_SURFACE_CLASS,
                        CARD_INTERACTIVE_CLASS,
                        "flex flex-col justify-between gap-4 p-4 transition-colors"
                      )}
                    >
                      <div className="flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                              {exam.categoryName}
                            </Badge>
                            {exam.supportsOmr && (
                              <Badge
                                variant="warning"
                                className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                              >
                                OMR
                              </Badge>
                            )}
                            {exam.seasonTag && (
                              <Badge
                                variant="outline"
                                className="rounded-sm px-2 py-0.5 text-xs font-bold"
                              >
                                <Trophy
                                  className="mr-1 size-3 text-warning"
                                  aria-hidden="true"
                                />
                                {exam.seasonTag}
                              </Badge>
                            )}
                          </div>

                          <Badge
                            className={cn(
                              "gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-extrabold",
                              exam.scheduleStatus === "LIVE"
                                ? "border-destructive/30 bg-destructive-subtle text-destructive-text"
                                : exam.scheduleStatus === "UPCOMING"
                                  ? "border-warning/30 bg-warning-subtle text-warning"
                                  : "border-border bg-muted text-muted-foreground"
                            )}
                          >
                            {exam.scheduleStatus === "LIVE" && (
                              <Radio
                                className="size-3 animate-pulse"
                                aria-hidden="true"
                              />
                            )}
                            {exam.scheduleStatus === "LIVE"
                              ? "Live"
                              : exam.scheduleStatus === "UPCOMING"
                                ? "Upcoming"
                                : "Completed"}
                          </Badge>
                        </div>

                        <h3 className="font-display text-base leading-snug font-extrabold text-foreground sm:text-lg">
                          {exam.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-muted-foreground tabular-nums">
                          <span className="flex items-center gap-1">
                            <FileText className="size-3.5" aria-hidden="true" />
                            Total marks: {exam.totalMarks} ({exam.questionCount}{" "}
                            Qs)
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3.5" aria-hidden="true" />
                            Duration: {exam.durationMin}m
                          </span>
                        </div>

                        {exam.syllabusSummary && (
                          <div className="text-xs leading-relaxed text-muted-foreground">
                            <p className={cn(!expanded && "line-clamp-2")}>
                              {exam.syllabusSummary}
                            </p>
                            {exam.syllabusSummary.length > 90 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSyllabusIds((prev) =>
                                    prev.includes(exam.id)
                                      ? prev.filter((x) => x !== exam.id)
                                      : [...prev, exam.id]
                                  )
                                }
                                className="mt-0.5 font-extrabold text-accent-text hover:underline"
                              >
                                {expanded ? "Show Less" : "Show More"}
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Button
                            asChild
                            variant="outline"
                            size="xs"
                            className="h-8 rounded-full border-warning/30 bg-warning-subtle/50 px-3 text-xs font-extrabold text-warning hover:bg-warning-subtle"
                          >
                            <Link
                              href={`/study-materials?examId=${exam.id}&view=resources`}
                            >
                              <BookOpen
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Study materials ({Math.max(1, exam.studyMaterialCount)})
                            </Link>
                          </Button>
                          {exam.userAttempted && (
                            <Badge
                              variant="success"
                              className="gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
                            >
                              <CheckCircle2
                                className="size-3"
                                aria-hidden="true"
                              />
                              Attempted
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isLaunching}
                          onClick={() => void handleQuickPracticeForExam(exam)}
                          className="h-10 rounded-md text-xs font-extrabold sm:text-sm"
                        >
                          {isLaunching ? (
                            <Spinner data-icon="inline-start" />
                          ) : (
                            <Zap data-icon="inline-start" aria-hidden="true" />
                          )}
                          প্র্যাকটিস কুইজ
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          disabled={exam.scheduleStatus === "UPCOMING"}
                          onClick={() => {
                            setChosenMode("IN_APP")
                            setModeExam(exam)
                          }}
                          className="h-10 rounded-md text-xs font-extrabold sm:text-sm"
                        >
                          <Play data-icon="inline-start" aria-hidden="true" />
                          {exam.scheduleStatus === "UPCOMING"
                            ? "Upcoming"
                            : exam.userInProgress
                              ? "Resume Exam"
                              : "লাইভ পরীক্ষা দিন"}
                        </Button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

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

  const resultsQuery = useQuery({
    queryKey: queryKeys.results.list({
      category: selectedCode,
      q: search.trim(),
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      if (search.trim()) params.set("q", search.trim())
      const qs = params.toString()
      const res = await api.get<{ results: CentralResultItem[] }>(
        qs ? `/results?${qs}` : "/results",
        { signal }
      )
      return res.data.results ?? []
    },
  })

  const results = resultsQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <FilterToolbar aria-label="Search past results">
        <FilterSearchInput
          value={search}
          onChange={setSearch}
          placeholder="রেজাল্ট বা পরীক্ষার নাম খুঁজুন..."
          ariaLabel="Search exam results"
        />
      </FilterToolbar>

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
    </div>
  )
}
