"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { getSubjectVisual } from "@/lib/subject-icons"
import { formatVideoDuration } from "@/lib/youtube"
import { YouTubeLessonPlayer } from "@/components/platform/youtube-lesson-player"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import type {
  ConfusionGroup,
  Exam,
  Subject,
  Topic,
  TopicMastery,
  TopicPrerequisite,
  UserVideoProgressSummary,
  VideoLesson,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Layers,
  Play,
  PlayCircle,
  Search,
  X,
} from "lucide-react"

interface CurriculumPayload {
  subjects: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  videoProgress?: Record<string, UserVideoProgressSummary>
  confusionGroups: ConfusionGroup[]
  topicMastery: TopicMastery[]
  pagination?: PaginationMeta
}

export function StudyMaterialsClient() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(debouncedSearch)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)
  const [activeLessonModal, setActiveLessonModal] = useState<{
    topic: Topic
    video: VideoLesson
  } | null>(null)
  const [localVideoProgress, setLocalVideoProgress] = useState<
    Record<string, UserVideoProgressSummary>
  >({})

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({
      q: debouncedSearch,
      page,
      pageSize: 8,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (debouncedSearch) params.set("q", debouncedSearch)
      params.set("page", String(page))
      params.set("pageSize", "8")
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
      const videoCount = data.videos.filter(
        (v) => v.topicId && topicIds.has(v.topicId)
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

  const handlePracticeTopic = async (
    topic: Topic,
    options?: { videoLessonId?: string; requireVideoBeforeExam?: boolean }
  ) => {
    setLaunchingId(topic.id)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        topicId: topic.id,
        maxQuestions: 10,
        title: `${topic.name} — Study Practice`,
        ...(options?.videoLessonId
          ? {
              videoLessonId: options.videoLessonId,
              requireVideoBeforeExam: options.requireVideoBeforeExam ?? false,
              minVideoWatchPercent: 80,
            }
          : {}),
      })
      setActiveLessonModal(null)
      router.push(`/exams/${res.data.exam.id}`)
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Unable to launch topic practice right now."
      )
    } finally {
      setLaunchingId(null)
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-5"
        role="status"
        aria-label="Loading study materials"
        aria-busy="true"
      >
        <span className="sr-only">Loading study materials…</span>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Skeleton className="rounded-lg size-12 sm:size-13" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="rounded-sm h-7 w-48" />
              <Skeleton className="rounded-sm h-4 w-72" />
            </div>
          </div>
          <Skeleton className="rounded-md h-11 w-80" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="rounded-lg bg-surface-elevated shadow-xs h-36 w-full" />
          ))}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="rounded-lg bg-surface-elevated shadow-xs border border-border py-10">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpen aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="font-extrabold">
              Unable to load study materials
            </EmptyTitle>
            <EmptyDescription>
              Please try again or refresh the page.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void curriculumQuery.refetch()}
            >
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  if (selectedSubject) {
    const topicById = new Map(data.topics.map((t) => [t.id, t]))
    const masteryByTopic = new Map(
      data.topicMastery.map((m) => [m.topicId, m.masteryScore])
    )

    return (
      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Back to subjects"
              onClick={() => setSelectedSubjectId(null)}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 className="truncate font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {selectedSubject.name}
              </h1>
              <Badge variant="accent" className="font-extrabold tabular-nums">
                {selectedSubject.topics.length}
              </Badge>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {selectedSubject.topics.map((topic, idx) => {
            const mastery = masteryByTopic.get(topic.id) ?? 0
            const prereqs = data.prerequisites
              .filter((p) => p.topicId === topic.id)
              .map((p) => topicById.get(p.prerequisiteId)?.name)
              .filter(Boolean)
            const topicVideos = data.videos.filter(
              (v) => v.topicId === topic.id
            )
            const isLaunching = launchingId === topic.id

            return (
              <Card
                key={topic.id}
                className="rounded-lg bg-surface-elevated shadow-xs flex min-w-0 flex-col justify-between gap-4 border border-border p-5"
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="rounded-md flex size-10 shrink-0 items-center justify-center bg-accent text-sm font-extrabold text-accent-text tabular-nums">
                        {String(topic.order || idx + 1).padStart(2, "0")}
                      </span>
                      <h2 className="leading-relaxed wrap-anywhere text-pretty text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                        {topic.name}
                      </h2>
                    </div>
                    <Badge
                      variant={mastery > 0 ? "accent" : "outline"}
                      className="shrink-0 font-extrabold tabular-nums"
                    >
                      {mastery}%
                    </Badge>
                  </div>

                  {topic.description && (
                    <p className="leading-relaxed wrap-anywhere text-pretty text-sm font-medium text-muted-foreground sm:text-base">
                      {topic.description}
                    </p>
                  )}

                  <Progress
                    value={mastery}
                    label={`${topic.name} completion`}
                    className="h-1.5"
                  />

                  {prereqs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <GitBranch
                        className="size-4 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      {prereqs.map((name) => (
                        <Badge
                          key={name}
                          variant="outline"
                          className="font-semibold text-foreground"
                        >
                          {name}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {topicVideos.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-md border border-border bg-muted/35 p-2.5">
                      {topicVideos.map((vid) => {
                        const progress =
                          localVideoProgress[vid.id] ??
                          data.videoProgress?.[vid.id] ??
                          null
                        const watchedPct = progress?.watchPercent ?? 0
                        const isWatched = watchedPct >= 80
                        return (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() =>
                              setActiveLessonModal({ topic, video: vid })
                            }
                            className="flex w-full items-center justify-between gap-2.5 rounded-md border border-border bg-surface-elevated px-2.5 py-2 text-left text-sm transition-[background-color,border-color] duration-150 hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                          >
                            <span className="flex min-w-0 items-center gap-2 font-extrabold text-foreground">
                              {isWatched ? (
                                <CheckCircle2
                                  className="size-4 shrink-0 text-success"
                                  aria-hidden="true"
                                />
                              ) : (
                                <PlayCircle
                                  className="size-4 shrink-0 text-accent-text"
                                  strokeWidth={2.2}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{vid.title}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                              {isWatched ? (
                                <Badge
                                  variant="success"
                                  className="rounded-sm px-1.5 py-0 text-xs font-extrabold"
                                >
                                  Watched
                                </Badge>
                              ) : watchedPct > 0 ? (
                                <Badge
                                  variant="accent"
                                  className="rounded-sm px-1.5 py-0 text-xs font-extrabold"
                                >
                                  {watchedPct}%
                                </Badge>
                              ) : null}
                              <span className="text-xs font-bold text-muted-foreground">
                                {vid.durationSec > 0
                                  ? formatVideoDuration(vid.durationSec)
                                  : "Watch"}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {topicVideos.length > 0 && (
                    <Button
                      type="button"
                      variant="outline-primary"
                      size="sm"
                      className="flex-1 rounded-md font-extrabold sm:flex-none"
                      onClick={() =>
                        setActiveLessonModal({ topic, video: topicVideos[0]! })
                      }
                    >
                      <PlayCircle
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      Watch Class
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1 rounded-md font-extrabold sm:flex-none"
                    disabled={launchingId !== null}
                    onClick={() =>
                      void handlePracticeTopic(topic, {
                        videoLessonId: topicVideos[0]?.id,
                        requireVideoBeforeExam: false,
                      })
                    }
                  >
                    {isLaunching && <Spinner data-icon="inline-start" />}
                    {isLaunching ? "Preparing..." : "Practice Chapter"}
                    {!isLaunching && (
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>

        {data.confusionGroups.length > 0 && (
          <Card className="rounded-lg bg-surface-elevated shadow-xs border border-border py-4">
            <CardHeader className="flex flex-row items-center gap-2.5 px-5">
              <span className="rounded-md flex size-8 shrink-0 items-center justify-center bg-accent text-accent-text">
                <BookOpen
                  className="size-4.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                <h2>Comparison Notes</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3.5 px-5 md:grid-cols-2">
              {data.confusionGroups.map((cg) => (
                <div
                  key={cg.id}
                  className="rounded-md border border-border bg-muted/40 p-4"
                >
                  <p className="text-base leading-snug font-extrabold text-foreground">
                    {cg.title}
                  </p>
                  <p className="leading-relaxed wrap-anywhere text-pretty mt-1.5 text-sm font-medium text-muted-foreground">
                    {cg.comparisonNote}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Chapter YouTube Video Classroom Modal */}
        <Dialog
          open={activeLessonModal !== null}
          onOpenChange={(open) => {
            if (!open) setActiveLessonModal(null)
          }}
        >
          <DialogContent className="max-w-3xl rounded-lg p-5">
            {activeLessonModal && (
              <>
                <DialogHeader>
                  <DialogTitle>{activeLessonModal.video.title}</DialogTitle>
                  <DialogDescription>
                    {activeLessonModal.topic.name} — Watch this YouTube class
                    then take the chapter MCQ exam right away.
                  </DialogDescription>
                </DialogHeader>
                <YouTubeLessonPlayer
                  video={activeLessonModal.video}
                  initialProgress={
                    localVideoProgress[activeLessonModal.video.id] ??
                    data.videoProgress?.[activeLessonModal.video.id] ??
                    null
                  }
                  requiredWatchPercent={80}
                  requireWatch={false}
                  onProgressChange={(nextProgress) => {
                    setLocalVideoProgress((prev) => ({
                      ...prev,
                      [nextProgress.videoLessonId]: nextProgress,
                    }))
                    void queryClient.invalidateQueries({
                      queryKey: ["curriculum"],
                      refetchType: "inactive",
                    })
                  }}
                />
                <DialogFooter className="gap-2 sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveLessonModal(null)}
                    className="rounded-md font-bold"
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={launchingId !== null}
                    onClick={() =>
                      void handlePracticeTopic(activeLessonModal.topic, {
                        videoLessonId: activeLessonModal.video.id,
                        requireVideoBeforeExam: false,
                      })
                    }
                    className="rounded-md font-extrabold"
                  >
                    {launchingId === activeLessonModal.topic.id && (
                      <Spinner data-icon="inline-start" />
                    )}
                    Start Chapter MCQ Exam
                    {launchingId !== activeLessonModal.topic.id && (
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    )}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {curriculumQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Unable to refresh study materials right now.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="font-bold"
              onClick={() => void curriculumQuery.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Page Header + Search */}
      <header className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="rounded-lg flex size-12 shrink-0 items-center justify-center bg-accent text-accent-text sm:size-13">
            <BookOpen className="size-6" strokeWidth={2.1} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
                Study Materials
              </h1>
              <Badge
                variant="accent"
                className="font-extrabold text-accent-text tabular-nums"
              >
                {data.pagination?.total ?? subjects.length}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-sm font-semibold text-muted-foreground sm:text-base">
              Browse subjects, watch videos and practice MCQs.
            </p>
          </div>
        </div>

        <InputGroup className="rounded-md h-11 w-full border-border bg-surface-elevated sm:w-80 lg:w-96">
          <InputGroupAddon align="inline-start" className="pl-3.5">
            <Search className="text-muted-foreground" aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects or chapters..."
            aria-label="Search study materials"
            className="h-full text-sm font-medium"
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
      </header>

      {/* 4-Column Subject Grid */}
      {subjects.length === 0 ? (
        <div className="rounded-lg bg-surface-elevated shadow-xs border border-dashed border-border py-10">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Search aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="font-extrabold">
                No subjects found
              </EmptyTitle>
              <EmptyDescription>Try another keyword.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearch("")}
              >
                Clear Search
              </Button>
            </EmptyContent>
          </Empty>
        </div>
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
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => setSelectedSubjectId(subject.id)}
                className="rounded-lg bg-surface-elevated shadow-xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm group flex min-w-0 flex-col justify-between gap-4 border border-border p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "rounded-md flex size-11 shrink-0 items-center justify-center",
                        iconToneClass
                      )}
                    >
                      <Icon
                        className="size-5.5"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="leading-relaxed wrap-anywhere text-pretty line-clamp-2 min-w-0 flex-1 text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                      {subject.name}
                    </h2>
                  </div>

                  {subject.videoCount > 0 && (
                    <Badge
                      variant="outline"
                      className="shrink-0 gap-1 px-2 py-0.5 text-xs font-bold text-foreground tabular-nums"
                    >
                      <Play className="size-3" aria-hidden="true" />
                      Video {subject.videoCount}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                    <Layers className="size-4 shrink-0" aria-hidden="true" />
                    <span>
                      {subject.topics.length}{" "}
                      {subject.topics.length === 1 ? "Topic" : "Topics"}
                    </span>
                  </p>

                  <div className="flex items-center gap-3">
                    <Progress
                      value={subject.avgMastery}
                      label={`${subject.name} progress`}
                      className="h-2 flex-1"
                    />
                    <span
                      className={cn(
                        "shrink-0 text-sm font-extrabold tabular-nums",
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
        pagination={data.pagination}
        onPageChange={setPage}
        loading={fetching}
      />
    </div>
  )
}
