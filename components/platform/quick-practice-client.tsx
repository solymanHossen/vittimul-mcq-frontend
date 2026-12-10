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
  ChevronRight,
  Layers,
  Search,
  Target,
  BookOpen,
  X,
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
          s.topics.some((t) => t.name.toLowerCase().includes(q))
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

  const openModal = (target: TestModalTarget) => {
    setErrorMsg("")
    setQuestionCount(15)
    setModalSubjectId(target.subjectId ?? "")
    setModalTopicId(target.topicId ?? "")
    setModalDifficulty("")
    setModalTarget(target)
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
        <Skeleton className="h-28 w-full rounded-3xl" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-3xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {selectedSubject ? (
        /* Chapter Drill-Down View (Screenshot #5 Business Logic) */
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={chapterSearch}
                onChange={(e) => setChapterSearch(e.target.value)}
                placeholder="Search chapters..."
                aria-label="Search chapters"
                className="h-11 rounded-full pl-11"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-fit rounded-full"
              onClick={() => {
                setSelectedSubjectId(null)
                setChapterSearch("")
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Subjects
            </Button>
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {selectedSubject.name}{" "}
            <span className="text-muted-foreground">— Chapters</span>
          </h2>

          {filteredChapters.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
              title="No matching chapters"
              description="Try clearing your search filter."
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredChapters.map((topic) => (
                <div
                  key={topic.id}
                  className="flex flex-col justify-between gap-5 rounded-3xl border border-border bg-card p-6"
                >
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
                      <Layers className="h-4 w-4" />
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-foreground">
                        {topic.name}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {topic.description}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full"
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
                      variant="secondary"
                      className="rounded-full"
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
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Main Quick Practice Subject Selector (Screenshot #4 Business Logic) */
        <>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <p className="text-sm font-medium text-muted-foreground">
              Sharpen your skills with rapid sessions
            </p>
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a subject..."
                aria-label="Find a subject"
                className="h-11 rounded-full pl-11"
              />
            </div>
          </div>

          {/* Featured Mode: Customized Mock Test */}
          <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-border bg-card p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Target className="h-6 w-6" />
              </span>
              <div className="space-y-1">
                <Badge variant="secondary" className="rounded-full text-[10px] uppercase">
                  Featured Mode
                </Badge>
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  Customized Mock Test
                </h2>
                <p className="text-xs text-muted-foreground">
                  Engineer your own exam sessions with targeted topics and
                  difficulty.
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full shrink-0 rounded-full sm:w-auto"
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

          {/* Subjects Grid */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                onClick={() => setSelectedSubjectId(subject.id)}
                className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 text-left transition-all hover:border-foreground/30 hover:shadow-sm"
              >
                <div className="space-y-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-foreground">
                      {subject.name}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {subject.topics.length} Chapters · Rapid MCQ Drills
                    </p>
                  </div>
                </div>

                <div className="mt-6 space-y-2">
                  <Progress
                    value={subject.avgMastery}
                    label={`${subject.name} completion`}
                  />
                  <p className="text-xs font-medium text-muted-foreground">
                    {subject.avgMastery}% Completed
                  </p>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Create Test Session Parameters Modal (Screenshot #6 Business Logic) */}
      {modalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-test-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-xl">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setModalTarget(null)}
              className="absolute top-5 right-5 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <h3
                  id="create-test-title"
                  className="text-lg font-semibold text-foreground"
                >
                  Create Test
                </h3>
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Session Parameters
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              {modalTarget.showSelectors && data && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="modal-subject" className="text-xs uppercase">
                      Subject
                    </Label>
                    <select
                      id="modal-subject"
                      value={modalSubjectId}
                      onChange={(e) => {
                        setModalSubjectId(e.target.value)
                        setModalTopicId("")
                      }}
                      className="h-11 w-full rounded-2xl border border-input bg-background px-3.5 text-sm text-foreground"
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
                      <Label htmlFor="modal-topic" className="text-xs uppercase">
                        Chapter
                      </Label>
                      <select
                        id="modal-topic"
                        value={modalTopicId}
                        onChange={(e) => setModalTopicId(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-input bg-background px-3 text-sm text-foreground"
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
                        className="text-xs uppercase"
                      >
                        Difficulty
                      </Label>
                      <select
                        id="modal-difficulty"
                        value={modalDifficulty}
                        onChange={(e) => setModalDifficulty(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-input bg-background px-3 text-sm text-foreground"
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

              <div className="space-y-1.5">
                <Label
                  htmlFor="question-count"
                  className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
                >
                  Question Count
                </Label>
                <Input
                  id="question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-12 rounded-2xl bg-secondary/50 text-base font-semibold"
                />
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Range: 1 – 100 Questions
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
