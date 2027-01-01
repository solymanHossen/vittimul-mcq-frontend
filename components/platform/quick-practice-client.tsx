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
  ArrowRight,
  ChevronRight,
  Clock,
  Layers,
  Plus,
  Search,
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

const SPRINT_COUNTS = [5, 15, 25] as const
const QUESTION_PRESETS = [5, 10, 15, 25, 50] as const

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
  const [activeSprint, setActiveSprint] = useState<number>(5)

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
        questionCount: "15",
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
      maxQuestions: number
      title: string
    }
  ) => {
    setQuickLaunchingId(key)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        subjectId: params.subjectId,
        topicId: params.topicId,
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
    const clamped = Math.max(1, Math.min(100, Number(values.questionCount) || 15))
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

  const sprintOptions: FilterSegmentOption[] = useMemo(
    () =>
      SPRINT_COUNTS.map((count) => {
        const key = `preset_${count}`
        const isLaunching = quickLaunchingId === key
        return {
          value: String(count),
          label: isLaunching ? "Starting..." : `${count} Qs`,
          icon: isLaunching ? (
            <Spinner />
          ) : (
            <Zap className="size-3.5" aria-hidden="true" />
          ),
        }
      }),
    [quickLaunchingId]
  )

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
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Skeleton className="h-11 w-64 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row xl:max-w-2xl xl:justify-end">
            <Skeleton className="h-11 flex-1 rounded-md" />
            <Skeleton className="h-11 w-36 rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-48 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      </div>
    )
  }

  const estimatedMinutes = Math.max(
    5,
    Math.min(180, Math.round((Number(watchedQuestionCount) || 15) * 1.2))
  )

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
              className="rounded-md font-extrabold"
              onClick={() => void curriculumQuery.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {selectedSubject ? (
        <div className="flex w-full min-w-0 flex-col gap-5">
          {/* Chapter Drill-down Header */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0 rounded-md"
                aria-label="Back to subjects"
                onClick={() => {
                  setSelectedSubjectId(null)
                  setChapterSearch("")
                }}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="truncate font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {selectedSubject.name}
                </h1>
                <Badge
                  variant="accent"
                  className="px-2.5 py-0.5 text-sm font-extrabold tabular-nums"
                >
                  {filteredChapters.length}
                </Badge>
              </div>
            </div>

            <Button
              type="button"
              variant="outline-primary"
              size="sm"
              className="h-11 rounded-md px-4 text-sm font-extrabold text-accent-text hover:text-accent-text sm:text-base"
              onClick={() =>
                openModal({
                  title: `${selectedSubject.name} — All Chapters`,
                  subjectId: selectedSubject.id,
                })
              }
            >
              All Chapters Test
              <ChevronRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </header>

          {/* Chapter Filter Toolbar */}
          <FilterToolbar
            aria-label="Filter chapters and sprint length"
            chips={chapterChips}
            onResetAll={() => setChapterSearch("")}
          >
            <FilterSegmentGroup
              value={String(activeSprint)}
              onValueChange={(value) => setActiveSprint(Number(value))}
              options={SPRINT_COUNTS.map((count) => ({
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
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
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
                      "flex min-w-0 flex-col justify-between gap-5 p-4 ease-out sm:p-5"
                    )}
                  >
                    <div className="flex flex-col gap-3.5">
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-extrabold text-accent-text tabular-nums">
                          {String(topic.order || idx + 1).padStart(2, "0")}
                        </span>
                        <Badge
                          variant={mastery > 0 ? "accent" : "outline"}
                          className="shrink-0 px-2.5 py-0.5 text-sm font-extrabold tabular-nums"
                        >
                          {mastery}%
                        </Badge>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                          {topic.name}
                        </h2>
                        {topic.description && (
                          <p className="line-clamp-2 text-sm leading-relaxed font-semibold text-pretty wrap-anywhere text-muted-foreground sm:text-base">
                            {topic.description}
                          </p>
                        )}
                      </div>

                      <Progress
                        value={mastery}
                        label={`${topic.name} mastery`}
                        className="h-2"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 border-t border-border/75 pt-4">
                      <Button
                        type="button"
                        size="sm"
                        disabled={quickLaunchingId !== null}
                        className="h-11 rounded-md text-sm font-extrabold sm:text-base"
                        onClick={() =>
                          void handleInstantLaunch(quickTopicKey, {
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                            maxQuestions: activeSprint,
                            title: `${topic.name} — Quick Practice`,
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
                        className="h-11 rounded-md text-sm font-extrabold sm:text-base"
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
          <h1 className="sr-only">Quick Practice</h1>

          {/* Unified Top Toolbar: Rapid Sprints | Search | + Create Test */}
          <FilterToolbar
            aria-label="Quick practice controls"
            chips={rootChips}
            onResetAll={() => setSearch("")}
          >
            <FilterSegmentGroup
              value={String(activeSprint)}
              onValueChange={(value) => {
                if (quickLaunchingId !== null) return
                const count = Number(value)
                setActiveSprint(count)
                void handleInstantLaunch(`preset_${count}`, {
                  maxQuestions: count,
                  title: `Rapid ${count}-Question Sprint`,
                })
              }}
              options={sprintOptions}
              ariaLabel="Quick sprint question count"
            />

            <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
              <FilterSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search subjects or chapters in English or বাংলা..."
                ariaLabel="Search subjects or chapters"
              />

              <Button
                type="button"
                size="sm"
                className="h-11 w-full shrink-0 rounded-md px-4 text-sm font-extrabold sm:w-auto sm:text-base"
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

          {/* 4-Column Subject Grid */}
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
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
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
                      "group flex min-w-0 flex-col justify-between gap-5 p-4 text-left ease-out hover:bg-muted/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
                    )}
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex w-full items-center justify-between gap-3">
                        <span
                          className={cn(
                            "flex size-12 shrink-0 items-center justify-center rounded-md",
                            iconToneClass
                          )}
                        >
                          <Icon
                            className="size-6"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </span>
                        <ChevronRight
                          className="size-5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </div>

                      <h2 className="line-clamp-2 font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                        {subject.name}
                      </h2>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-border/75 pt-4">
                      <p className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground sm:text-base">
                        <Layers
                          className="size-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <span>{chapterLabel}</span>
                      </p>

                      <div className="flex items-center gap-3">
                        <Progress
                          value={subject.avgMastery}
                          label={`${subject.name} mastery`}
                          className="h-2 flex-1"
                        />
                        <span
                          className={cn(
                            "shrink-0 text-base font-extrabold tabular-nums",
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
        </>
      )}

      {/* Create Test Dialog */}
      <Dialog
        open={Boolean(modalTarget)}
        onOpenChange={(open) => {
          if (!open) setModalTarget(null)
        }}
      >
        <DialogContent className="max-h-svh overflow-y-auto rounded-lg border border-border bg-surface-elevated p-5 sm:max-w-md sm:p-6">
          <DialogHeader className="pb-1">
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
                <Target
                  className="size-5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5 text-left">
                <DialogTitle className="font-display text-xl font-extrabold tracking-tight">
                  Create Test
                </DialogTitle>
                <DialogDescription className="truncate text-sm font-semibold text-muted-foreground">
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
                      className="text-sm font-bold text-foreground"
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
                            className="h-10 w-full rounded-md border-border bg-background px-3 text-sm font-bold"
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
                        className="text-sm font-bold text-foreground"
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
                              className="h-10 w-full rounded-md border-border bg-background px-3 text-sm font-bold"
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
                        className="text-sm font-bold text-foreground"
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
                              className="h-10 w-full rounded-md border-border bg-background px-3 text-sm font-bold"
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
                <div className="flex items-center justify-between">
                  <FieldLabel
                    htmlFor="question-count"
                    className="text-sm font-bold text-foreground"
                  >
                    Questions
                  </FieldLabel>
                  <Badge className="rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text tabular-nums sm:text-sm">
                    <Clock className="size-3.5" aria-hidden="true" />~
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
                          className="h-10 min-w-0 rounded-md border border-border bg-background text-sm font-extrabold text-foreground tabular-nums transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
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
                    className="h-11 rounded-md border-border bg-background px-3 text-base font-extrabold tabular-nums"
                    {...practiceForm.register("questionCount")}
                  />
                  <span className="shrink-0 text-sm font-semibold text-muted-foreground">
                    −0.50 negative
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
                size="sm"
                className="h-11 w-full rounded-md text-sm font-extrabold sm:text-base"
                disabled={practiceForm.formState.isSubmitting}
              >
                {practiceForm.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                {practiceForm.formState.isSubmitting
                  ? "Starting..."
                  : "Start Practice"}
                {!practiceForm.formState.isSubmitting && (
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
