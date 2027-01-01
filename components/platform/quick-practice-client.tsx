"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import { Controller, useWatch } from "react-hook-form"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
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
  Keyboard,
  Layers,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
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

const SPRINT_COUNT_META: Record<
  (typeof SPRINT_COUNTS)[number],
  { subtitle: string; badge?: string }
> = {
  5: { subtitle: "5 min warmup" },
  10: { subtitle: "8 min sprint" },
  20: { subtitle: "15 min focused", badge: "Best pace" },
  30: { subtitle: "23 min deep" },
}

const SMART_PRESETS = [
  {
    key: "preset_warmup",
    title: "Daily Warmup",
    meta: "10 Qs  8 min  Mixed topics",
    tag: "Quick",
    badgeVariant: "accent" as const,
    iconToneClass: "bg-accent text-accent-text",
    icon: Sparkles,
    mode: "CUSTOM_PRACTICE" as const,
    count: 10,
    durationMin: 8,
    featured: false,
  },
  {
    key: "preset_weak",
    title: "Weak Topics Drill",
    meta: "15 Qs  12 min  Adaptive focus",
    tag: "Top Pick",
    badgeVariant: "warning" as const,
    iconToneClass: "bg-warning-subtle text-warning",
    icon: Target,
    mode: "FIX_IT_CUSTOM" as const,
    count: 15,
    durationMin: 12,
    featured: true,
  },
  {
    key: "preset_pace",
    title: "Exam Pace Sprint",
    meta: "25 Qs  19 min  -0.50 negative",
    tag: "BCS Pace",
    badgeVariant: "success" as const,
    iconToneClass: "bg-success-subtle text-success",
    icon: Clock,
    mode: "CUSTOM_PRACTICE" as const,
    count: 25,
    durationMin: 19,
    featured: false,
  },
] as const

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
}: {
  initialSearch?: string
}) {
  const router = useRouter()
  const [search, setSearch] = useState(initialSearch)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(debouncedSearch)
  const [chapterSearch, setChapterSearch] = useState("")
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )
  const [activeSprint, setActiveSprint] = useState<number>(20)
  const [sprintSubjectId, setSprintSubjectId] = useState<string>("ALL")
  const [sprintDifficulty, setSprintDifficulty] =
    useState<SprintDifficulty>("ALL")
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
    for (const m of data.topicMastery) {
      map.set(m.topicId, m.masteryScore)
    }
    return map
  }, [data])

  const subjects = useMemo(() => {
    if (!data) return []
    return data.subjects.map((subject) => {
      const topics = data.topics.filter((t) => t.subjectId === subject.id)
      const topicIds = new Set(topics.map((t) => t.id))
      const masteryItems = data.topicMastery.filter((m) =>
        topicIds.has(m.topicId)
      )
      const avgMastery =
        masteryItems.length > 0
          ? Math.round(
              masteryItems.reduce((s, m) => s + m.masteryScore, 0) /
                masteryItems.length
            )
          : 0
      return { ...subject, topics, avgMastery }
    })
  }, [data])

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  )

  const sprintSubject = useMemo(
    () => subjects.find((s) => s.id === sprintSubjectId) ?? null,
    [subjects, sprintSubjectId]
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
    if (!data) return []
    if (watchedModalSubjectId === "ALL") return data.topics
    return data.topics.filter((t) => t.subjectId === watchedModalSubjectId)
  }, [data, watchedModalSubjectId])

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
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Unable to launch practice session right now."
      )
    } finally {
      setQuickLaunchingId(null)
    }
  }

  const handleStartPractice = async (
    values: QuickPracticeSessionFormValues
  ) => {
    if (!modalTarget) return
    const clamped = Math.max(
      1,
      Math.min(100, Number(values.questionCount) || 15)
    )
    setErrorMsg("")
    try {
      const resolvedSubject =
        values.subjectId !== "ALL" ? values.subjectId : modalTarget.subjectId
      const resolvedTopic =
        values.topicId !== "ALL" ? values.topicId : modalTarget.topicId
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        maxQuestions: clamped,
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
    }
  }

  const sprintMinutes = getSprintMinutes(activeSprint)
  const sprintDifficultyLabel =
    DIFFICULTY_OPTIONS.find((opt) => opt.value === sprintDifficulty)?.label ??
    "Mixed"

  const sprintModeOptions: FilterSegmentOption[] = useMemo(
    () => [
      { value: "TIMED", label: "Timed" },
      { value: "UNTIMED", label: "Untimed" },
      { value: "WEAK", label: "Weak Topics" },
    ],
    []
  )

  const streakDays =
    typeof shellQuery.data?.streakDays === "number"
      ? shellQuery.data.streakDays
      : 0

  const weakTopicCount = useMemo(() => {
    if (!data) return 0
    return data.topicMastery.filter((m) => m.masteryScore < 65).length
  }, [data])

  const overallMastery = useMemo(() => {
    if (!data || data.topicMastery.length === 0) return null
    const sum = data.topicMastery.reduce((acc, m) => acc + m.masteryScore, 0)
    return Math.round(sum / data.topicMastery.length)
  }, [data])

  const activeFocusMastery = sprintSubject
    ? sprintSubject.avgMastery
    : overallMastery

  const targetPaceLabel =
    sprintMode === "UNTIMED"
      ? "Self-paced"
      : `${Math.round((sprintMinutes * 60) / Math.max(1, activeSprint))}s / Q`

  const handleResetBuilder = () => {
    setSprintSubjectId("ALL")
    setSprintDifficulty("ALL")
    setActiveSprint(20)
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
              onClick={() => void curriculumQuery.refetch()}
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
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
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
                    openModal({
                      title: `${selectedSubject.name} All Chapters`,
                      subjectId: selectedSubject.id,
                    })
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
              value={String(activeSprint)}
              onValueChange={(value) => setActiveSprint(Number(value))}
              options={CHAPTER_SPRINT_COUNTS.map((count) => ({
                value: String(count),
                label: `${count} Qs`,
                icon: <Zap className="size-3.5" aria-hidden="true" />,
              }))}
              ariaLabel="Chapter sprint question count"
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
              {filteredChapters.map((topic, idx) => {
                const mastery = masteryByTopic.get(topic.id) ?? 0
                const quickTopicKey = `topic_${topic.id}`
                const isLaunching = quickLaunchingId === quickTopicKey
                return (
                  <article
                    key={topic.id}
                    className={cn(
                      CARD_SURFACE_CLASS,
                      CARD_INTERACTIVE_CLASS,
                      "flex min-w-0 flex-col justify-between gap-4 p-5"
                    )}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                          {String(topic.order || idx + 1).padStart(2, "0")}
                        </span>
                        <Badge
                          variant={mastery > 0 ? "accent" : "outline"}
                          className="tabular-nums"
                        >
                          {mastery}%
                        </Badge>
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

                    <div className="grid grid-cols-2 gap-2.5 border-t border-border/60 pt-3.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={quickLaunchingId !== null}
                        onClick={() =>
                          void handleInstantLaunch(quickTopicKey, {
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                            maxQuestions: activeSprint,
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
                          : `Start (${activeSprint} Qs)`}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          openModal({
                            title: topic.name,
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                          })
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
            subtitle="Pick a one-tap preset or build a focused MCQ sprint matched to your mastery."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {streakDays > 0 && (
                  <Badge
                    variant="warning"
                    className="h-8 gap-1.5 px-3 text-xs font-bold tabular-nums"
                  >
                    <Flame className="size-3.5" aria-hidden="true" />
                    {streakDays}d streak
                  </Badge>
                )}
                {weakTopicCount > 0 && (
                  <Badge
                    variant="destructive"
                    className="h-8 gap-1.5 px-3 text-xs font-bold tabular-nums"
                  >
                    <Target className="size-3.5" aria-hidden="true" />
                    {weakTopicCount} Weak {weakTopicCount === 1 ? "topic" : "topics"}
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl"
                  onClick={() =>
                    openModal({
                      title: "Customized Mock Test",
                      showSelectors: true,
                    })
                  }
                >
                  <SlidersHorizontal
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Custom Test
                </Button>
              </div>
            }
          />

          {/* Row 1: One-Tap Smart Presets */}
          <section
            aria-label="Ready practice presets"
            className="grid grid-cols-1 gap-3.5 md:grid-cols-3"
          >
            {SMART_PRESETS.map((preset) => {
              const PresetIcon = preset.icon
              const isLaunching = quickLaunchingId === preset.key
              return (
                <div
                  key={preset.key}
                  className={cn(
                    CARD_SURFACE_CLASS,
                    "flex min-w-0 items-center gap-3 rounded-[18px] px-4 py-3.5",
                    preset.featured &&
                      "border-primary/40 bg-accent/25"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      preset.iconToneClass
                    )}
                  >
                    <PresetIcon
                      className="size-4.5"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-display text-sm font-extrabold text-foreground">
                        {preset.title}
                      </p>
                      <Badge
                        variant={preset.badgeVariant}
                        className="shrink-0 px-2 py-0 text-[10.5px]"
                      >
                        {preset.tag}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-semibold text-muted-foreground">
                      {preset.meta}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={preset.featured ? "default" : "outline"}
                    disabled={quickLaunchingId !== null}
                    onClick={() =>
                      void handleInstantLaunch(preset.key, {
                        mode: preset.mode,
                        durationMin: preset.durationMin,
                        maxQuestions: preset.count,
                        title: `${preset.title} (${preset.count} Qs)`,
                      })
                    }
                    className={cn(
                      "h-8.5 shrink-0 rounded-[10px] px-3 text-xs font-bold",
                      !preset.featured &&
                        "border-border/70 bg-muted/75 text-foreground hover:bg-muted"
                    )}
                  >
                    {isLaunching ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Play data-icon="inline-start" aria-hidden="true" />
                    )}
                    Start
                  </Button>
                </div>
              )
            })}
          </section>

          {/* Row 2: Equal-height Sprint Builder + Live Session Preview */}
          <section
            aria-label="Sprint configurator"
            className="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-stretch"
          >
            <div
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col justify-between gap-5 p-5 sm:p-6"
              )}
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-[17px]">
                      Build Your Sprint
                    </h2>
                    <Badge variant="secondary" className="font-semibold text-muted-foreground">
                      3 fast steps
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetBuilder}
                    className="text-xs font-bold text-accent-text transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    Reset
                  </button>
                </div>

                {/* Step 1: Choose subject */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-accent-text">
                      1
                    </span>
                    <p className="font-display text-[13.5px] font-extrabold text-foreground">
                      Choose subject
                    </p>
                  </div>
                  <ToggleGroup
                    type="single"
                    value={sprintSubjectId}
                    onValueChange={(value) => {
                      if (value) setSprintSubjectId(value)
                    }}
                    aria-label="Select subject"
                    className="flex flex-wrap justify-start gap-2"
                  >
                    <ToggleGroupItem
                      value="ALL"
                      className="h-9 gap-1.5 rounded-full border border-border bg-surface-elevated px-3.5 text-xs font-bold text-foreground transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                    >
                      <Layers className="size-3.5" aria-hidden="true" />
                      <span>All Mixed</span>
                    </ToggleGroupItem>
                    {subjects.map((subject) => {
                      const { icon: SubjectIcon } = getSubjectVisual(
                        `${subject.slug} ${subject.name}`
                      )
                      const masteryTone = getMasteryTone(subject.avgMastery)
                      const isActive = sprintSubjectId === subject.id
                      return (
                        <ToggleGroupItem
                          key={subject.id}
                          value={subject.id}
                          className="h-9 gap-1.5 rounded-full border border-border bg-surface-elevated px-3.5 text-xs font-bold text-foreground transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                        >
                          <SubjectIcon className="size-3.5" aria-hidden="true" />
                          <span>{subject.name}</span>
                          {subject.avgMastery > 0 && (
                            <span
                              className={cn(
                                "text-[11px] font-extrabold tabular-nums",
                                isActive
                                  ? "text-accent-text"
                                  : masteryTone.textClass
                              )}
                            >
                              {subject.avgMastery}%
                            </span>
                          )}
                        </ToggleGroupItem>
                      )
                    })}
                  </ToggleGroup>
                </div>

                {/* Step 2: Difficulty & Session mode side-by-side */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
                  <div className="flex flex-col gap-2">
                    <div className="flex h-5 items-center gap-2">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-accent-text">
                        2
                      </span>
                      <p className="font-display text-[13.5px] font-extrabold text-foreground">
                        Difficulty
                      </p>
                    </div>
                    <ToggleGroup
                      type="single"
                      value={sprintDifficulty}
                      onValueChange={(value) => {
                        if (value)
                          setSprintDifficulty(value as SprintDifficulty)
                      }}
                      aria-label="Difficulty level"
                      className="grid w-full grid-cols-4 gap-1.5"
                    >
                      {DIFFICULTY_OPTIONS.map((opt) => (
                        <ToggleGroupItem
                          key={opt.value}
                          value={opt.value}
                          className="h-10 rounded-[11px] border border-border bg-surface-elevated px-2 text-xs font-bold text-foreground transition-colors hover:bg-muted/50 data-[state=on]:border-primary data-[state=on]:bg-accent/70 data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                        >
                          {opt.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex h-5 items-center">
                      <p className="font-display text-[13.5px] font-extrabold text-foreground">
                        Session mode
                      </p>
                    </div>
                    <FilterSegmentGroup
                      value={sprintMode}
                      onValueChange={(value) =>
                        setSprintMode(value as SprintMode)
                      }
                      options={sprintModeOptions}
                      ariaLabel="Practice mode"
                      className="w-full justify-between"
                    />
                  </div>
                </div>

                {/* Step 3: Question count & pace */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-accent-text">
                      3
                    </span>
                    <p className="font-display text-[13.5px] font-extrabold text-foreground">
                      Question count &amp; pace
                    </p>
                  </div>
                  <ToggleGroup
                    type="single"
                    value={String(activeSprint)}
                    onValueChange={(value) => {
                      if (value) setActiveSprint(Number(value))
                    }}
                    aria-label="Question count"
                    className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
                  >
                    {SPRINT_COUNTS.map((count) => {
                      const meta = SPRINT_COUNT_META[count]
                      const isActive = activeSprint === count
                      return (
                        <ToggleGroupItem
                          key={count}
                          value={String(count)}
                          className="flex h-auto min-h-16 flex-col items-center justify-center gap-0.5 rounded-[14px] border border-border bg-surface-elevated px-3 py-3 text-foreground transition-colors hover:bg-muted/50 data-[state=on]:border-2 data-[state=on]:border-primary data-[state=on]:bg-accent/45 data-[state=on]:text-accent-text"
                        >
                          <span className="flex flex-wrap items-center justify-center gap-1.5">
                            <span className="font-display text-base leading-none font-extrabold tabular-nums">
                              {count} Qs
                            </span>
                            {meta.badge && (
                              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] leading-none font-extrabold text-primary-foreground">
                                {meta.badge}
                              </span>
                            )}
                          </span>
                          <span
                            className={cn(
                              "text-[11.5px] font-semibold",
                              isActive
                                ? "text-accent-text"
                                : "text-muted-foreground"
                            )}
                          >
                            {meta.subtitle}
                          </span>
                        </ToggleGroupItem>
                      )
                    })}
                  </ToggleGroup>
                </div>
              </div>

              {/* Calm Keyboard Hint Strip */}
              <div className="flex items-center gap-2 rounded-[11px] bg-muted/65 px-3 py-2 text-xs font-semibold text-muted-foreground">
                <Keyboard className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  Shortcuts ready: press 1 to 4 to choose an option and Enter for next question.
                </span>
              </div>
            </div>

            {/* Right: Ready to Launch Live Preview Card */}
            <aside
              aria-label="Session summary"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col justify-between gap-4 border-primary/35 p-5 sm:p-6"
              )}
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text"
                    >
                      <Zap className="size-4.5" strokeWidth={2} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-[15.5px] leading-tight font-extrabold text-foreground">
                        Ready to Launch
                      </h2>
                      <p className="truncate text-[11.5px] font-semibold text-muted-foreground">
                        Live session preview
                      </p>
                    </div>
                  </div>
                  <Badge variant="success">
                    {sprintMode === "UNTIMED"
                      ? "Untimed"
                      : sprintMode === "WEAK"
                        ? "Adaptive"
                        : "Timed"}
                  </Badge>
                </div>

                {/* 2x2 Scannable Metric Bento */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-0.5 rounded-[13px] bg-muted/65 px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Questions
                    </span>
                    <span className="font-display text-[17px] leading-snug font-extrabold text-foreground tabular-nums">
                      {activeSprint} MCQs
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-[13px] bg-muted/65 px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Time Limit
                    </span>
                    <span className="font-display text-[17px] leading-snug font-extrabold text-accent-text tabular-nums">
                      {sprintMode === "UNTIMED"
                        ? "Open"
                        : `${sprintMinutes} min`}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-[13px] bg-muted/65 px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Negative Mark
                    </span>
                    <span className="font-display text-[17px] leading-snug font-extrabold text-destructive-text tabular-nums">
                      -0.50
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-[13px] bg-muted/65 px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Target Pace
                    </span>
                    <span className="font-display text-[17px] leading-snug font-extrabold text-success tabular-nums">
                      {targetPaceLabel}
                    </span>
                  </div>
                </div>

                {/* Selected Focus Strip */}
                <dl className="flex flex-col gap-2 rounded-[13px] border border-border/80 bg-surface-elevated px-3.5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-semibold text-muted-foreground">
                      Subject
                    </dt>
                    <dd className="truncate font-extrabold text-foreground">
                      {sprintSubject ? sprintSubject.name : "All Mixed"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-semibold text-muted-foreground">
                      Difficulty
                    </dt>
                    <dd className="font-extrabold text-foreground">
                      {sprintMode === "WEAK"
                        ? "Adaptive"
                        : sprintDifficultyLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-semibold text-muted-foreground">
                      Current Mastery
                    </dt>
                    <dd
                      className={cn(
                        "font-extrabold tabular-nums",
                        activeFocusMastery !== null && activeFocusMastery > 0
                          ? getMasteryTone(activeFocusMastery).textClass
                          : "text-muted-foreground"
                      )}
                    >
                      {activeFocusMastery !== null && activeFocusMastery > 0
                        ? `${activeFocusMastery}% avg`
                        : "Not started"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  size="lg"
                  disabled={quickLaunchingId !== null}
                  onClick={handleLaunchSprint}
                  className="h-11 w-full rounded-xl text-sm font-extrabold"
                >
                  {isSprintLaunching ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Play data-icon="inline-start" aria-hidden="true" />
                  )}
                  {isSprintLaunching
                    ? "Starting Sprint..."
                    : `Start ${activeSprint}Q Sprint`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    openModal({
                      title: sprintSubject
                        ? `${sprintSubject.name} Custom Test`
                        : "Customized Mock Test",
                      subjectId: sprintSubject?.id,
                      showSelectors: true,
                    })
                  }
                  className="h-9.5 w-full rounded-[11px] border-border/70 bg-muted/70 text-xs font-bold text-foreground hover:bg-muted"
                >
                  <Layers data-icon="inline-start" aria-hidden="true" />
                  Customize Chapters
                </Button>
              </div>
            </aside>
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
                <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-[17px]">
                  Browse by Subject
                </h2>
                <p className="text-xs font-semibold text-muted-foreground">
                  Drill into chapters, check mastery progress, and launch chapter sprints.
                </p>
              </div>

              <div className="flex flex-1 items-center gap-2.5 xl:max-w-xs xl:justify-end">
                <FilterSearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search subjects or chapters"
                  ariaLabel="Search subjects or chapters"
                  className="h-9.5 rounded-[11px]"
                />
              </div>
            </FilterToolbar>

            {subjects.length === 0 ? (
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
                  "grid grid-cols-1 gap-3.5 transition-opacity sm:grid-cols-2 lg:grid-cols-4",
                  fetching && "opacity-60"
                )}
              >
                {subjects.map((subject) => {
                  const { icon: Icon } = getSubjectVisual(
                    `${subject.slug} ${subject.name}`
                  )
                  const tone =
                    subject.avgMastery > 0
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
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-[11px]",
                            tone.iconToneClass
                          )}
                        >
                          <Icon
                            className="size-4.5"
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="flex min-w-0 flex-col gap-0.5">
                        <h3 className="truncate font-display text-sm leading-snug font-extrabold tracking-tight text-foreground">
                          {subject.name}
                        </h3>
                        <p className="text-xs font-semibold text-muted-foreground">
                          {chapterLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <Progress
                          value={subject.avgMastery}
                          label={`${subject.name} mastery`}
                          className="h-1.5 flex-1"
                          indicatorClassName={tone.barClass}
                        />
                        <span
                          className={cn(
                            "shrink-0 text-xs font-extrabold tabular-nums",
                            tone.textClass
                          )}
                        >
                          {subject.avgMastery}%
                        </span>
                      </div>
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
        <DialogContent className="max-h-svh overflow-y-auto rounded-[20px] border border-border bg-surface-elevated p-5 sm:max-w-md sm:p-6">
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
            onSubmit={practiceForm.handleSubmit(handleStartPractice)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4 py-1">
              {modalTarget?.showSelectors && data && (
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
                            className="h-10 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
                          >
                            <SelectValue placeholder="All Subjects" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">All Subjects</SelectItem>
                              {data.subjects.map((s) => (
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
                              className="h-10 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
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
                              className="h-10 w-full rounded-xl border-border bg-background px-3 text-sm font-bold"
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
                      className="grid w-full grid-cols-5 gap-1.5"
                    >
                      {QUESTION_PRESETS.map((preset) => (
                        <ToggleGroupItem
                          key={preset}
                          value={String(preset)}
                          className="h-10 min-w-0 rounded-xl border border-border bg-background text-sm font-extrabold text-foreground tabular-nums transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-accent-text"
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
                    className="h-10 rounded-xl border-border bg-background px-3 text-sm font-extrabold tabular-nums"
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
                disabled={practiceForm.formState.isSubmitting}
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
