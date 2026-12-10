"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api from "@/lib/api"
import type { Exam, Subject, Topic, TopicMastery } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookText,
  Calculator,
  ChevronRight,
  Clock,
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
  return BookOpen
}

export function QuickPracticeClient() {
  const router = useRouter()
  const [data, setData] = useState<CurriculumPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [chapterSearch, setChapterSearch] = useState("")
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )

  // Create Test Modal State
  const [modalTarget, setModalTarget] = useState<TestModalTarget | null>(null)
  const [questionCount, setQuestionCount] = useState<number>(15)
  const [modalSubjectId, setModalSubjectId] = useState<string>("")
  const [modalTopicId, setModalTopicId] = useState<string>("")
  const [modalDifficulty, setModalDifficulty] = useState<string>("")
  const [creating, setCreating] = useState(false)
  const [quickLaunchingId, setQuickLaunchingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await api.get<CurriculumPayload>("/curriculum")
        if (active) setData(res.data)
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
        return {
          ...subject,
          topics,
          avgMastery,
        }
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
    if (!modalSubjectId) return data.topics
    return data.topics.filter((t) => t.subjectId === modalSubjectId)
  }, [data, modalSubjectId])

  const openModal = (target: TestModalTarget, defaultCount = 15) => {
    setErrorMsg("")
    setQuestionCount(defaultCount)
    setModalSubjectId(target.subjectId ?? "")
    setModalTopicId(target.topicId ?? "")
    setModalDifficulty("")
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
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        maxQuestions: clamped,
        subjectId: modalSubjectId || modalTarget.subjectId || undefined,
        topicId: modalTopicId || modalTarget.topicId || undefined,
        difficulty: modalDifficulty ? Number(modalDifficulty) : undefined,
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
      <div className="space-y-6">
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
    <div className="space-y-7">
      {selectedSubject ? (
        /* Chapter Drill-Down View */
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(null)
                    setChapterSearch("")
                  }}
                  className="hover:text-foreground hover:underline"
                >
                  Quick Practice
                </button>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="font-medium text-foreground">
                  {selectedSubject.name}
                </span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {selectedSubject.name}{" "}
                <span className="font-normal text-muted-foreground">
                  · Chapters
                </span>
              </h1>
              <p className="text-sm text-muted-foreground">
                Choose a specific chapter for focused drills or combine all
                topics in this subject.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Search chapters..."
                  aria-label="Search chapters"
                  className="h-11 rounded-full bg-card pl-11 shadow-2xs"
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
                <ArrowLeft className="h-4 w-4" />
                Back to Subjects
              </Button>
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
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
                  <div
                    key={topic.id}
                    className="group flex flex-col justify-between gap-6 rounded-3xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Layers className="h-5 w-5" />
                        </span>
                        <Badge
                          variant="secondary"
                          className="rounded-full font-mono text-[11px]"
                        >
                          {mastery}% Mastered
                        </Badge>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="text-base font-semibold tracking-tight text-foreground">
                          {topic.name}
                        </h3>
                        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {topic.description}
                        </p>
                      </div>

                      <Progress value={mastery} label={`${topic.name} mastery`} />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Button
                        type="button"
                        className="h-10 rounded-full text-xs font-semibold"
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
                        className="h-10 rounded-full text-xs font-semibold"
                        onClick={() =>
                          openModal({
                            title: `${selectedSubject.name} — All Topics`,
                            subjectId: selectedSubject.id,
                          })
                        }
                      >
                        All Topics
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* Main Quick Practice Hub */
        <>
          {/* Unified Header + Search Bar */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Quick Practice
              </h1>
              <p className="text-sm text-muted-foreground">
                Sharpen your speed and accuracy with focused topic-wise MCQ
                drills.
              </p>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a subject or chapter..."
                aria-label="Find a subject"
                className="h-11 rounded-full bg-card pr-10 pl-11 shadow-2xs"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Featured Mode: Customized Mock Test + 1-Click Quick Sprint Presets */}
          <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:p-7">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4 sm:items-center">
                <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                  <Target className="h-6 w-6" />
                </span>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="secondary"
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase"
                    >
                      Featured Mode
                    </Badge>
                    <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
                      <Sparkles className="h-3 w-3" />
                      Adaptive Negative-Marking Engine
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                    Customized Mock Test
                  </h2>
                  <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    Engineer your own exam sessions with targeted subjects,
                    chapters, difficulty levels, and exact question counts.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
                <div className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 p-1">
                  {[5, 15, 25].map((count) => {
                    const key = `preset_${count}`
                    return (
                      <button
                        key={count}
                        type="button"
                        disabled={quickLaunchingId !== null}
                        onClick={() =>
                          void handleInstantLaunch(key, {
                            maxQuestions: count,
                            title: `Rapid ${count}-Question Sprint`,
                          })
                        }
                        className="inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-card hover:shadow-2xs disabled:opacity-50"
                      >
                        <Zap className="h-3 w-3 text-muted-foreground" />
                        {quickLaunchingId === key ? "..." : `${count} Qs`}
                      </button>
                    )
                  })}
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="h-11 rounded-full px-6 font-semibold shadow-xs"
                  onClick={() =>
                    openModal({
                      title: "Customized Mock Test",
                      showSelectors: true,
                    })
                  }
                >
                  Create Test
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </section>

          {/* Subjects Grid Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Browse by Subject
            </h2>
            <span className="text-xs text-muted-foreground">
              {subjects.length} {subjects.length === 1 ? "subject" : "subjects"}{" "}
              available
            </span>
          </div>

          {subjects.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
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
                  subject.topics.length === 1 ? "1 Chapter" : `${subject.topics.length} Chapters`
                const quickKey = `sub_${subject.id}`

                return (
                  <div
                    key={subject.id}
                    className="group relative flex flex-col justify-between rounded-3xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="h-5 w-5" />
                        </span>

                        <button
                          type="button"
                          title={`Instant practice in ${subject.name}`}
                          disabled={quickLaunchingId !== null}
                          onClick={() =>
                            void handleInstantLaunch(quickKey, {
                              subjectId: subject.id,
                              maxQuestions: 10,
                              title: `${subject.name} — Quick Drill`,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-secondary/50 px-3 text-[11px] font-semibold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                        >
                          <Zap className="h-3 w-3" />
                          {quickLaunchingId === quickKey ? "..." : "Quick"}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedSubjectId(subject.id)}
                        className="block w-full text-left"
                      >
                        <h3 className="text-base font-semibold tracking-tight text-foreground">
                          {subject.name}
                        </h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {chapterLabel} · Rapid MCQ Drills
                        </p>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedSubjectId(subject.id)}
                      className="mt-6 block w-full space-y-2.5 text-left"
                    >
                      <Progress
                        value={subject.avgMastery}
                        label={`${subject.name} completion`}
                      />
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-muted-foreground">
                          {subject.avgMastery}% Completed
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-foreground transition-transform group-hover:translate-x-0.5">
                          Chapters
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Refined Create Test Modal */}
      {modalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-test-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-2xl">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setModalTarget(null)}
              className="absolute top-5 right-5 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <h3
                  id="create-test-title"
                  className="text-lg font-semibold tracking-tight text-foreground"
                >
                  Create Test
                </h3>
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Session Parameters · {modalTarget.title}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              {modalTarget.showSelectors && data && (
                <>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="modal-subject"
                      className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                    >
                      Subject
                    </Label>
                    <select
                      id="modal-subject"
                      value={modalSubjectId}
                      onChange={(e) => {
                        setModalSubjectId(e.target.value)
                        setModalTopicId("")
                      }}
                      className="h-11 w-full rounded-2xl border border-input bg-secondary/40 px-3.5 text-sm text-foreground outline-none focus:border-foreground"
                    >
                      <option value="">All Subjects</option>
                      {data.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="modal-topic"
                        className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                      >
                        Chapter
                      </Label>
                      <select
                        id="modal-topic"
                        value={modalTopicId}
                        onChange={(e) => setModalTopicId(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-input bg-secondary/40 px-3 text-sm text-foreground outline-none focus:border-foreground"
                      >
                        <option value="">All Chapters</option>
                        {modalTopics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="modal-difficulty"
                        className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                      >
                        Difficulty
                      </Label>
                      <select
                        id="modal-difficulty"
                        value={modalDifficulty}
                        onChange={(e) => setModalDifficulty(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-input bg-secondary/40 px-3 text-sm text-foreground outline-none focus:border-foreground"
                      >
                        <option value="">Mixed</option>
                        <option value="1">Easy (1)</option>
                        <option value="2">Standard (2)</option>
                        <option value="3">Medium (3)</option>
                        <option value="4">Hard (4)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="question-count"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Question Count
                  </Label>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />~{estimatedMinutes} mins
                  </span>
                </div>

                {/* Quick Preset Chips */}
                <div className="grid grid-cols-5 gap-2">
                  {QUESTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuestionCount(preset)}
                      className={`h-9 rounded-full text-xs font-semibold transition-colors ${
                        questionCount === preset
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-secondary/50 text-foreground hover:bg-secondary"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <Input
                  id="question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-12 rounded-2xl bg-secondary/40 text-base font-semibold"
                />
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Range: 1 – 100 Questions · Negative Marking -0.50
                </p>
              </div>

              {errorMsg && (
                <p className="text-xs text-destructive" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="space-y-2 pt-2">
                <Button
                  type="button"
                  size="lg"
                  className="h-12 w-full rounded-full font-semibold"
                  disabled={creating}
                  onClick={() => void handleStartPractice()}
                >
                  {creating ? "Starting Practice..." : "Start Practice"}
                  {!creating && <ArrowRight className="h-4 w-4" />}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full rounded-full text-muted-foreground"
                  onClick={() => setModalTarget(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
