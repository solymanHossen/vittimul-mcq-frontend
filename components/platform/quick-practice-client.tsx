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
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Target,
  Zap,
} from "lucide-react"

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
      { value: "TIMED", label: `Timed (${sprintMinutes} min)` },
      { value: "UNTIMED", label: "Untimed Learning" },
      { value: "WEAK", label: "Weak Topics Only" },
    ],
    [sprintMinutes]
  )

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
            subtitle="Build a focused MCQ sprint in seconds and launch right away."
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openModal({
                    title: "Customized Mock Test",
                    showSelectors: true,
                  })
                }
              >
                <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
                Custom Test
              </Button>
            }
          />

          {/* Main 2-column Sprint Configurator + Sticky Session Summary */}
          <section
            aria-label="Sprint configurator"
            className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
          >
            <div
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col gap-6 p-5 sm:p-6"
              )}
            >
              {/* Step 1: Select subject */}
              <div className="flex flex-col gap-2.5">
                <p className="font-display text-sm font-extrabold text-foreground">
                  1. Select subject
                </p>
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
                    className="h-9 rounded-full border border-border bg-surface-elevated px-3.5 text-xs font-bold text-foreground transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                  >
                    All Mixed
                  </ToggleGroupItem>
                  {subjects.map((subject) => (
                    <ToggleGroupItem
                      key={subject.id}
                      value={subject.id}
                      className="h-9 rounded-full border border-border bg-surface-elevated px-3.5 text-xs font-bold text-foreground transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                    >
                      {subject.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              {/* Step 2: Difficulty Level */}
              <div className="flex flex-col gap-2.5">
                <p className="font-display text-sm font-extrabold text-foreground">
                  2. Difficulty Level
                </p>
                <ToggleGroup
                  type="single"
                  value={sprintDifficulty}
                  onValueChange={(value) => {
                    if (value) setSprintDifficulty(value as SprintDifficulty)
                  }}
                  aria-label="Difficulty level"
                  className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
                >
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <ToggleGroupItem
                      key={opt.value}
                      value={opt.value}
                      className="h-11 rounded-xl border border-border bg-surface-elevated text-sm font-bold text-foreground transition-colors hover:bg-muted/50 data-[state=on]:border-primary data-[state=on]:bg-accent/60 data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                    >
                      {opt.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              {/* Step 3: Question Count */}
              <div className="flex flex-col gap-2.5">
                <p className="font-display text-sm font-extrabold text-foreground">
                  3. Question Count
                </p>
                <ToggleGroup
                  type="single"
                  value={String(activeSprint)}
                  onValueChange={(value) => {
                    if (value) setActiveSprint(Number(value))
                  }}
                  aria-label="Question count"
                  className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
                >
                  {SPRINT_COUNTS.map((count) => (
                    <ToggleGroupItem
                      key={count}
                      value={String(count)}
                      className="h-14 rounded-xl border border-border bg-surface-elevated font-display text-base font-extrabold text-foreground tabular-nums transition-colors hover:bg-muted/50 data-[state=on]:border-2 data-[state=on]:border-primary data-[state=on]:bg-accent/50 data-[state=on]:text-accent-text"
                    >
                      {count} Qs
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              {/* Step 4: Mode */}
              <div className="flex flex-col gap-2.5">
                <p className="font-display text-sm font-extrabold text-foreground">
                  4. Mode
                </p>
                <FilterSegmentGroup
                  value={sprintMode}
                  onValueChange={(value) => setSprintMode(value as SprintMode)}
                  options={sprintModeOptions}
                  ariaLabel="Practice mode"
                />
              </div>
            </div>

            {/* Sticky Session Summary Card */}
            <aside
              aria-label="Session summary"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-5 p-5 sm:p-6 lg:sticky lg:top-6"
              )}
            >
              <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
                Session Summary
              </h2>

              <dl className="flex flex-col gap-3.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-muted-foreground">Subject</dt>
                  <dd className="truncate font-extrabold text-foreground">
                    {sprintSubject ? sprintSubject.name : "All Mixed"}
                  </dd>
                </div>
                <Separator className="bg-border/60" />
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-muted-foreground">
                    Difficulty
                  </dt>
                  <dd className="font-extrabold text-foreground">
                    {sprintMode === "WEAK" ? "Adaptive" : sprintDifficultyLabel}
                  </dd>
                </div>
                <Separator className="bg-border/60" />
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-muted-foreground">
                    Questions
                  </dt>
                  <dd className="font-extrabold text-foreground tabular-nums">
                    {activeSprint} MCQs
                  </dd>
                </div>
                <Separator className="bg-border/60" />
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-muted-foreground">
                    Time Limit
                  </dt>
                  <dd className="font-extrabold text-foreground tabular-nums">
                    {sprintMode === "UNTIMED"
                      ? "Untimed"
                      : `${sprintMinutes} Minutes`}
                  </dd>
                </div>
                <Separator className="bg-border/60" />
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-muted-foreground">
                    Negative Marking
                  </dt>
                  <dd className="font-extrabold text-foreground tabular-nums">
                    -0.50 per wrong
                  </dd>
                </div>
              </dl>

              <Button
                type="button"
                size="lg"
                disabled={quickLaunchingId !== null}
                onClick={handleLaunchSprint}
                className="h-11 w-full rounded-xl text-sm font-extrabold"
              >
                {isSprintLaunching && <Spinner data-icon="inline-start" />}
                {isSprintLaunching
                  ? "Starting Sprint..."
                  : "Start Practice Sprint"}
              </Button>
            </aside>
          </section>

          {/* Subject Browser & Chapter Drill-down */}
          <section
            aria-label="Browse by subject"
            className="flex flex-col gap-4 pt-2"
          >
            <FilterToolbar
              aria-label="Search subjects"
              chips={rootChips}
              onResetAll={() => setSearch("")}
            >
              <div className="flex flex-col gap-0.5">
                <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
                  Browse by Subject
                </h2>
                <p className="text-xs font-semibold text-muted-foreground">
                  Drill into chapters, check mastery progress, and start chapter tests.
                </p>
              </div>

              <div className="flex flex-1 items-center gap-2.5 xl:max-w-md xl:justify-end">
                <FilterSearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search subjects or chapters in English or বাংলা..."
                  ariaLabel="Search subjects or chapters"
                  className="rounded-xl"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() =>
                    openModal({
                      title: "Customized Mock Test",
                      showSelectors: true,
                    })
                  }
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Create Test
                </Button>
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
                  "grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
                  fetching && "opacity-60"
                )}
              >
                {subjects.map((subject) => {
                  const { icon: Icon, iconToneClass } = getSubjectVisual(
                    `${subject.slug} ${subject.name}`
                  )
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
                        "group flex min-w-0 cursor-pointer flex-col justify-between gap-4 p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      )}
                    >
                      <div className="flex flex-col gap-3.5">
                        <div className="flex w-full items-center justify-between gap-3">
                          <span
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-xl",
                              iconToneClass
                            )}
                          >
                            <Icon
                              className="size-5"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                            aria-hidden="true"
                          />
                        </div>

                        <h3 className="line-clamp-2 font-display text-base leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground">
                          {subject.name}
                        </h3>
                      </div>

                      <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3.5">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                          <Layers
                            className="size-3.5 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>{chapterLabel}</span>
                        </p>

                        <div className="flex items-center gap-2.5">
                          <Progress
                            value={subject.avgMastery}
                            label={`${subject.name} mastery`}
                            className="flex-1"
                          />
                          <span
                            className={cn(
                              "shrink-0 text-xs font-extrabold tabular-nums",
                              subject.avgMastery > 0
                                ? "text-accent-text"
                                : "text-muted-foreground"
                            )}
                          >
                            {subject.avgMastery}%
                          </span>
                        </div>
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
