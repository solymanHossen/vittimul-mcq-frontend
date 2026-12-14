"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import type {
  ConfusionGroup,
  Exam,
  Subject,
  Topic,
  TopicMastery,
  TopicPrerequisite,
  VideoLesson,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  PlayCircle,
  Search,
  GitBranch,
  X,
} from "lucide-react"

interface CurriculumPayload {
  subjects: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  confusionGroups: ConfusionGroup[]
  topicMastery: TopicMastery[]
  pagination?: PaginationMeta
}

export function StudyMaterialsClient() {
  const router = useRouter()
  const [data, setData] = useState<CurriculumPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (debouncedSearch) params.set("q", debouncedSearch)
    params.set("page", String(page))
    params.set("pageSize", "8")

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

  const subjects = useMemo(() => {
    if (!data) return []
    return data.subjects.map((subject) => {
      const subjectTopics = data.topics.filter(
        (t) => t.subjectId === subject.id
      )
      const topicIds = new Set(subjectTopics.map((t) => t.id))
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
      const videoCount = data.videos.filter((v) =>
        topicIds.has(v.topicId)
      ).length
      return {
        ...subject,
        topics: subjectTopics,
        avgMastery,
        videoCount,
      }
    })
  }, [data])

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  )

  const handlePracticeTopic = async (topic: Topic) => {
    setLaunchingId(topic.id)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        topicId: topic.id,
        maxQuestions: 10,
        title: `${topic.name} — Study Practice`,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } finally {
      setLaunchingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-48 rounded-full" />
          <Skeleton className="h-11 w-72 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <EmptyState
        icon={<BookOpen className="size-5" />}
        title="Unable to load study materials"
        description="Please refresh the page."
      />
    )
  }

  if (selectedSubject) {
    const topicById = new Map(data.topics.map((t) => [t.id, t]))
    const masteryByTopic = new Map(
      data.topicMastery.map((m) => [m.topicId, m.masteryScore])
    )

    return (
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Back to subjects"
              className="size-10 shrink-0 rounded-full bg-card shadow-sm transition-all hover:-translate-x-0.5 hover:bg-card hover:shadow-md"
              onClick={() => setSelectedSubjectId(null)}
            >
              <ArrowLeft className="size-4.5" strokeWidth={1.9} />
            </Button>
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {selectedSubject.name}
              </h1>
              <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-card px-3 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
                {selectedSubject.topics.length}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {selectedSubject.topics.map((topic, idx) => {
            const mastery = masteryByTopic.get(topic.id) ?? 0
            const prereqs = data.prerequisites
              .filter((p) => p.topicId === topic.id)
              .map((p) => topicById.get(p.prerequisiteId)?.name)
              .filter(Boolean)
            const topicVideos = data.videos.filter(
              (v) => v.topicId === topic.id
            )

            return (
              <div
                key={topic.id}
                className="group flex min-w-0 flex-col justify-between gap-5 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.04] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.09] hover:shadow-lg sm:p-7"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-base font-semibold text-primary tabular-nums transition-transform duration-300 group-hover:scale-105">
                        {String(topic.order || idx + 1).padStart(2, "0")}
                      </span>
                      <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-[22px]">
                        {topic.name}
                      </h2>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
                        mastery > 0
                          ? "bg-primary/12 text-primary"
                          : "bg-secondary/80 text-muted-foreground"
                      )}
                    >
                      {mastery}%
                    </span>
                  </div>

                  {topic.description && (
                    <p className="study-copy text-base text-foreground/80">
                      {topic.description}
                    </p>
                  )}

                  <Progress
                    value={mastery}
                    label={`${topic.name} completion`}
                  />

                  {prereqs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <GitBranch className="size-4 shrink-0 text-primary" />
                      {prereqs.map((name) => (
                        <span
                          key={name}
                          className="rounded-full bg-secondary/75 px-3 py-1 font-medium text-foreground"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}

                  {topicVideos.length > 0 && (
                    <div className="flex flex-col gap-2 rounded-2xl bg-secondary/50 p-4">
                      {topicVideos.map((vid) => (
                        <div
                          key={vid.id}
                          className="flex items-center justify-between gap-3 text-[15px]"
                        >
                          <span className="flex min-w-0 items-center gap-2.5 font-medium text-foreground">
                            <PlayCircle
                              className="size-4.5 shrink-0 text-primary"
                              strokeWidth={1.85}
                            />
                            <span className="truncate">{vid.title}</span>
                          </span>
                          <span className="shrink-0 text-sm font-medium text-muted-foreground tabular-nums">
                            {Math.round(vid.durationSec / 60)}m
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <Button
                    type="button"
                    className="h-11 w-full rounded-full text-[15px] font-medium shadow-xs sm:w-auto sm:px-6"
                    disabled={launchingId !== null}
                    onClick={() => void handlePracticeTopic(topic)}
                  >
                    {launchingId === topic.id
                      ? "Preparing..."
                      : "Practice Chapter"}
                    <ArrowRight data-icon="inline-end" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>

        {data.confusionGroups.length > 0 && (
          <Card className="rounded-3xl border-0 bg-linear-to-br from-card via-card to-primary/[0.03] shadow-sm">
            <CardHeader className="px-6 sm:px-7">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                  <BookOpen
                    className="size-5"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="text-xl font-semibold tracking-tight">
                  Comparison Notes
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 px-6 sm:px-7 md:grid-cols-2">
              {data.confusionGroups.map((cg) => (
                <div
                  key={cg.id}
                  className="rounded-2xl bg-secondary/45 p-5 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-secondary/65 hover:shadow-sm"
                >
                  <p className="text-lg leading-snug font-semibold text-foreground sm:text-[19px]">
                    {cg.title}
                  </p>
                  <p className="study-copy mt-2 text-base text-foreground/80">
                    {cg.comparisonNote}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Study Materials
          </h1>
          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
            {data.pagination?.total ?? subjects.length}
          </span>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects or chapters..."
            aria-label="Search study materials"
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

      {subjects.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title="No subjects found"
          description="Try another keyword."
          action={
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setSearch("")}
            >
              Clear Search
            </Button>
          }
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
            fetching && "opacity-60"
          )}
        >
          {subjects.map((subject) => (
            <button
              key={subject.id}
              type="button"
              onClick={() => setSelectedSubjectId(subject.id)}
              className="group flex flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98]"
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
                    <BookOpen className="size-5.5" strokeWidth={1.85} />
                  </span>
                  {subject.videoCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/80 px-3 py-1 text-sm font-medium text-muted-foreground">
                      <PlayCircle
                        className="size-4 text-primary"
                        strokeWidth={1.9}
                      />
                      {subject.videoCount}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                    {subject.name}
                  </h2>
                  <p className="text-[15px] text-muted-foreground">
                    {subject.topics.length}{" "}
                    {subject.topics.length === 1 ? "Topic" : "Topics"}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <Progress
                  value={subject.avgMastery}
                  label={`${subject.name} progress`}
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
            </button>
          ))}
        </div>
      )}

      <PaginationBar
        pagination={data.pagination}
        onPageChange={setPage}
        loading={fetching}
      />
    </div>
  )
}
