"use client"


import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useMemo, useRef, useState } from "react"
import { Controller, useWatch } from "react-hook-form"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"
import { cn } from "@/lib/utils"
import { getSubjectVisual } from "@/lib/subject-icons"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  quickPracticeSessionFormSchema,
  type QuickPracticeSessionFormValues,
} from "@/lib/validators/forms"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { PageHeader } from "@/components/ui/page-header"
import type { Exam, Subject, Topic, TopicMastery } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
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
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Flame,
  Layers,
  Play,
  Search,
  ChevronDown,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react"

interface ShellStreakSummary {
  streakDays?: number
}

interface CurriculumPayload {
  subjects: Subject[]
  topics: Topic[]
  topicMastery: TopicMastery[]
  pagination?: PaginationMeta
}

interface TestModalTarget {
  title: string
  subjectId?: string
  topicId?: string
  showSelectors?: boolean
}

type SprintDifficulty = "ALL" | "1" | "3" | "4"
type SprintMode = "TIMED" | "UNTIMED" | "WEAK"

const SPRINT_COUNTS = [5, 10, 20, 30] as const
const CHAPTER_SPRINT_COUNTS = [5, 15, 25] as const
const QUESTION_PRESETS = [5, 10, 15, 25, 50] as const

const DIFFICULTY_OPTIONS: Array<{ value: SprintDifficulty; label: string }> = [
  { value: "ALL", label: "Mixed" },
  { value: "1", label: "Easy" },
  { value: "3", label: "Medium" },
  { value: "4", label: "Hard" },
]

const SMART_PRESETS = [
  {
    key: "preset_weak",
    title: "Weak topics",
    hint: "15 questions · 12 min",
    icon: Target,
    mode: "FIX_IT_CUSTOM" as const,
    count: 15,
    durationMin: 12,
  },
  {
    key: "preset_pace",
    title: "Exam pace",
    hint: "25 questions · 19 min",
    icon: Clock,
    mode: "CUSTOM_PRACTICE" as const,
    count: 25,
    durationMin: 19,
  },
] as const

function getSubjects(graph: CurriculumPayload | null) {
  if (!graph) return []
  return graph.subjects.map((subject) => {
    const topics = graph.topics.filter(
      (topic) => topic.subjectId === subject.id
    )
    const ids = new Set(topics.map((topic) => topic.id))
    const mastery = graph.topicMastery.filter(
      (item) => ids.has(item.topicId) && item.totalAnswered > 0
    )
    return {
      ...subject,
      topics,
      hasMastery: mastery.length > 0,
      avgMastery: mastery.length
        ? Math.round(
            mastery.reduce((sum, item) => sum + item.masteryScore, 0) /
              mastery.length
          )
        : 0,
    }
  })
}

function getMasteryTone(score: number): {
  textClass: string
  barClass: string
  iconToneClass: string
} {
  if (score >= 70) {
    return {
      textClass: "text-success",
      barClass: "bg-success",
      iconToneClass: "bg-success-subtle text-success",
    }
  }
  if (score >= 60) {
    return {
      textClass: "text-warning",
      barClass: "bg-warning",
      iconToneClass: "bg-warning-subtle text-warning",
    }
  }
  return {
    textClass: "text-destructive-text",
    barClass: "bg-destructive",
    iconToneClass: "bg-destructive-subtle text-destructive-text",
  }
}

function getSprintMinutes(count: number): number {
  return Math.max(5, Math.min(180, Math.round(count * 0.75)))
}

export function QuickPracticeClient({
  initialSearch = "",
  initialSubjectId,
  initialTopicId,
  initialCount,
  initialDifficulty,
}: {
  initialSearch?: string
  initialSubjectId?: string
  initialTopicId?: string
  initialCount?: number
  initialDifficulty?: string
}) {
  const router = useRouter()
  const [search, setSearch] = useState(initialSearch)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(debouncedSearch)
  const [chapterSearch, setChapterSearch] = useState("")
  const [chapterSprintCount, setChapterSprintCount] = useState<number>(() =>
    initialCount &&
    (CHAPTER_SPRINT_COUNTS as readonly number[]).includes(initialCount)
      ? initialCount
      : 5
  )
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    () => (initialSubjectId && initialTopicId ? initialSubjectId : null)
  )
  const [activeSprint, setActiveSprint] = useState<number>(() =>
    initialCount && (SPRINT_COUNTS as readonly number[]).includes(initialCount)
      ? initialCount
      : 10
  )
  const [sprintSubjectId, setSprintSubjectId] = useState<string>(
    () => initialSubjectId || "ALL"
  )
  const [sprintDifficulty, setSprintDifficulty] = useState<SprintDifficulty>(
    () =>
      initialDifficulty === "1" ||
      initialDifficulty === "3" ||
      initialDifficulty === "4"
        ? initialDifficulty
        : initialDifficulty === "5"
          ? "4"
          : "ALL"
  )
  const launchLock = useRef(false)
  const [sprintMode, setSprintMode] = useState<SprintMode>("TIMED")

  const [modalTarget, setModalTarget] = useState<TestModalTarget | null>(null)
  const [quickLaunchingId, setQuickLaunchingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState("")

  const practiceForm = useZodForm<QuickPracticeSessionFormValues>(
    quickPracticeSessionFormSchema,
    {
      defaultValues: {
        subjectId: "ALL",
        topicId: "ALL",
        difficulty: "ALL",
        questionCount: "20",
      },
    }
  )
  const watchedModalSubjectId = useWatch({
    control: practiceForm.control,
    name: "subjectId",
  })
  const watchedQuestionCount = useWatch({
    control: practiceForm.control,
    name: "questionCount",
  })

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({
      q: debouncedSearch,
      page,
      pageSize: 8,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "8",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      const res = await api.get<CurriculumPayload>(
        `/curriculum?${params.toString()}`,
        { signal }
      )
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  // Keep launch choices independent from paginated browse/search results.
  const catalogQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) =>
      (await api.get<CurriculumPayload>("/curriculum", { signal })).data,
    staleTime: 5 * 60 * 1000,
  })

  // Reuse the shell summary already cached by WorkspaceShell (no duplicate fetch).
  const shellQuery = useQuery({
    queryKey: queryKeys.workspaceSummary(true),
    queryFn: async ({ signal }) => {
      const res = await api.get<ShellStreakSummary>(
        "/workspace/summary?shell=true",
        { signal }
      )
      return res.data
    },
    staleTime: 60 * 1000,
  })

  const data = curriculumQuery.data ?? null
  const loading = curriculumQuery.isPending && !curriculumQuery.data
  const fetching = curriculumQuery.isFetching

  const masteryByTopic = useMemo(() => {
    const map = new Map<string, number>()
    if (!data) return map
    for (const m of data.topicMastery.filter(
      (item) => item.totalAnswered > 0
    )) {
      map.set(m.topicId, m.masteryScore)
    }
    return map
  }, [data])

  const subjects = useMemo(() => getSubjects(data), [data])
  const catalog = catalogQuery.data ?? data
  const launchSubjects = useMemo(() => getSubjects(catalog), [catalog])

  const selectedSubject = useMemo(
    () =>
      (launchSubjects.find((s) => s.id === selectedSubjectId) ??
        subjects.find((s) => s.id === selectedSubjectId)) ||
      null,
    [launchSubjects, subjects, selectedSubjectId]
  )

  const sprintSubject = useMemo(
    () => launchSubjects.find((s) => s.id === sprintSubjectId) ?? null,
    [launchSubjects, sprintSubjectId]
  )

  const filteredChapters = useMemo(() => {
    if (!selectedSubject) return []
    const q = chapterSearch.trim().toLowerCase()
    return selectedSubject.topics.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    )
  }, [selectedSubject, chapterSearch])

  const modalTopics = useMemo(() => {
    if (!catalog) return []
    if (watchedModalSubjectId === "ALL") return catalog.topics
    return catalog.topics.filter((t) => t.subjectId === watchedModalSubjectId)
  }, [catalog, watchedModalSubjectId])

  const openModal = (target: TestModalTarget, defaultCount = activeSprint) => {
    setErrorMsg("")
    practiceForm.reset({
      subjectId: target.subjectId ?? "ALL",
      topicId: target.topicId ?? "ALL",
      difficulty: "ALL",
      questionCount: String(defaultCount),
    })
    setModalTarget(target)
  }

  const handleInstantLaunch = async (
    key: string,
    params: {
      subjectId?: string
      topicId?: string
      difficulty?: number
      durationMin?: number
      mode?: "CUSTOM_PRACTICE" | "FIX_IT_CUSTOM"
      maxQuestions: number
      title: string
    }
  ) => {
    if (launchLock.current) return
    launchLock.current = true
    setErrorMsg("")
    setQuickLaunchingId(key)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: params.mode ?? "CUSTOM_PRACTICE",
        subjectId: params.subjectId,
        topicId: params.topicId,
        difficulty: params.difficulty,
        durationMin: params.durationMin,
        maxQuestions: params.maxQuestions,
        title: params.title,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Unable to start practice. Try again."
      setErrorMsg(message)
      toast.error(message)
    } finally {
      launchLock.current = false
      setQuickLaunchingId(null)
    }
  }

  const handleStartPractice = async (
    values: QuickPracticeSessionFormValues
  ) => {
    if (!modalTarget || launchLock.current) return
    launchLock.current = true
    setQuickLaunchingId("custom_test")
    const clamped = Math.max(
      1,
      Math.min(100, Number(values.questionCount) || 15)
    )
    setErrorMsg("")
    try {
      const resolvedSubject = modalTarget.showSelectors
        ? values.subjectId !== "ALL"
          ? values.subjectId
          : undefined
        : modalTarget.subjectId
      const resolvedTopic = modalTarget.showSelectors
        ? values.topicId !== "ALL"
          ? values.topicId
          : undefined
        : modalTarget.topicId
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        maxQuestions: clamped,
        durationMin: getSprintMinutes(clamped),
        subjectId: resolvedSubject || undefined,
        topicId: resolvedTopic || undefined,
        difficulty:
          values.difficulty !== "ALL" ? Number(values.difficulty) : undefined,
        title: `${modalTarget.title} (${clamped} Qs)`,
      })
      setModalTarget(null)
      router.push(`/exams/${res.data.exam.id}`)
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : "Could not create practice session. Please try again."
      )
    } finally {
      launchLock.current = false
      setQuickLaunchingId(null)
    }
  }

  const sprintMinutes = getSprintMinutes(activeSprint)
  const sprintDifficultyLabel =
    DIFFICULTY_OPTIONS.find((opt) => opt.value === sprintDifficulty)?.label ??
    "Mixed"

  const sprintModeOptions: FilterSegmentOption[] = useMemo(
    () => [
      { value: "TIMED", label: "Timed" },
      { value: "UNTIMED", label: "Relaxed" },
      { value: "WEAK", label: "Weak Topics" },
    ],
    []
  )

  const streakDays =
    typeof shellQuery.data?.streakDays === "number"
      ? shellQuery.data.streakDays
      : 0

  const weakTopicCount = useMemo(
    () =>
      (catalog?.topicMastery ?? []).filter(
        (item) => item.totalAnswered > 0 && item.masteryScore < 65
      ).length,
    [catalog]
  )

  const handleResetBuilder = () => {
    setSprintSubjectId("ALL")
    setSprintDifficulty("ALL")
    setActiveSprint(10)
    setSprintMode("TIMED")
  }

  const handleLaunchSprint = () => {
    const resolvedSubjectId =
      sprintSubjectId !== "ALL" ? sprintSubjectId : undefined
    const resolvedDifficulty =
      sprintDifficulty !== "ALL" ? Number(sprintDifficulty) : undefined
    const labelPrefix = sprintSubject ? sprintSubject.name : "All Mixed"
    const modeSuffix =
      sprintMode === "WEAK" ? "Weak Topics Sprint" : "Quick Practice Sprint"

    void handleInstantLaunch("sprint_summary", {
      mode: sprintMode === "WEAK" ? "FIX_IT_CUSTOM" : "CUSTOM_PRACTICE",
      subjectId: resolvedSubjectId,
      difficulty: sprintMode === "WEAK" ? undefined : resolvedDifficulty,
      durationMin: sprintMode === "UNTIMED" ? 180 : sprintMinutes,
      maxQuestions: activeSprint,
      title: `${labelPrefix} ${modeSuffix} (${activeSprint} Qs)`,
    })
  }

  const rootChips: ActiveFilterChip[] = debouncedSearch
    ? [
        {
          key: "search",
          label: `Search: "${debouncedSearch}"`,
          onClear: () => setSearch(""),
        },
      ]
    : []

  const chapterChips: ActiveFilterChip[] = chapterSearch.trim()
    ? [
        {
          key: "chapterSearch",
          label: `Search: "${chapterSearch.trim()}"`,
          onClear: () => setChapterSearch(""),
        },
      ]
    : []

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading quick practice"
        aria-busy="true"
      >
        <span className="sr-only">Loading quick practice subjects…</span>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-52 rounded-xl" />
          <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Skeleton className="h-88 w-full rounded-[20px] bg-surface-elevated" />
          <Skeleton className="h-72 w-full rounded-[20px] bg-surface-elevated" />
        </div>
      </div>
    )
  }

  const estimatedMinutes = Math.max(
    5,
    Math.min(180, Math.round((Number(watchedQuestionCount) || 20) * 0.75))
  )
  const isSprintLaunching = quickLaunchingId === "sprint_summary"

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {errorMsg && !modalTarget && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}
      <span role="status" className="sr-only">
        {quickLaunchingId ? "Creating your practice session…" : ""}
      </span>
      {curriculumQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-sm font-bold">
              Unable to load practice subjects right now.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="rounded-lg font-extrabold"
              onClick={() => {
                void curriculumQuery.refetch()
                void catalogQuery.refetch()
              }}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {selectedSubject ? (
        <div className="flex w-full min-w-0 flex-col gap-5">
          <PageHeader
            title={selectedSubject.name}
            subtitle={`${filteredChapters.length} ${filteredChapters.length === 1 ? "chapter" : "chapters"} available for focused practice.`}
            badge={
              <Badge variant="accent" className="tabular-nums">
                {filteredChapters.length}
              </Badge>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <SaveToPreparationButton
                  item={{
                    kind: "PRACTICE",
                    subjectId: selectedSubject.id,
                    questionCount: chapterSprintCount,
                  }}
                  title={selectedSubject.name}
                  showLabel
                />
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  aria-label="Back to subjects"
                  onClick={() => {
                    setSelectedSubjectId(null)
                    setChapterSearch("")
                  }}
                >
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  Subjects
                </Button>
                <Button
                  type="button"
                  variant="outline-primary"
                  size="sm"
                  onClick={() =>
                    openModal(
                      {
                        title: `${selectedSubject.name} All Chapters`,
                        subjectId: selectedSubject.id,
                      },
                      chapterSprintCount
                    )
                  }
                >
                  All Chapters Test
                  <ChevronRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            }
          />

          <FilterToolbar
            aria-label="Filter chapters and sprint length"
            chips={chapterChips}
            onResetAll={() => setChapterSearch("")}
          >
            <FilterSegmentGroup
              value={String(chapterSprintCount)}
              onValueChange={(value) => setChapterSprintCount(Number(value))}
              options={CHAPTER_SPRINT_COUNTS.map((count) => ({
                value: String(count),
                label: `${count} Qs`,
                icon: <Zap className="size-3.5" aria-hidden="true" />,
              }))}
              ariaLabel="Chapter sprint question count"
              className="[&_[data-slot=toggle-group-item]]:min-h-11"
            />

            <div className="flex flex-1 xl:max-w-md xl:justify-end">
              <FilterSearchInput
                value={chapterSearch}
                onChange={setChapterSearch}
                placeholder="Search chapters in English or বাংলা..."
                ariaLabel="Search chapters"
                className="rounded-xl"
              />
            </div>
          </FilterToolbar>

          {filteredChapters.length === 0 ? (
            <EmptyState
              icon={<Layers aria-hidden="true" />}
              title="No matching chapters"
              description="Try another keyword or clear your chapter search."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setChapterSearch("")}
                >
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[...filteredChapters]
                .sort((a, b) => {
                  if (!initialTopicId) return 0
                  if (a.id === initialTopicId) return -1
                  if (b.id === initialTopicId) return 1
                  return 0
                })
                .map((topic, idx) => {
                const knownMastery = masteryByTopic.has(topic.id)
                const mastery = masteryByTopic.get(topic.id) ?? 0
                const quickTopicKey = `topic_${topic.id}`
                const isLaunching = quickLaunchingId === quickTopicKey
                const isFocusedChapter = initialTopicId === topic.id
                return (
                  <article
                    key={topic.id}
                    className={cn(
                      CARD_SURFACE_CLASS,
                      CARD_INTERACTIVE_CLASS,
                      "flex min-w-0 flex-col justify-between gap-4 p-5",
                      isFocusedChapter &&
                        "border-primary/50 ring-1 ring-primary/25"
                    )}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                          {String(topic.order || idx + 1).padStart(2, "0")}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={knownMastery ? "accent" : "outline"}
                            className="tabular-nums"
                          >
                            {knownMastery ? `${mastery}%` : "New"}
                          </Badge>
                          <SaveToPreparationButton
                            item={{
                              kind: "PRACTICE",
                              subjectId: selectedSubject.id,
                              topicId: topic.id,
                              questionCount: chapterSprintCount,
                            }}
                            title={topic.name}
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground">
                          {topic.name}
                        </h2>
                        {topic.description && (
                          <p className="line-clamp-2 text-[13px] leading-relaxed font-medium text-pretty wrap-anywhere text-muted-foreground">
                            {topic.description}
                          </p>
                        )}
                      </div>

                      <Progress
                        value={mastery}
                        label={`${topic.name} mastery`}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 border-t border-border/60 pt-3.5 min-[380px]:grid-cols-2">
                      <Button
                        type="button"
                        size="lg"
                        disabled={quickLaunchingId !== null}
                        onClick={() =>
                          void handleInstantLaunch(quickTopicKey, {
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                            maxQuestions: chapterSprintCount,
                            title: `${topic.name} Quick Practice`,
                          })
                        }
                      >
                        {isLaunching ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Zap data-icon="inline-start" aria-hidden="true" />
                        )}
                        {isLaunching
                          ? "Starting..."
                          : `Start (${chapterSprintCount} Qs)`}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        disabled={quickLaunchingId !== null}
                        onClick={() =>
                          openModal(
                            {
                              title: topic.name,
                              subjectId: selectedSubject.id,
                              topicId: topic.id,
                            },
                            chapterSprintCount
                          )
                        }
                      >
                        Customize
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <PageHeader
            title="Quick Practice"
            className="[&_h1]:text-3xl [&_h1]:font-extrabold"
            subtitle="Choose a subject and start practicing."
            actions={
              streakDays > 0 ? (
                <Badge
                  variant="outline"
                  className="gap-1.5 px-3 py-1.5 text-sm font-semibold"
                >
                  <Flame className="size-4" aria-hidden="true" />
                  {streakDays}d streak
                </Badge>
              ) : undefined
            }
          />

          <section
            aria-label="Practice setup"
            className={cn(CARD_SURFACE_CLASS, "@container/practice-setup", "flex flex-col gap-4 rounded-2xl border-primary/20 p-4 shadow-none sm:p-5")}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Start a practice
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2.5 py-1 text-sm font-bold text-muted-foreground">
                <Clock className="size-3.5" aria-hidden="true" />
                {sprintMode === "UNTIMED"
                  ? "180 min limit"
                  : `${sprintMinutes} min`}
              </span>
            </div>
            <div className="grid items-end gap-4 @min-[36rem]/practice-setup:grid-cols-2 @min-[58rem]/practice-setup:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_auto]">
              <Field className="min-w-0 gap-2">
                <FieldLabel className="text-sm font-bold" htmlFor="sprint-subject">Subject</FieldLabel>
                <Select
                  value={sprintSubjectId}
                  onValueChange={setSprintSubjectId}
                  disabled={quickLaunchingId !== null || catalogQuery.isPending}
                >
                  <SelectTrigger
                    id="sprint-subject"
                    aria-label="Practice subject"
                    className="h-12 w-full rounded-lg text-base font-bold"
                  >
                    <SelectValue placeholder="All subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All subjects</SelectItem>
                      {launchSubjects.map((subject) => (
                        <SelectItem key={subject.id} value={subject.id}>
                          {subject.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {catalogQuery.isError && (
                  <p className="text-sm text-destructive-text">
                    Subject choices could not refresh.{" "}
                    <button
                      type="button"
                      onClick={() => void catalogQuery.refetch()}
                      className="min-h-11 underline underline-offset-2"
                    >
                      Retry
                    </button>
                  </p>
                )}
              </Field>
              <Field className="min-w-0 gap-2">
                <FieldLabel className="text-sm font-bold">Questions</FieldLabel>
                <ToggleGroup
                  type="single"
                  value={String(activeSprint)}
                  onValueChange={(value) => {
                    if (value) setActiveSprint(Number(value))
                  }}
                  disabled={quickLaunchingId !== null}
                  aria-label="Question count"
                  className="grid w-full grid-cols-4 gap-1.5 rounded-lg bg-muted/50 p-1"
                >
                  {SPRINT_COUNTS.map((count) => (
                    <ToggleGroupItem
                      key={count}
                      value={String(count)}
                      aria-label={`${count} questions`}
                      className="h-10 min-w-0 rounded-md border border-transparent text-lg font-extrabold sm:text-xl tabular-nums data-[state=on]:border-primary data-[state=on]:bg-surface-elevated data-[state=on]:text-accent-text data-[state=on]:shadow-sm"
                    >
                      {count}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
              <div className="w-full @min-[36rem]/practice-setup:col-span-full @min-[58rem]/practice-setup:col-auto">
              <Button
                size="lg"
                disabled={
                  quickLaunchingId !== null ||
                  (sprintSubjectId !== "ALL" && !sprintSubject)
                }
                onClick={handleLaunchSprint}
                className="h-12 w-full rounded-lg px-5 text-base font-extrabold xl:min-w-52"
              >
                {isSprintLaunching ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Play data-icon="inline-start" aria-hidden="true" />
                )}
                {isSprintLaunching
                  ? "Starting…"
                  : `Start ${activeSprint} questions`}
                <ChevronRight data-icon="inline-end" aria-hidden="true" />
              </Button>
              </div>
            </div>
            <details className="group/settings border-t border-border/50">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-1 py-2 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span>More options</span>
                <span className="ml-auto min-w-0 truncate text-sm font-semibold text-muted-foreground">
                  {sprintMode === "WEAK" ? "Adaptive" : sprintDifficultyLabel} ·{" "}
                  {sprintMode === "UNTIMED"
                    ? "Relaxed"
                    : sprintMode === "WEAK"
                      ? "Weak topics"
                      : "Timed"}
                </span>
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open/settings:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <div className="flex flex-col gap-4 border-t border-border/60 p-3 sm:p-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field>
                    <FieldLabel>Difficulty</FieldLabel>
                    <ToggleGroup
                      type="single"
                      value={sprintDifficulty}
                      onValueChange={(value) => {
                        if (value)
                          setSprintDifficulty(value as SprintDifficulty)
                      }}
                      disabled={
                        quickLaunchingId !== null || sprintMode === "WEAK"
                      }
                      aria-label="Difficulty level"
                      className="grid w-full grid-cols-2 gap-1.5 min-[400px]:grid-cols-4"
                    >
                      {DIFFICULTY_OPTIONS.map((option) => (
                        <ToggleGroupItem
                          key={option.value}
                          value={option.value}
                          className="h-11 min-w-0 rounded-lg border border-border px-1 text-sm font-bold data-[state=on]:border-primary/50 data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                        >
                          {option.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </Field>
                  <Field>
                    <FieldLabel>Session mode</FieldLabel>
                    <ToggleGroup
                      type="single"
                      value={sprintMode}
                      onValueChange={(value) => {
                        if (value) setSprintMode(value as SprintMode)
                      }}
                      disabled={quickLaunchingId !== null}
                      aria-label="Practice mode"
                      className="grid w-full grid-cols-3 gap-1.5"
                    >
                      {sprintModeOptions.map((option) => (
                        <ToggleGroupItem
                          key={option.value}
                          value={option.value}
                          disabled={
                            option.value === "WEAK" && weakTopicCount === 0
                          }
                          className="h-11 min-w-0 rounded-lg border border-border px-2 text-sm font-bold whitespace-normal data-[state=on]:border-primary/50 data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                        >
                          {option.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </Field>
                </div>
                <p className="text-xs text-muted-foreground">
                  {sprintMode === "WEAK"
                    ? "Difficulty adapts to your progress. "
                    : ""}
                  {sprintMode === "UNTIMED"
                    ? "Relaxed practice has a 180-minute limit. "
                    : ""}
                  Wrong answers deduct 0.50 marks.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="lg"
                      disabled={quickLaunchingId !== null}
                      className="h-11 rounded-xl text-sm"
                      onClick={() =>
                        openModal({
                          title: sprintSubject
                            ? `${sprintSubject.name} Custom Test`
                            : "Custom Test",
                          subjectId: sprintSubject?.id,
                          showSelectors: true,
                        })
                      }
                    >
                      <Layers data-icon="inline-start" aria-hidden="true" />
                      Choose a chapter
                    </Button>
                    {sprintSubject && (
                      <SaveToPreparationButton
                        item={{
                          kind: "PRACTICE",
                          subjectId: sprintSubject.id,
                          questionCount: activeSprint,
                          ...(sprintDifficulty !== "ALL"
                            ? { difficulty: Number(sprintDifficulty) }
                            : {}),
                        }}
                        title={`${sprintSubject.name} (${activeSprint} Qs)`}
                        showLabel
                        className="h-11"
                      />
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="lg"
                    disabled={quickLaunchingId !== null}
                    onClick={handleResetBuilder}
                    className="h-11 rounded-xl text-sm"
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    Reset
                  </Button>
                </div>
              </div>
            </details>

          </section>
          <section
            aria-label="Ready practice presets"
            className="grid gap-3 sm:grid-cols-2"
          >
            {SMART_PRESETS.map((preset) => {
              const Icon = preset.icon
              const busy = quickLaunchingId === preset.key
              return (
                <button
                  key={preset.key}
                  type="button"
                  disabled={
                    quickLaunchingId !== null ||
                    (preset.mode === "FIX_IT_CUSTOM" &&
                      (weakTopicCount === 0 || catalogQuery.isError))
                  }
                  onClick={() =>
                    void handleInstantLaunch(preset.key, {
                      mode: preset.mode,
                      durationMin: preset.durationMin,
                      maxQuestions: preset.count,
                      title: preset.title,
                    })
                  }
                  className={cn(
                    CARD_SURFACE_CLASS,
                    CARD_INTERACTIVE_CLASS,
                    "flex min-h-18 items-center gap-3 px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                    {busy ? (
                      <Spinner />
                    ) : (
                      <Icon className="size-5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-extrabold">
                      {preset.title}
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold text-muted-foreground">
                      {preset.mode === "FIX_IT_CUSTOM" && weakTopicCount === 0
                        ? "Available after you practice"
                        : preset.hint}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              )
            })}
          </section>

          {/* Row 3: Browse by Subject */}
          <section
            aria-label="Browse by subject"
            className="flex flex-col gap-3 pt-1"
          >
            <FilterToolbar
              aria-label="Search subjects"
              chips={rootChips}
              onResetAll={() => setSearch("")}
            >
              <div className="flex flex-col gap-0.5">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Browse by Subject
                </h2>
              </div>

              <div className="flex flex-1 items-center gap-2.5 xl:max-w-xs xl:justify-end">
                <FilterSearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search subjects or chapters"
                  ariaLabel="Search subjects or chapters"
                  className="h-11 rounded-xl"
                />
              </div>
            </FilterToolbar>

            {curriculumQuery.isError && !data ? null : subjects.length === 0 ? (
              <EmptyState
                icon={<Search aria-hidden="true" />}
                title="No matching subjects found"
                description="Try another keyword or clear your search."
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSearch("")}
                  >
                    Reset Search
                  </Button>
                }
              />
            ) : (
              <div
                className={cn(
                  "grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3 transition-opacity",
                  fetching && "opacity-60"
                )}
              >
                {subjects.map((subject) => {
                  const { icon: Icon } = getSubjectVisual(
                    `${subject.slug} ${subject.name}`
                  )
                  const tone = subject.hasMastery
                    ? getMasteryTone(subject.avgMastery)
                    : {
                        textClass: "text-muted-foreground",
                        barClass: "bg-primary",
                        iconToneClass: "bg-accent text-accent-text",
                      }
                  const chapterLabel =
                    subject.topics.length === 1
                      ? "1 Chapter"
                      : `${subject.topics.length} Chapters`

                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => setSelectedSubjectId(subject.id)}
                      className={cn(
                        CARD_SURFACE_CLASS,
                        CARD_INTERACTIVE_CLASS,
                        "group flex min-w-0 cursor-pointer flex-col gap-3 p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      )}
                    >
                      <div className="flex w-full min-w-0 items-center gap-3">
                        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tone.iconToneClass)}>
                          <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-base leading-snug font-extrabold text-pretty wrap-anywhere text-foreground">{subject.name}</h3>
                          <p className="mt-1 text-sm font-medium text-muted-foreground">{chapterLabel}</p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
                      </div>
                      {subject.hasMastery && (
                        <div className="flex items-center gap-2.5 border-t border-border/40 pt-3">
                          <Progress value={subject.avgMastery} label={`${subject.name} mastery`} className="h-1 flex-1" indicatorClassName={tone.barClass} />
                          <span className={cn("shrink-0 text-xs font-bold tabular-nums", tone.textClass)}>{subject.avgMastery}%</span>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            <PaginationBar
              pagination={data?.pagination}
              onPageChange={setPage}
              loading={fetching}
            />
          </section>
        </>
      )}

      {/* Create Test Dialog */}
      <Dialog
        open={Boolean(modalTarget)}
        onOpenChange={(open) => {
          if (!open) setModalTarget(null)
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-[20px] border border-border bg-surface-elevated p-5 sm:max-w-md sm:p-6 [&>[data-slot=dialog-close]]:size-11">
          <DialogHeader className="pb-1">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                <Target
                  className="size-5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5 text-left">
                <DialogTitle className="font-display text-lg font-extrabold tracking-tight">
                  Create Test
                </DialogTitle>
                <DialogDescription className="truncate text-xs font-semibold text-muted-foreground">
                  {modalTarget?.title}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form
            onSubmit={(event) => {
              void practiceForm.handleSubmit(handleStartPractice)(event)
            }}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4 py-1">
              {modalTarget?.showSelectors && catalog && (
                <>
                  <Field>
                    <FieldLabel
                      htmlFor="practice-subject"
                      className="text-xs font-bold text-foreground"
                    >
                      Subject
                    </FieldLabel>
                    <Controller
                      control={practiceForm.control}
                      name="subjectId"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={(v) => {
                            field.onChange(v)
                            practiceForm.setValue("topicId", "ALL")
                          }}
                        >
                          <SelectTrigger
                            id="practice-subject"
                            className="h-11 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
                          >
                            <SelectValue placeholder="All Subjects" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">All Subjects</SelectItem>
                              {catalog.subjects.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel
                        htmlFor="practice-chapter"
                        className="text-xs font-bold text-foreground"
                      >
                        Chapter
                      </FieldLabel>
                      <Controller
                        control={practiceForm.control}
                        name="topicId"
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger
                              id="practice-chapter"
                              className="h-11 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
                            >
                              <SelectValue placeholder="All Chapters" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="ALL">
                                  All Chapters
                                </SelectItem>
                                {modalTopics.map((t) => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </Field>

                    <Field>
                      <FieldLabel
                        htmlFor="practice-difficulty"
                        className="text-xs font-bold text-foreground"
                      >
                        Difficulty
                      </FieldLabel>
                      <Controller
                        control={practiceForm.control}
                        name="difficulty"
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger
                              id="practice-difficulty"
                              className="h-11 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
                            >
                              <SelectValue placeholder="Mixed" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="ALL">Mixed</SelectItem>
                                <SelectItem value="1">Easy</SelectItem>
                                <SelectItem value="2">Standard</SelectItem>
                                <SelectItem value="3">Medium</SelectItem>
                                <SelectItem value="4">Hard</SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </Field>
                  </div>
                </>
              )}

              <Field
                className="gap-2.5"
                data-invalid={
                  Boolean(practiceForm.formState.errors.questionCount) ||
                  undefined
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel
                    htmlFor="question-count"
                    className="text-xs font-bold text-foreground"
                  >
                    Questions
                  </FieldLabel>
                  <Badge variant="accent" className="tabular-nums">
                    <Clock className="size-3" aria-hidden="true" />
                    {estimatedMinutes} min
                  </Badge>
                </div>

                <Controller
                  control={practiceForm.control}
                  name="questionCount"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      value={field.value}
                      onValueChange={(value) => {
                        if (value) field.onChange(value)
                      }}
                      spacing={2}
                      aria-label="Question count presets"
                      className="grid w-full grid-cols-3 gap-1.5 min-[380px]:grid-cols-5"
                    >
                      {QUESTION_PRESETS.map((preset) => (
                        <ToggleGroupItem
                          key={preset}
                          value={String(preset)}
                          className="h-11 min-w-0 rounded-xl border border-border bg-background text-sm font-extrabold text-foreground tabular-nums transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                        >
                          {preset}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  )}
                />

                <div className="flex items-center gap-3">
                  <Input
                    id="question-count"
                    type="number"
                    min={1}
                    max={100}
                    aria-invalid={
                      Boolean(practiceForm.formState.errors.questionCount) ||
                      undefined
                    }
                    className="h-11 rounded-xl border-border bg-background px-3 text-sm font-extrabold tabular-nums"
                    {...practiceForm.register("questionCount")}
                  />
                  <span className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
                    -0.50 negative
                  </span>
                </div>
                <FieldError
                  errors={[practiceForm.formState.errors.questionCount]}
                />
              </Field>

              {errorMsg && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription className="text-sm font-bold">
                    {errorMsg}
                  </AlertDescription>
                </Alert>
              )}
            </FieldGroup>

            <DialogFooter className="pt-1">
              <Button
                type="submit"
                size="lg"
                className="h-11 w-full rounded-xl text-sm font-extrabold"
                disabled={
                  quickLaunchingId !== null ||
                  practiceForm.formState.isSubmitting
                }
              >
                {practiceForm.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                {practiceForm.formState.isSubmitting
                  ? "Starting..."
                  : "Start Practice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
