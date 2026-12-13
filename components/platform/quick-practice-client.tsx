"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api from "@/lib/api"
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
import { Label } from "@/components/ui/label"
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
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react"

interface CurriculumPayload {
  subjects: Subject[]
  topics: Topic[]
  topicMastery: TopicMastery[]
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
  const [search, setSearch] = useState(initialSearch)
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
    let active = true
    async function load() {
      try {
        const res = await api.get<CurriculumPayload>("/curriculum")
        if (active) setData(res.data)
      } catch {
        if (active) setData(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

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
    const q = search.trim().toLowerCase()
    return data.subjects
      .map((subject) => {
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
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.topics.some(
            (t) =>
              t.name.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q)
          )
      )
  }, [data, search])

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
    params: { subjectId?: string; maxQuestions: number; title: string }
  ) => {
    setQuickLaunchingId(key)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        subjectId: params.subjectId,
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
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-10 w-56 rounded-2xl" />
          <Skeleton className="h-11 w-72 rounded-full" />
        </div>
        <Skeleton className="h-32 w-full rounded-3xl" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
    <div className="flex flex-col gap-7">
      {selectedSubject ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="flex flex-col gap-1.5">
              <Breadcrumb>
                <BreadcrumbList className="text-xs">
                  <BreadcrumbItem>
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setSelectedSubjectId(null)
                        setChapterSearch("")
                      }}
                    >
                      Quick Practice
                    </Button>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage className="font-medium">
                      {selectedSubject.name}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <PageHeader
                eyebrow="Chapter practice"
                title={selectedSubject.name}
                description="Focus on a chapter, or bring the whole subject together in one practice session."
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Search chapters..."
                  aria-label="Search chapters"
                  className="h-11 rounded-full bg-card pl-11"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-full bg-card px-5"
                onClick={() => {
                  setSelectedSubjectId(null)
                  setChapterSearch("")
                }}
              >
                <ArrowLeft data-icon="inline-start" />
                Back to Subjects
              </Button>
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <EmptyState
              icon={<Layers className="size-5" />}
              title="No matching chapters"
              description="Try clearing your search filter."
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
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredChapters.map((topic) => {
                const mastery = masteryByTopic.get(topic.id) ?? 0
                return (
                  <Card
                    key={topic.id}
                    className="group flex flex-col justify-between rounded-3xl transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm"
                  >
                    <CardHeader className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Layers className="size-5" />
                        </span>
                        <Badge
                          variant="secondary"
                          className="rounded-full font-mono text-xs"
                        >
                          {mastery}% Mastered
                        </Badge>
                      </div>
                      <div className="flex flex-col gap-1">
                        <CardTitle className="text-base">
                          {topic.name}
                        </CardTitle>
                        <CardDescription className="line-clamp-2 text-sm leading-relaxed">
                          {topic.description}
                        </CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <Progress
                        value={mastery}
                        label={`${topic.name} mastery`}
                      />
                    </CardContent>
                    <CardFooter className="grid grid-cols-2 gap-2.5">
                      <Button
                        type="button"
                        className="h-10 rounded-full text-xs font-medium"
                        onClick={() =>
                          openModal({
                            title: topic.name,
                            subjectId: selectedSubject.id,
                            topicId: topic.id,
                          })
                        }
                      >
                        Create Test
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 rounded-full text-xs font-medium"
                        onClick={() =>
                          openModal({
                            title: `${selectedSubject.name} — All Topics`,
                            subjectId: selectedSubject.id,
                          })
                        }
                      >
                        All Topics
                      </Button>
                    </CardFooter>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <PageHeader
              eyebrow="Quick practice"
              title="Your pace. Your practice."
              description="Choose a subject, set a goal, and turn a little spare time into steady progress."
            />

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a subject or chapter..."
                aria-label="Find a subject"
                className="h-11 rounded-full bg-card pr-10 pl-11"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-2 size-7 -translate-y-1/2 rounded-full"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          <Card className="rounded-3xl">
            <CardContent className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4 sm:items-center">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Target className="size-6" />
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="secondary"
                      className="rounded-full text-xs font-medium tracking-wider uppercase"
                    >
                      Featured Mode
                    </Badge>
                    <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
                      <Sparkles className="size-3" />
                      Practice with realistic marking
                    </span>
                  </div>
                  <h2 className="text-lg font-medium tracking-tight text-foreground sm:text-xl">
                    Customized Mock Test
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Build a session around your subjects, chapters, difficulty
                    levels, and exact question counts.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
                <div className="flex items-center gap-1 rounded-full border border-border bg-secondary/50 p-1">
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
                        className="h-9 rounded-full px-3.5 text-xs font-medium hover:bg-card"
                      >
                        <Zap data-icon="inline-start" />
                        {quickLaunchingId === key ? "..." : `${count} Qs`}
                      </Button>
                    )
                  })}
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="h-11 rounded-full px-6 font-medium"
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
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium tracking-tight text-foreground">
              Browse by Subject
            </h2>
            <span className="text-xs text-muted-foreground">
              {subjects.length} {subjects.length === 1 ? "subject" : "subjects"}{" "}
              available
            </span>
          </div>

          {subjects.length === 0 ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="No matching subjects found"
              description="Try searching with a different keyword or clear the filter."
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {subjects.map((subject) => {
                const Icon = getSubjectIcon(subject.slug)
                const chapterLabel =
                  subject.topics.length === 1
                    ? "1 Chapter"
                    : `${subject.topics.length} Chapters`
                const quickKey = `sub_${subject.id}`

                return (
                  <Card
                    key={subject.id}
                    className="group flex flex-col justify-between rounded-3xl transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm"
                  >
                    <CardHeader className="flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="size-5" />
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title={`Instant practice in ${subject.name}`}
                          disabled={quickLaunchingId !== null}
                          onClick={() =>
                            void handleInstantLaunch(quickKey, {
                              subjectId: subject.id,
                              maxQuestions: 10,
                              title: `${subject.name} — Quick Drill`,
                            })
                          }
                          className="h-8 rounded-full px-3 text-xs font-medium"
                        >
                          <Zap data-icon="inline-start" />
                          {quickLaunchingId === quickKey ? "..." : "Quick"}
                        </Button>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setSelectedSubjectId(subject.id)}
                        className="h-auto w-full flex-col items-start gap-1 rounded-xl p-0 text-left whitespace-normal hover:bg-transparent"
                      >
                        <CardTitle className="text-base">
                          {subject.name}
                        </CardTitle>
                        <CardDescription className="text-sm font-normal">
                          {chapterLabel} · Rapid MCQ Drills
                        </CardDescription>
                      </Button>
                    </CardHeader>

                    <CardFooter className="flex-col items-stretch gap-2.5">
                      <Progress
                        value={subject.avgMastery}
                        label={`${subject.name} completion`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setSelectedSubjectId(subject.id)}
                        className="h-auto w-full justify-between rounded-lg px-0 py-0.5 text-xs hover:bg-transparent"
                      >
                        <span className="font-medium text-muted-foreground">
                          {subject.avgMastery}% Completed
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-foreground transition-transform group-hover:translate-x-0.5">
                          Chapters
                          <ArrowRight className="size-3.5" />
                        </span>
                      </Button>
                    </CardFooter>
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Official shadcn Dialog + Select for Create Test */}
      <Dialog
        open={Boolean(modalTarget)}
        onOpenChange={(open) => {
          if (!open) setModalTarget(null)
        }}
      >
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Target className="size-5" />
              </span>
              <div className="flex flex-col gap-0.5 text-left">
                <DialogTitle>Create Test</DialogTitle>
                <DialogDescription className="text-xs uppercase">
                  Session Parameters · {modalTarget?.title}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            {modalTarget?.showSelectors && data && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    Subject
                  </Label>
                  <Select
                    value={modalSubjectId}
                    onValueChange={(v) => {
                      setModalSubjectId(v)
                      setModalTopicId("ALL")
                    }}
                  >
                    <SelectTrigger className="h-11 w-full rounded-2xl">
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
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      Chapter
                    </Label>
                    <Select
                      value={modalTopicId}
                      onValueChange={setModalTopicId}
                    >
                      <SelectTrigger className="h-11 w-full rounded-2xl">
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
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      Difficulty
                    </Label>
                    <Select
                      value={modalDifficulty}
                      onValueChange={setModalDifficulty}
                    >
                      <SelectTrigger className="h-11 w-full rounded-2xl">
                        <SelectValue placeholder="Mixed" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">Mixed</SelectItem>
                          <SelectItem value="1">Easy (1)</SelectItem>
                          <SelectItem value="2">Standard (2)</SelectItem>
                          <SelectItem value="3">Medium (3)</SelectItem>
                          <SelectItem value="4">Hard (4)</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="question-count"
                  className="text-xs font-medium tracking-wider text-muted-foreground uppercase"
                >
                  Question Count
                </Label>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="size-3.5" />~{estimatedMinutes} mins
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {QUESTION_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={questionCount === preset ? "default" : "outline"}
                    className="rounded-full text-xs font-medium"
                    onClick={() => setQuestionCount(preset)}
                  >
                    {preset}
                  </Button>
                ))}
              </div>

              <Input
                id="question-count"
                type="number"
                min={1}
                max={100}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="h-11 rounded-2xl text-base font-medium"
              />
              <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                Range: 1 – 100 Questions · Negative Marking -0.50
              </p>
            </div>

            {errorMsg && (
              <p className="text-xs text-destructive" role="alert">
                {errorMsg}
              </p>
            )}
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              type="button"
              size="lg"
              className="h-11 w-full rounded-full font-medium"
              disabled={creating}
              onClick={() => void handleStartPractice()}
            >
              {creating ? "Starting Practice..." : "Start Practice"}
              {!creating && <ArrowRight data-icon="inline-end" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full rounded-full"
              onClick={() => setModalTarget(null)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
