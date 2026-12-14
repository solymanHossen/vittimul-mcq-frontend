"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api from "@/lib/api"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import type { Exam, Subject, Topic, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { SearchInput } from "@/components/ui/search-input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  BookText,
  Calculator,
  ChevronRight,
  Clock,
  Dna,
  FlaskConical,
  Globe2,
  Landmark,
  Languages,
  Layers,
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

const QUESTION_PRESETS = [5, 10, 15, 25, 50] as const

function getSubjectIcon(slug: string) {
  const s = slug.toLowerCase()
  if (s.includes("bangladesh")) return Globe2
  if (s.includes("bangla")) return BookText
  if (s.includes("english")) return Languages
  if (s.includes("math")) return Calculator
  if (s.includes("bank") || s.includes("econ") || s.includes("ict")) {
    return Landmark
  }
  if (s.includes("phys")) return Atom
  if (s.includes("chem")) return FlaskConical
  if (s.includes("bio")) return Dna
  return BookOpen
}

export function QuickPracticeClient({
  initialSearch = "",
}: {
  initialSearch?: string
}) {
  const router = useRouter()
  const [data, setData] = useState<CurriculumPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [search, setSearch] = useState(initialSearch)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [chapterSearch, setChapterSearch] = useState("")
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )

  const [modalTarget, setModalTarget] = useState<TestModalTarget | null>(null)
  const [questionCount, setQuestionCount] = useState<number>(15)
  const [modalSubjectId, setModalSubjectId] = useState<string>("ALL")
  const [modalTopicId, setModalTopicId] = useState<string>("ALL")
  const [modalDifficulty, setModalDifficulty] = useState<string>("ALL")
  const [creating, setCreating] = useState(false)
  const [quickLaunchingId, setQuickLaunchingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "8",
    })
    if (debouncedSearch) params.set("q", debouncedSearch)

    setFetching(true)
    api
      .get<CurriculumPayload>(`/curriculum?${params.toString()}`, {
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) setData(res.data)
      })
      .catch(() => {
        if (!controller.signal.aborted && !data) setData(null)
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
          setFetching(false)
        }
      })

    return () => {
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, page])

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

  const openModal = (target: TestModalTarget, defaultCount = 15) => {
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
    } catch {
      setErrorMsg("Could not create practice session. Please try again.")
    } finally {
      setCreating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-10 w-56 rounded-2xl" />
          <Skeleton className="h-11 w-72 rounded-full" />
        </div>
        <Skeleton className="h-32 w-full rounded-3xl" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-3xl" />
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
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      {selectedSubject ? (
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-center gap-3.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Back to subjects"
                className="size-10 shrink-0 rounded-full bg-card shadow-sm transition-all hover:-translate-x-0.5 hover:bg-card hover:shadow-md"
                onClick={() => {
                  setSelectedSubjectId(null)
                  setChapterSearch("")
                }}
              >
                <ArrowLeft className="size-4.5" strokeWidth={1.9} />
              </Button>
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {selectedSubject.name}
                </h1>
                <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
                  {filteredChapters.length}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Search chapters..."
                  aria-label="Search chapters"
                  className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm transition-shadow focus-visible:shadow-md"
                />
                {chapterSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setChapterSearch("")}
                    className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                className="h-11 rounded-full bg-card px-5 text-sm font-medium shadow-sm hover:bg-secondary"
                onClick={() =>
                  openModal({
                    title: `${selectedSubject.name} — All Chapters`,
                    subjectId: selectedSubject.id,
                  })
                }
              >
                All Chapters Test
                <ChevronRight data-icon="inline-end" />
              </Button>
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <EmptyState
              icon={<Layers className="size-5" />}
              title="No matching chapters"
              description="Try another keyword."
              action={
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setChapterSearch("")}
                >
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredChapters.map((topic, idx) => {
                const mastery = masteryByTopic.get(topic.id) ?? 0
                const quickTopicKey = `topic_${topic.id}`
                return (
                  <div
                    key={topic.id}
                    className="group flex flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg sm:p-7"
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-sm font-semibold text-primary tabular-nums transition-transform duration-300 group-hover:scale-105">
                          {String(topic.order || idx + 1).padStart(2, "0")}
                        </span>
                        <span className="rounded-full bg-secondary/80 px-3 py-1 text-sm font-semibold text-primary tabular-nums">
                          {mastery}%
                        </span>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                          {topic.name}
                        </h2>
                        {topic.description && (
                          <p className="study-copy line-clamp-2 text-[15px] text-foreground/75">
                            {topic.description}
                          </p>
                        )}
                      </div>
                      <Progress
                        value={mastery}
                        label={`${topic.name} mastery`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Button
                        type="button"
                        disabled={quickLaunchingId !== null}
                        className="h-11 rounded-full text-sm font-medium shadow-xs"
                        onClick={() =>
                          void handleInstantLaunch(quickTopicKey, {
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                            maxQuestions: 10,
                            title: `${topic.name} — Quick Practice`,
                          })
                        }
                      >
                        <Zap data-icon="inline-start" />
                        {quickLaunchingId === quickTopicKey
                          ? "Starting..."
                          : "Start Practice"}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-11 rounded-full text-sm font-medium"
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
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Quick Practice
            </h1>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a subject or chapter..."
                aria-label="Find a subject"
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

          <section
            aria-label="Start a practice test"
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-1 rounded-full bg-card p-1.5 shadow-sm">
              {[5, 15, 25].map((count) => {
                const key = `preset_${count}`
                return (
                  <Button
                    key={count}
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={quickLaunchingId !== null}
                    onClick={() =>
                      void handleInstantLaunch(key, {
                        maxQuestions: count,
                        title: `Rapid ${count}-Question Sprint`,
                      })
                    }
                    className="h-9 rounded-full px-4 text-sm font-medium text-foreground hover:bg-primary/12 hover:text-primary"
                  >
                    <Zap data-icon="inline-start" className="text-primary" />
                    {quickLaunchingId === key ? "..." : `${count} Qs`}
                  </Button>
                )
              })}
            </div>

            <Button
              type="button"
              size="lg"
              className="h-11 rounded-full px-6 text-[15px] font-medium shadow-sm"
              onClick={() =>
                openModal({
                  title: "Customized Mock Test",
                  showSelectors: true,
                })
              }
            >
              Create Test
              <ChevronRight data-icon="inline-end" />
            </Button>
          </section>

          {subjects.length === 0 ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="No matching subjects found"
              description="Try another keyword."
              action={
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setSearch("")}
                >
                  Reset Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {subjects.map((subject) => {
                const Icon = getSubjectIcon(subject.slug)
                const chapterLabel =
                  subject.topics.length === 1
                    ? "1 Chapter"
                    : `${subject.topics.length} Chapters`
                const quickKey = `sub_${subject.id}`

                return (
                  <div
                    key={subject.id}
                    onClick={() => setSelectedSubjectId(subject.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        setSelectedSubjectId(subject.id)
                      }
                    }}
                    className="group flex cursor-pointer flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98]"
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="size-5.5" strokeWidth={1.85} />
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title={`Instant practice in ${subject.name}`}
                          disabled={quickLaunchingId !== null}
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleInstantLaunch(quickKey, {
                              subjectId: subject.id,
                              maxQuestions: 10,
                              title: `${subject.name} — Quick Drill`,
                            })
                          }}
                          className="h-8 rounded-full bg-secondary/80 px-3.5 text-xs font-semibold text-foreground hover:bg-primary hover:text-primary-foreground"
                        >
                          <Zap data-icon="inline-start" />
                          {quickLaunchingId === quickKey ? "..." : "Quick"}
                        </Button>
                      </div>

                      <div className="flex flex-col gap-1">
                        <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                          {subject.name}
                        </h2>
                        <p className="text-[15px] text-muted-foreground">
                          {chapterLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <Progress
                        value={subject.avgMastery}
                        label={`${subject.name} completion`}
                      />
                      <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
                        <span
                          className={
                            subject.avgMastery > 0
                              ? "text-primary"
                              : "text-muted-foreground"
                          }
                        >
                          {subject.avgMastery}%
                        </span>
                        <ArrowRight
                          className="size-4.5 text-muted-foreground/70 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-1 group-hover:text-primary"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </div>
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
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto rounded-3xl border-0 bg-card p-6 shadow-xl sm:max-w-md sm:p-7">
          <DialogHeader className="pb-1">
            <div className="flex items-center gap-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <Target className="size-5.5" strokeWidth={1.85} />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5 text-left">
                <DialogTitle className="text-xl font-semibold tracking-tight">
                  Create Test
                </DialogTitle>
                <DialogDescription className="truncate text-sm text-muted-foreground">
                  {modalTarget?.title}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <FieldGroup className="gap-4 py-1">
            {modalTarget?.showSelectors && data && (
              <>
                <Field>
                  <FieldLabel
                    htmlFor="practice-subject"
                    className="text-sm font-medium text-foreground"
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
                      className="h-11 w-full rounded-2xl border-0 bg-secondary/65 px-4 text-[15px] font-medium shadow-none focus:ring-2 focus:ring-primary/30"
                    >
                      <SelectValue placeholder="All Subjects" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-0 shadow-xl">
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

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel
                      htmlFor="practice-chapter"
                      className="text-sm font-medium text-foreground"
                    >
                      Chapter
                    </FieldLabel>
                    <Select
                      value={modalTopicId}
                      onValueChange={setModalTopicId}
                    >
                      <SelectTrigger
                        id="practice-chapter"
                        className="h-11 w-full rounded-2xl border-0 bg-secondary/65 px-4 text-[15px] font-medium shadow-none focus:ring-2 focus:ring-primary/30"
                      >
                        <SelectValue placeholder="All Chapters" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-0 shadow-xl">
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
                      className="text-sm font-medium text-foreground"
                    >
                      Difficulty
                    </FieldLabel>
                    <Select
                      value={modalDifficulty}
                      onValueChange={setModalDifficulty}
                    >
                      <SelectTrigger
                        id="practice-difficulty"
                        className="h-11 w-full rounded-2xl border-0 bg-secondary/65 px-4 text-[15px] font-medium shadow-none focus:ring-2 focus:ring-primary/30"
                      >
                        <SelectValue placeholder="Mixed" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-0 shadow-xl">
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

            <Field className="gap-2.5">
              <div className="flex items-center justify-between">
                <FieldLabel
                  htmlFor="question-count"
                  className="text-sm font-medium text-foreground"
                >
                  Questions
                </FieldLabel>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                  <Clock className="size-3.5" />~{estimatedMinutes} min
                </span>
              </div>

              <ToggleGroup
                type="single"
                value={String(questionCount)}
                onValueChange={(value) => {
                  if (value) setQuestionCount(Number(value))
                }}
                spacing={2}
                aria-label="Question count presets"
                className="grid w-full grid-cols-5 gap-2"
              >
                {QUESTION_PRESETS.map((preset) => (
                  <ToggleGroupItem
                    key={preset}
                    value={String(preset)}
                    className="h-10 min-w-0 rounded-2xl border-0 bg-secondary/65 text-sm font-semibold text-foreground tabular-nums transition-all hover:bg-secondary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
                  >
                    {preset}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <div className="flex items-center gap-3">
                <Input
                  id="question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-11 rounded-2xl border-0 bg-secondary/65 px-4 text-base font-semibold tabular-nums shadow-none focus-visible:ring-2 focus-visible:ring-primary/30"
                />
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  −0.50 negative
                </span>
              </div>
            </Field>

            {errorMsg && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {errorMsg}
              </p>
            )}
          </FieldGroup>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              size="lg"
              className="h-12 w-full rounded-full text-base font-semibold shadow-sm transition-transform duration-200 active:scale-[0.98]"
              disabled={creating}
              onClick={() => void handleStartPractice()}
            >
              {creating ? "Starting..." : "Start Practice"}
              {!creating && <ArrowRight data-icon="inline-end" />}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
