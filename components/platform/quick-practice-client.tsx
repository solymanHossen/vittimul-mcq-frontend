"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { getSubjectVisual } from "@/lib/subject-icons"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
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
  X,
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
  const [questionCount, setQuestionCount] = useState<number>(15)
  const [modalSubjectId, setModalSubjectId] = useState<string>("ALL")
  const [modalTopicId, setModalTopicId] = useState<string>("ALL")
  const [modalDifficulty, setModalDifficulty] = useState<string>("ALL")
  const [creating, setCreating] = useState(false)
  const [quickLaunchingId, setQuickLaunchingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState("")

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
    if (modalSubjectId === "ALL") return data.topics
    return data.topics.filter((t) => t.subjectId === modalSubjectId)
  }, [data, modalSubjectId])

  const openModal = (target: TestModalTarget, defaultCount = activeSprint) => {
    setErrorMsg("")
    setQuestionCount(defaultCount)
    setModalSubjectId(target.subjectId ?? "ALL")
    setModalTopicId(target.topicId ?? "ALL")
    setModalDifficulty("ALL")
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

  const handleStartPractice = async () => {
    if (!modalTarget) return
    const clamped = Math.max(1, Math.min(100, Number(questionCount) || 15))
    setCreating(true)
    setErrorMsg("")
    try {
      const resolvedSubject =
        modalSubjectId !== "ALL" ? modalSubjectId : modalTarget.subjectId
      const resolvedTopic =
        modalTopicId !== "ALL" ? modalTopicId : modalTarget.topicId
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        maxQuestions: clamped,
        subjectId: resolvedSubject || undefined,
        topicId: resolvedTopic || undefined,
        difficulty:
          modalDifficulty !== "ALL" ? Number(modalDifficulty) : undefined,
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
      setCreating(false)
    }
  }

  if (loading) {
    return (
      <div
        className="flex min-w-0 flex-col gap-3.5"
        role="status"
        aria-label="Loading quick practice"
        aria-busy="true"
      >
        <span className="sr-only">Loading quick practice subjects…</span>
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-lg sm:size-11" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-48 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Skeleton className="h-10 w-60 rounded-md" />
          <Skeleton className="h-10 w-72 rounded-md" />
          <Skeleton className="h-10 w-32 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-32 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      </div>
    )
  }

  const estimatedMinutes = Math.max(
    5,
    Math.min(180, Math.round((Number(questionCount) || 15) * 1.2))
  )

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {curriculumQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-bold">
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
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Chapter Drill-down Header */}
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="shrink-0 rounded-md"
                aria-label="Back to subjects"
                onClick={() => {
                  setSelectedSubjectId(null)
                  setChapterSearch("")
                }}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  {selectedSubject.name}
                </h1>
                <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                  {filteredChapters.length}
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:w-64">
                <InputGroupAddon align="inline-start" className="pl-3">
                  <Search className="text-muted-foreground" aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Search chapters..."
                  aria-label="Search chapters"
                  className="h-full text-sm font-semibold"
                />
                {chapterSearch && (
                  <InputGroupAddon align="inline-end" className="pr-1">
                    <InputGroupButton
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Clear search"
                      onClick={() => setChapterSearch("")}
                    >
                      <X aria-hidden="true" />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>

              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                className="h-10 rounded-md font-extrabold text-accent-text hover:text-accent-text"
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
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-surface-elevated py-5 shadow-2xs">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="size-10 rounded-lg bg-accent text-accent-text"
                  >
                    <Layers aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="font-display font-extrabold">
                    No matching chapters
                  </EmptyTitle>
                  <EmptyDescription className="font-semibold">
                    Try another keyword.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-md font-bold"
                    onClick={() => setChapterSearch("")}
                  >
                    Clear Search
                  </Button>
                </EmptyContent>
              </Empty>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredChapters.map((topic, idx) => {
                const mastery = masteryByTopic.get(topic.id) ?? 0
                const quickTopicKey = `topic_${topic.id}`
                const isLaunching = quickLaunchingId === quickTopicKey
                return (
                  <div
                    key={topic.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 sm:p-4"
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-xs font-extrabold text-accent-text tabular-nums">
                          {String(topic.order || idx + 1).padStart(2, "0")}
                        </span>
                        <Badge
                          variant={mastery > 0 ? "accent" : "outline"}
                          className={cn(
                            "rounded-sm font-extrabold tabular-nums",
                            mastery > 0 &&
                              "border-primary/20 text-accent-text"
                          )}
                        >
                          {mastery}%
                        </Badge>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <h2 className="font-display text-base leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-lg">
                          {topic.name}
                        </h2>
                        {topic.description && (
                          <p className="line-clamp-2 text-xs leading-relaxed font-semibold text-pretty wrap-anywhere text-muted-foreground sm:text-sm">
                            {topic.description}
                          </p>
                        )}
                      </div>
                      <Progress
                        value={mastery}
                        label={`${topic.name} mastery`}
                        className="h-1.5"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={quickLaunchingId !== null}
                        className="h-9 rounded-md font-extrabold"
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
                        className="h-9 rounded-md font-bold"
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
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Page Header */}
          <header className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs sm:size-11">
              <Zap className="size-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                Quick Practice
              </h1>
              <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground sm:text-sm">
                Practice topic-wise MCQs and build your accuracy.
              </p>
            </div>
          </header>

          {/* Single-Row Control Bar: Sprint Presets | Search | Create Test */}
          <section
            aria-label="Practice controls"
            className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between"
          >
            <ToggleGroup
              type="single"
              value={String(activeSprint)}
              onValueChange={(value) => {
                if (!value) return
                const count = Number(value)
                setActiveSprint(count)
                void handleInstantLaunch(`preset_${count}`, {
                  maxQuestions: count,
                  title: `Rapid ${count}-Question Sprint`,
                })
              }}
              aria-label="Quick sprint question count"
              className="inline-flex w-fit items-center gap-1 rounded-md border border-border bg-surface-elevated p-1 shadow-2xs"
            >
              {SPRINT_COUNTS.map((count) => {
                const key = `preset_${count}`
                const isLaunching = quickLaunchingId === key
                return (
                  <ToggleGroupItem
                    key={count}
                    value={String(count)}
                    disabled={quickLaunchingId !== null}
                    className="h-8 gap-1.5 rounded-sm px-3 text-xs font-extrabold text-foreground transition-colors hover:bg-muted/60 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:text-sm"
                  >
                    {isLaunching ? (
                      <Spinner />
                    ) : (
                      <Zap className="size-3.5" aria-hidden="true" />
                    )}
                    {isLaunching ? "Starting..." : `${count} Qs`}
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>

            <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center lg:justify-end">
              <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:max-w-md lg:w-96">
                <InputGroupAddon align="inline-start" className="pl-3">
                  <Search className="text-muted-foreground" aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search subjects or chapters..."
                  aria-label="Search subjects or chapters"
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

              <Button
                type="button"
                size="sm"
                className="h-10 w-full shrink-0 rounded-md px-4 text-sm font-extrabold sm:w-auto"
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
          </section>

          {/* 4-Column Subject Grid */}
          {subjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-surface-elevated py-5 shadow-2xs">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="size-10 rounded-lg bg-accent text-accent-text"
                  >
                    <Search aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="font-display font-extrabold">
                    No matching subjects found
                  </EmptyTitle>
                  <EmptyDescription className="font-semibold">
                    Try another keyword or clear your search.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-md font-bold"
                    onClick={() => setSearch("")}
                  >
                    Reset Search
                  </Button>
                </EmptyContent>
              </Empty>
            </div>
          ) : (
            <div
              className={cn(
                "grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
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
                    className="group flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-md",
                          iconToneClass
                        )}
                      >
                        <Icon
                          className="size-4.5"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      </span>
                      <h2 className="line-clamp-2 min-w-0 flex-1 font-display text-base leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground">
                        {subject.name}
                      </h2>
                    </div>

                    <div className="flex flex-col gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground sm:text-sm">
                        <Layers
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{chapterLabel}</span>
                      </p>

                      <div className="flex items-center gap-2.5">
                        <Progress
                          value={subject.avgMastery}
                          label={`${subject.name} mastery`}
                          className="h-1.5 flex-1"
                        />
                        <span
                          className={cn(
                            "shrink-0 text-xs font-extrabold tabular-nums sm:text-sm",
                            subject.avgMastery > 0
                              ? "text-accent-text"
                              : "text-muted-foreground"
                          )}
                        >
                          {subject.avgMastery}%
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                          aria-hidden="true"
                        />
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
        <DialogContent className="max-h-svh overflow-y-auto rounded-lg border border-border bg-surface-elevated p-4 sm:max-w-md sm:p-5">
          <DialogHeader className="pb-1">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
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
                <DialogDescription className="truncate text-xs font-semibold text-muted-foreground sm:text-sm">
                  {modalTarget?.title}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <FieldGroup className="gap-3.5 py-1">
            {modalTarget?.showSelectors && data && (
              <>
                <Field>
                  <FieldLabel
                    htmlFor="practice-subject"
                    className="text-sm font-bold text-foreground"
                  >
                    Subject
                  </FieldLabel>
                  <Select
                    value={modalSubjectId}
                    onValueChange={(v) => {
                      setModalSubjectId(v)
                      setModalTopicId("ALL")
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
                </Field>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Field>
                    <FieldLabel
                      htmlFor="practice-chapter"
                      className="text-sm font-bold text-foreground"
                    >
                      Chapter
                    </FieldLabel>
                    <Select
                      value={modalTopicId}
                      onValueChange={setModalTopicId}
                    >
                      <SelectTrigger
                        id="practice-chapter"
                        className="h-10 w-full rounded-md border-border bg-background px-3 text-sm font-bold"
                      >
                        <SelectValue placeholder="All Chapters" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Chapters</SelectItem>
                          {modalTopics.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel
                      htmlFor="practice-difficulty"
                      className="text-sm font-bold text-foreground"
                    >
                      Difficulty
                    </FieldLabel>
                    <Select
                      value={modalDifficulty}
                      onValueChange={setModalDifficulty}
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
                  </Field>
                </div>
              </>
            )}

            <Field className="gap-2">
              <div className="flex items-center justify-between">
                <FieldLabel
                  htmlFor="question-count"
                  className="text-sm font-bold text-foreground"
                >
                  Questions
                </FieldLabel>
                <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                  <Clock className="size-3.5" aria-hidden="true" />~
                  {estimatedMinutes} min
                </Badge>
              </div>

              <ToggleGroup
                type="single"
                value={String(questionCount)}
                onValueChange={(value) => {
                  if (value) setQuestionCount(Number(value))
                }}
                spacing={2}
                aria-label="Question count presets"
                className="grid w-full grid-cols-5 gap-1.5"
              >
                {QUESTION_PRESETS.map((preset) => (
                  <ToggleGroupItem
                    key={preset}
                    value={String(preset)}
                    className="h-9 min-w-0 rounded-md border border-border bg-background text-sm font-extrabold text-foreground tabular-nums transition-colors hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {preset}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <div className="flex items-center gap-2.5">
                <Input
                  id="question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-10 rounded-md border-border bg-background px-3 text-base font-extrabold tabular-nums"
                />
                <span className="shrink-0 text-xs font-bold text-muted-foreground">
                  −0.50 negative
                </span>
              </div>
            </Field>

            {errorMsg && (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="font-bold">
                  {errorMsg}
                </AlertDescription>
              </Alert>
            )}
          </FieldGroup>

          <DialogFooter className="pt-1">
            <Button
              type="button"
              size="sm"
              className="h-10 w-full rounded-md text-sm font-extrabold"
              disabled={creating}
              onClick={() => void handleStartPractice()}
            >
              {creating && <Spinner data-icon="inline-start" />}
              {creating ? "Starting..." : "Start Practice"}
              {!creating && (
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
