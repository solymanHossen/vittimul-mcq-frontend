"use client"

import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { getSubjectVisual } from "@/lib/subject-icons"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { formatVideoDuration, getYouTubeThumbnailUrl } from "@/lib/youtube"
import { YouTubeLessonPlayer } from "@/components/platform/youtube-lesson-player"
import {
  KnowledgeHubPanel,
  OfflinePacksPanel,
  StudyResourcesPanel,
} from "@/components/platform/study-resources-and-knowledge-panels"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import type {
  ConfusionGroup,
  Exam,
  StudyMaterialAttemptSummary,
  StudyMaterialExamOption,
  StudyMaterialOverviewStats,
  StudyMaterialVideoItem,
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
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CloudDownload,
  FileText,
  FilterX,
  GitBranch,
  History,
  Layers,
  Lock,
  Newspaper,
  Play,
  PlayCircle,
  Video,
} from "lucide-react"

type StudyViewMode = "VIDEOS" | "RESOURCES" | "KNOWLEDGE" | "SUBJECTS" | "OFFLINE"
type WatchStatusFilter = "ALL" | "UNWATCHED" | "WATCHED"
type AttemptStatusFilter = "ALL" | "ATTEMPTED" | "UNATTEMPTED"

interface CurriculumPayload {
  subjects: Subject[]
  allSubjects?: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  videoItems?: StudyMaterialVideoItem[]
  linkedExams?: StudyMaterialExamOption[]
  videoProgress?: Record<string, UserVideoProgressSummary>
  examAttempts?: Record<string, StudyMaterialAttemptSummary>
  topicAttempts?: Record<string, StudyMaterialAttemptSummary>
  subjectAttempts?: Record<string, StudyMaterialAttemptSummary>
  videoAttempts?: Record<string, StudyMaterialAttemptSummary>
  studyStats?: StudyMaterialOverviewStats
  confusionGroups: ConfusionGroup[]
  topicMastery: TopicMastery[]
  pagination?: PaginationMeta
}

interface ActiveLessonModalState {
  video: VideoLesson
  topic: Topic | null
  examId: string | null
  examTitle: string | null
  requiredWatchPercent: number
  requireWatch: boolean
  subtitle: string
}

function isVideoWatched(
  progress: UserVideoProgressSummary | null | undefined,
  requiredPercent = 80
): boolean {
  if (!progress) return false
  return (
    progress.completedAtMs !== null ||
    progress.watchPercent >= Math.max(1, requiredPercent)
  )
}

export function StudyMaterialsClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  const examFilter = (searchParams.get("examId") ?? "").trim() || "ALL"
  const subjectFilter = (searchParams.get("subjectId") ?? "").trim() || "ALL"
  const rawWatch = (searchParams.get("watch") ?? "ALL").trim().toUpperCase()
  const watchFilter: WatchStatusFilter =
    rawWatch === "WATCHED" || rawWatch === "UNWATCHED" ? rawWatch : "ALL"
  const rawAttempt = (searchParams.get("attempt") ?? "ALL").trim().toUpperCase()
  const attemptFilter: AttemptStatusFilter =
    rawAttempt === "ATTEMPTED" || rawAttempt === "UNATTEMPTED"
      ? rawAttempt
      : "ALL"
  const rawView = (searchParams.get("view") ?? "").trim().toUpperCase()
  const view: StudyViewMode =
    rawView === "SUBJECTS" ||
    rawView === "RESOURCES" ||
    rawView === "KNOWLEDGE" ||
    rawView === "OFFLINE"
      ? (rawView as StudyViewMode)
      : "VIDEOS"

  const [search, setSearch] = useState(() => (searchParams.get("q") ?? "").trim())
  const [filtersOpen, setFiltersOpen] = useState(false)

  const debouncedSearch = useDebouncedValue(search.trim(), 280)
  const [page, setPage] = useResettablePage(
    `${examFilter}::${subjectFilter}::${debouncedSearch}`
  )
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)
  const [activeLessonModal, setActiveLessonModal] =
    useState<ActiveLessonModalState | null>(null)
  const [localVideoProgress, setLocalVideoProgress] = useState<
    Record<string, UserVideoProgressSummary>
  >({})

  const syncUrlParams = useCallback(
    (next: {
      view?: StudyViewMode
      examId?: string
      subjectId?: string
      watch?: WatchStatusFilter
      attempt?: AttemptStatusFilter
      q?: string
    }) => {
      const targetView = next.view ?? view
      const targetExam = next.examId ?? examFilter
      const targetSubject = next.subjectId ?? subjectFilter
      const targetWatch = next.watch ?? watchFilter
      const targetAttempt = next.attempt ?? attemptFilter
      const targetQ = next.q !== undefined ? next.q : search.trim()

      const params = new URLSearchParams()
      if (targetView !== "VIDEOS") params.set("view", targetView.toLowerCase())
      if (targetExam && targetExam !== "ALL") params.set("examId", targetExam)
      if (targetSubject && targetSubject !== "ALL") {
        params.set("subjectId", targetSubject)
      }
      if (targetWatch !== "ALL") params.set("watch", targetWatch.toLowerCase())
      if (targetAttempt !== "ALL") {
        params.set("attempt", targetAttempt.toLowerCase())
      }
      if (targetQ) params.set("q", targetQ)

      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [
      attemptFilter,
      examFilter,
      pathname,
      router,
      search,
      subjectFilter,
      view,
      watchFilter,
    ]
  )

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({
      q: debouncedSearch,
      examId: examFilter !== "ALL" ? examFilter : undefined,
      subjectId: subjectFilter !== "ALL" ? subjectFilter : undefined,
      page,
      pageSize: 8,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (debouncedSearch) params.set("q", debouncedSearch)
      if (examFilter !== "ALL") params.set("examId", examFilter)
      if (subjectFilter !== "ALL") params.set("subjectId", subjectFilter)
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

  const getVideoProgress = useCallback(
    (videoId: string): UserVideoProgressSummary | null =>
      localVideoProgress[videoId] ?? data?.videoProgress?.[videoId] ?? null,
    [data?.videoProgress, localVideoProgress]
  )

  const allSubjectsList = useMemo(
    () => data?.allSubjects ?? data?.subjects ?? [],
    [data]
  )

  const linkedExamsList = useMemo(() => data?.linkedExams ?? [], [data])

  const selectedExam = useMemo(
    () =>
      examFilter !== "ALL"
        ? (linkedExamsList.find((ex) => ex.id === examFilter) ?? null)
        : null,
    [examFilter, linkedExamsList]
  )

  const topicById = useMemo(
    () => new Map((data?.topics ?? []).map((t) => [t.id, t])),
    [data]
  )

  const allVideoItems: StudyMaterialVideoItem[] = useMemo(() => {
    if (!data) return []
    if (Array.isArray(data.videoItems)) return data.videoItems
    const subMap = new Map(data.subjects.map((s) => [s.id, s]))
    return data.videos.map((v) => {
      const topic = v.topicId ? (topicById.get(v.topicId) ?? null) : null
      const sub = topic ? (subMap.get(topic.subjectId) ?? null) : null
      return {
        ...v,
        subjectId: sub?.id ?? null,
        subjectName: sub?.name ?? null,
        topicName: topic?.name ?? null,
        linkedExams: [],
      }
    })
  }, [data, topicById])

  const watchedInScopeCount = useMemo(
    () =>
      allVideoItems.filter((item) =>
        isVideoWatched(getVideoProgress(item.id), 80)
      ).length,
    [allVideoItems, getVideoProgress]
  )

  const filteredVideoItems = useMemo(() => {
    return allVideoItems.filter((item) => {
      if (watchFilter !== "ALL") {
        const watched = isVideoWatched(getVideoProgress(item.id), 80)
        if (watchFilter === "WATCHED" && !watched) return false
        if (watchFilter === "UNWATCHED" && watched) return false
      }
      if (attemptFilter !== "ALL") {
        const attempts = data?.videoAttempts?.[item.id]?.attemptCount ?? 0
        if (attemptFilter === "ATTEMPTED" && attempts === 0) return false
        if (attemptFilter === "UNATTEMPTED" && attempts > 0) return false
      }
      return true
    })
  }, [allVideoItems, attemptFilter, data?.videoAttempts, getVideoProgress, watchFilter])

  const selectedExamAttempt = useMemo(
    () =>
      selectedExam ? (data?.examAttempts?.[selectedExam.id] ?? null) : null,
    [data?.examAttempts, selectedExam]
  )

  const studyStats: StudyMaterialOverviewStats = useMemo(
    () => ({
      totalCompletedAttempts: data?.studyStats?.totalCompletedAttempts ?? 0,
      uniqueExamsTaken: data?.studyStats?.uniqueExamsTaken ?? 0,
      videosWatched: watchedInScopeCount,
      totalVideos: allVideoItems.length,
    }),
    [
      allVideoItems.length,
      data?.studyStats?.totalCompletedAttempts,
      data?.studyStats?.uniqueExamsTaken,
      watchedInScopeCount,
    ]
  )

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
      const subjectVideos = data.videos.filter(
        (v) => v.topicId && topicIds.has(v.topicId)
      )
      const watchedCount = subjectVideos.filter((v) =>
        isVideoWatched(getVideoProgress(v.id), 80)
      ).length
      const attemptSummary = data.subjectAttempts?.[subject.id] ?? null
      return {
        ...subject,
        topics: subjectTopics,
        avgMastery,
        videoCount: subjectVideos.length,
        watchedCount,
        attemptCount: attemptSummary?.attemptCount ?? 0,
        bestScoreCenti: attemptSummary?.bestScoreCenti ?? null,
      }
    })
  }, [data, getVideoProgress])

  const selectedSubject = useMemo(
    () =>
      view === "SUBJECTS" && selectedSubjectId
        ? (subjects.find((s) => s.id === selectedSubjectId) ?? null)
        : null,
    [subjects, selectedSubjectId, view]
  )

  const handleViewChange = (nextView: StudyViewMode) => {
    setSelectedSubjectId(null)
    syncUrlParams({ view: nextView })
  }

  const handleExamFilterChange = (nextExam: string) => {
    setSelectedSubjectId(null)
    const nextView: StudyViewMode = nextExam !== "ALL" ? "VIDEOS" : view
    syncUrlParams({ examId: nextExam, view: nextView })
  }

  const handleSubjectFilterChange = (nextSubject: string) => {
    setSelectedSubjectId(null)
    syncUrlParams({ subjectId: nextSubject })
  }

  const handleWatchFilterChange = (nextWatch: WatchStatusFilter) => {
    const nextView: StudyViewMode = nextWatch !== "ALL" ? "VIDEOS" : view
    syncUrlParams({ watch: nextWatch, view: nextView })
  }

  const handleAttemptFilterChange = (nextAttempt: AttemptStatusFilter) => {
    const nextView: StudyViewMode = nextAttempt !== "ALL" ? "VIDEOS" : view
    syncUrlParams({ attempt: nextAttempt, view: nextView })
  }

  const resetAllFilters = () => {
    setSearch("")
    setSelectedSubjectId(null)
    syncUrlParams({
      examId: "ALL",
      subjectId: "ALL",
      watch: "ALL",
      attempt: "ALL",
      q: "",
    })
  }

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

  const openVideoFromList = (item: StudyMaterialVideoItem) => {
    const topic = item.topicId ? (topicById.get(item.topicId) ?? null) : null
    const matchingExam =
      (selectedExam &&
        item.linkedExams.find((ex) => ex.id === selectedExam.id)) ??
      item.linkedExams[0] ??
      null
    const parts = [item.subjectName, item.topicName].filter(Boolean)
    setActiveLessonModal({
      video: item,
      topic,
      examId: matchingExam?.id ?? selectedExam?.id ?? null,
      examTitle: matchingExam?.title ?? selectedExam?.title ?? null,
      requiredWatchPercent: matchingExam?.minVideoWatchPercent ?? 80,
      requireWatch: Boolean(matchingExam?.requireVideoBeforeExam),
      subtitle:
        parts.length > 0
          ? `${parts.join(" · ")} — Watch to mark this class as Watched.`
          : "Watch this YouTube class — your progress is saved automatically.",
    })
  }

  const openVideoFromTopic = (topic: Topic, video: VideoLesson) => {
    setActiveLessonModal({
      video,
      topic,
      examId: selectedExam?.id ?? null,
      examTitle: selectedExam?.title ?? null,
      requiredWatchPercent: 80,
      requireWatch: false,
      subtitle: `${topic.name} — Watch this YouTube class then take the chapter MCQ exam.`,
    })
  }

  const viewSegmentOptions: FilterSegmentOption[] = useMemo(
    () => [
      {
        value: "VIDEOS",
        label: "Videos",
        count: allVideoItems.length,
        icon: <PlayCircle className="size-4" aria-hidden="true" />,
      },
      {
        value: "RESOURCES",
        label: "PDFs & OMR",
        icon: <FileText className="size-4" aria-hidden="true" />,
      },
      {
        value: "KNOWLEDGE",
        label: "Dynamic & Errata",
        icon: <Newspaper className="size-4" aria-hidden="true" />,
      },
      {
        value: "SUBJECTS",
        label: "Subjects",
        count: data?.pagination?.total ?? subjects.length,
        icon: <BookOpen className="size-4" aria-hidden="true" />,
      },
      {
        value: "OFFLINE",
        label: "Offline",
        icon: <CloudDownload className="size-4" aria-hidden="true" />,
      },
    ],
    [allVideoItems.length, data?.pagination?.total, subjects.length]
  )

  const activeFacetCount = [
    examFilter !== "ALL",
    subjectFilter !== "ALL",
    watchFilter !== "ALL",
    attemptFilter !== "ALL",
  ].filter(Boolean).length

  const activeChips: ActiveFilterChip[] = []
  if (examFilter !== "ALL") {
    activeChips.push({
      key: "exam",
      label: `Exam: ${selectedExam?.title ?? examFilter}`,
      onClear: () => handleExamFilterChange("ALL"),
    })
  }
  if (subjectFilter !== "ALL") {
    const subName =
      allSubjectsList.find((s) => s.id === subjectFilter)?.name ?? subjectFilter
    activeChips.push({
      key: "subject",
      label: `Subject: ${subName}`,
      onClear: () => handleSubjectFilterChange("ALL"),
    })
  }
  if (watchFilter !== "ALL") {
    activeChips.push({
      key: "watch",
      label: `Video: ${watchFilter === "WATCHED" ? "Watched" : "Unwatched"}`,
      onClear: () => handleWatchFilterChange("ALL"),
    })
  }
  if (attemptFilter !== "ALL") {
    activeChips.push({
      key: "attempt",
      label: `Exam: ${attemptFilter === "ATTEMPTED" ? "Taken" : "Not Taken"}`,
      onClear: () => handleAttemptFilterChange("ALL"),
    })
  }
  if (debouncedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      onClear: () => {
        setSearch("")
        syncUrlParams({ q: "" })
      },
    })
  }

  const renderVideoModal = () => (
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
              <DialogTitle className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                {activeLessonModal.video.title}
              </DialogTitle>
              <DialogDescription className="text-sm font-medium">
                {activeLessonModal.subtitle}
              </DialogDescription>
            </DialogHeader>
            <YouTubeLessonPlayer
              video={activeLessonModal.video}
              initialProgress={getVideoProgress(activeLessonModal.video.id)}
              requiredWatchPercent={activeLessonModal.requiredWatchPercent}
              requireWatch={activeLessonModal.requireWatch}
              onProgressChange={(nextProgress) => {
                setLocalVideoProgress((prev) => ({
                  ...prev,
                  [nextProgress.videoLessonId]: nextProgress,
                }))
                void queryClient.invalidateQueries({
                  queryKey: ["curriculum"],
                  refetchType: "inactive",
                })
                void queryClient.invalidateQueries({
                  queryKey: ["exams"],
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
              <div className="flex flex-wrap items-center gap-2">
                {activeLessonModal.topic && (
                  <Button
                    type="button"
                    variant={activeLessonModal.examId ? "outline" : "default"}
                    size="sm"
                    disabled={launchingId !== null}
                    onClick={() =>
                      void handlePracticeTopic(activeLessonModal.topic!, {
                        videoLessonId: activeLessonModal.video.id,
                        requireVideoBeforeExam: false,
                      })
                    }
                    className="rounded-md font-extrabold"
                  >
                    {launchingId === activeLessonModal.topic.id && (
                      <Spinner data-icon="inline-start" />
                    )}
                    Practice Chapter
                  </Button>
                )}
                {activeLessonModal.examId && (
                  <Button
                    asChild
                    size="sm"
                    className="rounded-md font-extrabold"
                  >
                    <Link href={`/exams/${activeLessonModal.examId}`}>
                      Start Exam
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )

  if (loading) {
    return (
      <div
        className="flex flex-col gap-5"
        role="status"
        aria-label="Loading study materials"
        aria-busy="true"
      >
        <span className="sr-only">Loading study materials…</span>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-10 w-52 rounded-md" />
          <Skeleton className="h-10 w-full rounded-md sm:w-80" />
        </div>
        <div className="flex flex-col divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-surface-elevated">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4">
              <Skeleton className="aspect-video w-40 shrink-0 rounded-md" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-5 w-2/3 rounded-sm" />
                <Skeleton className="h-4 w-1/3 rounded-sm" />
              </div>
              <Skeleton className="h-9 w-24 shrink-0 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="rounded-lg border border-border bg-surface-elevated py-10 shadow-xs">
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

  // Subject Chapter Drill-Down View
  if (selectedSubject) {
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
              <h1 className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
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
            const topicAttempt = data.topicAttempts?.[topic.id] ?? null
            const isLaunching = launchingId === topic.id

            return (
              <Card
                key={topic.id}
                className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs"
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-extrabold text-accent-text tabular-nums">
                        {String(topic.order || idx + 1).padStart(2, "0")}
                      </span>
                      <h2 className="font-display text-lg leading-snug font-bold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-xl">
                        {topic.name}
                      </h2>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {topicAttempt && topicAttempt.attemptCount > 0 && (
                        <Badge
                          variant="outline"
                          className="gap-1 rounded-sm px-2 py-0.5 text-xs font-extrabold text-foreground tabular-nums"
                        >
                          <ClipboardCheck
                            className="size-3 text-accent-text"
                            aria-hidden="true"
                          />
                          {topicAttempt.attemptCount}×
                        </Badge>
                      )}
                      <Badge
                        variant={mastery > 0 ? "accent" : "outline"}
                        className="shrink-0 font-extrabold tabular-nums"
                      >
                        {mastery}%
                      </Badge>
                    </div>
                  </div>

                  {topic.description && (
                    <p className="text-sm leading-relaxed font-medium text-pretty wrap-anywhere text-muted-foreground">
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
                    <div className="flex flex-col gap-1.5 rounded-md border border-border/70 bg-muted/35 p-2.5">
                      {topicVideos.map((vid) => {
                        const progress = getVideoProgress(vid.id)
                        const watchedPct = progress?.watchPercent ?? 0
                        const watched = isVideoWatched(progress, 80)
                        return (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() => openVideoFromTopic(topic, vid)}
                            className="flex w-full items-center justify-between gap-2.5 rounded-md border border-border/70 bg-surface-elevated px-2.5 py-2 text-left text-sm transition-[background-color,border-color] duration-150 hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                          >
                            <span className="flex min-w-0 items-center gap-2 font-bold text-foreground">
                              {watched ? (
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
                              {watched ? (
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
                              <span className="text-xs font-semibold text-muted-foreground">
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
                      className="flex-1 rounded-md font-bold sm:flex-none"
                      onClick={() =>
                        openVideoFromTopic(topic, topicVideos[0]!)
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
                    className="flex-1 rounded-md font-bold sm:flex-none"
                    disabled={launchingId !== null}
                    onClick={() =>
                      void handlePracticeTopic(topic, {
                        videoLessonId: topicVideos[0]?.id,
                        requireVideoBeforeExam: false,
                      })
                    }
                  >
                    {isLaunching && <Spinner data-icon="inline-start" />}
                    {isLaunching
                      ? "Preparing..."
                      : topicAttempt && topicAttempt.attemptCount > 0
                        ? "Practice Again"
                        : "Practice Chapter"}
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
          <Card className="rounded-lg border border-border bg-surface-elevated py-4 shadow-2xs">
            <CardHeader className="flex flex-row items-center gap-2.5 px-5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BookOpen
                  className="size-4.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-lg font-bold tracking-tight">
                <h2>Comparison Notes</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3.5 px-5 md:grid-cols-2">
              {data.confusionGroups.map((cg) => (
                <div
                  key={cg.id}
                  className="rounded-md border border-border/70 bg-muted/40 p-4"
                >
                  <p className="text-base leading-snug font-bold text-foreground">
                    {cg.title}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed font-medium text-pretty wrap-anywhere text-muted-foreground">
                    {cg.comparisonNote}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {renderVideoModal()}
      </div>
    )
  }

  const examWatchPercent =
    allVideoItems.length > 0
      ? Math.round((watchedInScopeCount / allVideoItems.length) * 100)
      : 0

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h1 className="sr-only">Study Materials</h1>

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

      {/* Unified Filter Toolbar */}
      <FilterToolbar
        aria-label="Filter study materials"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={view}
          onValueChange={(value) => handleViewChange(value as StudyViewMode)}
          options={viewSegmentOptions}
          ariaLabel="Switch between video playlist and subjects"
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={(val) => setSearch(val)}
            placeholder="Search videos, subjects, chapters, or exams..."
            ariaLabel="Search study materials"
          />

          <FilterPopover
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFacetCount}
            title="Filter Study Materials"
            onClear={() => {
              syncUrlParams({
                examId: "ALL",
                subjectId: "ALL",
                watch: "ALL",
                attempt: "ALL",
              })
            }}
          >
            {linkedExamsList.length > 0 && (
              <FilterField label="Exam">
                <Select
                  value={examFilter}
                  onValueChange={handleExamFilterChange}
                >
                  <SelectTrigger
                    aria-label="Filter by exam"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Exams" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Exams</SelectItem>
                      {linkedExamsList.map((ex) => (
                        <SelectItem key={ex.id} value={ex.id}>
                          {ex.title}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            )}

            {allSubjectsList.length > 0 && (
              <FilterField label="Subject">
                <Select
                  value={subjectFilter}
                  onValueChange={handleSubjectFilterChange}
                >
                  <SelectTrigger
                    aria-label="Filter by subject"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Subjects</SelectItem>
                      {allSubjectsList.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            )}

            <FilterField label="Watch Status">
              <Select
                value={watchFilter}
                onValueChange={(val) =>
                  handleWatchFilterChange(val as WatchStatusFilter)
                }
              >
                <SelectTrigger
                  aria-label="Filter by watch status"
                  className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                >
                  <SelectValue placeholder="All Videos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">All Videos</SelectItem>
                    <SelectItem value="UNWATCHED">Unwatched</SelectItem>
                    <SelectItem value="WATCHED">Watched</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label="Exam Attempt Status">
              <Select
                value={attemptFilter}
                onValueChange={(val) =>
                  handleAttemptFilterChange(val as AttemptStatusFilter)
                }
              >
                <SelectTrigger
                  aria-label="Filter by exam attempt status"
                  className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                >
                  <SelectValue placeholder="All Items" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">All Items</SelectItem>
                    <SelectItem value="ATTEMPTED">Exam Taken</SelectItem>
                    <SelectItem value="UNATTEMPTED">Not Taken Yet</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </FilterField>
          </FilterPopover>
        </div>
      </FilterToolbar>

      {/* Compact Study Progress & Exam Attempt Summary Strip */}
      {selectedExam ? (
        <section
          aria-label="Selected exam study plan"
          className="flex flex-col gap-3.5 rounded-lg border border-border/75 bg-surface-elevated p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="accent"
                className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
              >
                {selectedExam.categoryName}
              </Badge>
              {selectedExam.subjectName && (
                <Badge
                  variant="outline"
                  className="gap-1 rounded-sm px-2 py-0.5 text-xs font-bold text-foreground"
                >
                  <BookOpen
                    className="size-3 text-accent-text"
                    aria-hidden="true"
                  />
                  {selectedExam.subjectName}
                </Badge>
              )}
              {allVideoItems.length > 0 &&
                watchedInScopeCount === allVideoItems.length && (
                  <Badge
                    variant="success"
                    className="gap-1 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                  >
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    All Watched
                  </Badge>
                )}
            </div>
            <h2 className="font-display text-base leading-snug font-bold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-lg">
              {selectedExam.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2
                  className="size-3.5 text-success"
                  aria-hidden="true"
                />
                <strong className="font-extrabold text-foreground">
                  {watchedInScopeCount}/{allVideoItems.length}
                </strong>{" "}
                {allVideoItems.length === 1 ? "video" : "videos"} watched
              </span>
              {allVideoItems.length > 0 && (
                <Progress
                  value={examWatchPercent}
                  label="Exam study videos watched"
                  className="h-1.5 w-24"
                />
              )}
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck
                  className="size-3.5 text-accent-text"
                  aria-hidden="true"
                />
                {selectedExamAttempt && selectedExamAttempt.attemptCount > 0 ? (
                  <>
                    Taken{" "}
                    <strong className="font-extrabold text-foreground">
                      {selectedExamAttempt.attemptCount}
                    </strong>{" "}
                    {selectedExamAttempt.attemptCount === 1 ? "time" : "times"}
                    {selectedExamAttempt.bestScoreCenti !== null ? (
                      <>
                        {" · "}Best{" "}
                        <strong className="font-extrabold text-foreground">
                          {formatCentiMarks(selectedExamAttempt.bestScoreCenti)}
                        </strong>
                      </>
                    ) : selectedExamAttempt.hasSealedResult ? (
                      <> · Result pending</>
                    ) : null}
                  </>
                ) : selectedExamAttempt &&
                  selectedExamAttempt.inProgressCount > 0 ? (
                  <strong className="font-extrabold text-accent-text">
                    Attempt in progress
                  </strong>
                ) : (
                  <span>Not attempted yet</span>
                )}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md px-3 text-sm font-bold"
              onClick={() => handleExamFilterChange("ALL")}
            >
              All Materials
            </Button>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-md px-4 text-sm font-extrabold"
            >
              <Link href={`/exams/${selectedExam.id}`}>
                {selectedExamAttempt && selectedExamAttempt.attemptCount > 0
                  ? selectedExamAttempt.hasSealedResult &&
                    selectedExamAttempt.bestScoreCenti === null
                    ? "View Status"
                    : "Retake Exam"
                  : selectedExamAttempt &&
                      selectedExamAttempt.inProgressCount > 0
                    ? "Resume Exam"
                    : "Start Exam"}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Study materials progress summary"
          className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-lg border border-border/70 bg-surface-elevated px-4 py-2.5 text-xs font-semibold text-muted-foreground tabular-nums shadow-2xs sm:text-sm"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="size-4 text-success"
                aria-hidden="true"
              />
              <span>
                <strong className="font-extrabold text-foreground">
                  {studyStats.videosWatched}/{studyStats.totalVideos}
                </strong>{" "}
                Videos Watched
              </span>
            </span>
            <span
              aria-hidden="true"
              className="hidden h-3.5 w-px bg-border sm:inline-block"
            />
            <span className="inline-flex items-center gap-1.5">
              <ClipboardCheck
                className="size-4 text-accent-text"
                aria-hidden="true"
              />
              <span>
                <strong className="font-extrabold text-foreground">
                  {studyStats.uniqueExamsTaken}
                </strong>{" "}
                {studyStats.uniqueExamsTaken === 1 ? "Exam" : "Exams"} Taken
              </span>
            </span>
            <span
              aria-hidden="true"
              className="hidden h-3.5 w-px bg-border sm:inline-block"
            />
            <span className="inline-flex items-center gap-1.5">
              <History
                className="size-4 text-accent-text"
                aria-hidden="true"
              />
              <span>
                <strong className="font-extrabold text-foreground">
                  {studyStats.totalCompletedAttempts}
                </strong>{" "}
                Total{" "}
                {studyStats.totalCompletedAttempts === 1
                  ? "Attempt"
                  : "Attempts"}
              </span>
            </span>
          </div>

          {view === "VIDEOS" && (
            <span className="text-xs font-semibold text-muted-foreground">
              Showing{" "}
              <strong className="font-extrabold text-foreground">
                {filteredVideoItems.length}
              </strong>{" "}
              {filteredVideoItems.length === 1 ? "video" : "videos"}
            </span>
          )}
        </section>
      )}

      {/* VIDEOS / RESOURCES / KNOWLEDGE / OFFLINE / SUBJECTS VIEWS */}
      {view === "RESOURCES" ? (
        <StudyResourcesPanel examIdFilter={examFilter} />
      ) : view === "KNOWLEDGE" ? (
        <KnowledgeHubPanel />
      ) : view === "OFFLINE" ? (
        <OfflinePacksPanel />
      ) : view === "VIDEOS" ? (
        filteredVideoItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface-elevated py-10 shadow-2xs">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Video aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="font-extrabold">
                  {attemptFilter === "ATTEMPTED"
                    ? "No attempted exams in this list yet"
                    : attemptFilter === "UNATTEMPTED"
                      ? "All exams in this list attempted"
                      : watchFilter === "WATCHED"
                        ? "No watched videos yet"
                        : watchFilter === "UNWATCHED"
                          ? "All matching videos watched"
                          : "No video lessons found"}
                </EmptyTitle>
                <EmptyDescription>
                  {attemptFilter === "ATTEMPTED"
                    ? "Take a linked exam or chapter practice to see your attempt count here."
                    : attemptFilter === "UNATTEMPTED"
                      ? "You have already taken every linked exam in this filter."
                      : watchFilter === "WATCHED"
                        ? "Watch a class to mark it as Watched here."
                        : watchFilter === "UNWATCHED"
                          ? "Great work — you have watched every video in this list."
                          : "Try another exam, subject, or search keyword."}
                </EmptyDescription>
              </EmptyHeader>
              {activeChips.length > 0 && (
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-md font-bold"
                    onClick={resetAllFilters}
                  >
                    <FilterX data-icon="inline-start" aria-hidden="true" />
                    Reset Filters
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div
              className={cn(
                "divide-y divide-border/55 overflow-hidden rounded-lg border border-border/75 bg-surface-elevated shadow-2xs transition-opacity",
                fetching && "opacity-60"
              )}
            >
              {filteredVideoItems.map((video) => {
                const progress = getVideoProgress(video.id)
                const watchedPct = progress?.watchPercent ?? 0
                const requiredPct =
                  video.linkedExams.find(
                    (ex) =>
                      (selectedExam && ex.id === selectedExam.id) ||
                      ex.requireVideoBeforeExam
                  )?.minVideoWatchPercent ?? 80
                const watched = isVideoWatched(progress, requiredPct)
                const vidAttempt = data.videoAttempts?.[video.id] ?? null
                const requiredExam =
                  video.linkedExams.find((ex) => ex.requireVideoBeforeExam) ??
                  null
                const topic = video.topicId
                  ? (topicById.get(video.topicId) ?? null)
                  : null
                const targetExamId =
                  (selectedExam &&
                  video.linkedExams.some((ex) => ex.id === selectedExam.id)
                    ? selectedExam.id
                    : video.linkedExams[0]?.id) ?? null

                return (
                  <article
                    key={video.id}
                    className="flex flex-col gap-3.5 p-4 transition-colors duration-150 hover:bg-muted/25 sm:flex-row sm:items-center sm:gap-5"
                  >
                    {/* Clickable 16:9 YouTube Thumbnail */}
                    <button
                      type="button"
                      onClick={() => openVideoFromList(video)}
                      aria-label={`Watch ${video.title}`}
                      className="group relative aspect-video w-full shrink-0 overflow-hidden rounded-md border border-border/65 bg-muted text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-44"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getYouTubeThumbnailUrl(
                          video.youtubeVideoId,
                          "mqdefault"
                        )}
                        alt={video.title}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 flex items-center justify-center bg-foreground/20 transition-colors duration-150 group-hover:bg-foreground/35"
                      >
                        <span className="flex size-10 items-center justify-center rounded-full bg-surface-elevated/95 text-primary shadow-xs">
                          <Play
                            className="size-4.5 translate-x-0.5 fill-current"
                            aria-hidden="true"
                          />
                        </span>
                      </span>
                      {video.durationSec > 0 && (
                        <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-sm bg-foreground/85 px-1.5 py-0.5 text-xs font-bold text-background tabular-nums">
                          <Clock className="size-3" aria-hidden="true" />
                          {formatVideoDuration(video.durationSec)}
                        </span>
                      )}
                      {watchedPct > 0 && (
                        <div className="absolute right-0 bottom-0 left-0">
                          <Progress
                            value={watched ? 100 : watchedPct}
                            label={`${video.title} watched`}
                            className="h-1 rounded-none"
                          />
                        </div>
                      )}
                    </button>

                    {/* Title, Watched Status & Linked Subject / Topic / Exam Meta */}
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openVideoFromList(video)}
                          className="text-left font-display text-base leading-snug font-bold tracking-tight text-pretty wrap-anywhere text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {video.title}
                        </button>

                        {watched ? (
                          <Badge
                            variant="success"
                            className="shrink-0 gap-1 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                          >
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Watched
                          </Badge>
                        ) : watchedPct > 0 ? (
                          <Badge
                            variant="accent"
                            className="shrink-0 rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                          >
                            {watchedPct}% watched
                          </Badge>
                        ) : null}

                        {vidAttempt && vidAttempt.attemptCount > 0 ? (
                          <Badge
                            variant="outline"
                            className="shrink-0 gap-1 rounded-sm border-border bg-muted/40 px-2 py-0.5 text-xs font-extrabold text-foreground tabular-nums"
                          >
                            <ClipboardCheck
                              className="size-3 text-accent-text"
                              aria-hidden="true"
                            />
                            Taken {vidAttempt.attemptCount}×
                            {vidAttempt.bestScoreCenti !== null
                              ? ` · Best ${formatCentiMarks(vidAttempt.bestScoreCenti)}`
                              : vidAttempt.hasSealedResult
                                ? " · Pending"
                                : ""}
                          </Badge>
                        ) : vidAttempt && vidAttempt.inProgressCount > 0 ? (
                          <Badge
                            variant="accent"
                            className="shrink-0 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                          >
                            In progress
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground sm:text-sm">
                        {video.subjectName && (
                          <span className="inline-flex items-center gap-1">
                            <BookOpen
                              className="size-3.5 shrink-0 text-accent-text"
                              aria-hidden="true"
                            />
                            <span>{video.subjectName}</span>
                          </span>
                        )}
                        {video.topicName && (
                          <span className="inline-flex items-center gap-1">
                            <Layers
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{video.topicName}</span>
                          </span>
                        )}
                        {requiredExam && !watched && (
                          <span className="inline-flex items-center gap-1 font-bold text-warning">
                            <Lock
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Watch {requiredExam.minVideoWatchPercent}% for{" "}
                              {requiredExam.title}
                            </span>
                          </span>
                        )}
                        {!requiredExam &&
                          !selectedExam &&
                          video.linkedExams.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-accent-text">
                              <span>
                                Exam: {video.linkedExams[0]!.title}
                                {video.linkedExams.length > 1
                                  ? ` +${video.linkedExams.length - 1}`
                                  : ""}
                              </span>
                            </span>
                          )}
                      </div>

                      {!watched && watchedPct > 0 && (
                        <div className="mt-0.5 flex max-w-xs items-center gap-2">
                          <Progress
                            value={watchedPct}
                            label={`${video.title} progress`}
                            className="h-1.5 flex-1"
                          />
                          <span className="text-xs font-bold text-muted-foreground tabular-nums">
                            {watchedPct}%
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Clean Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                      <Button
                        type="button"
                        size="sm"
                        variant={watched ? "outline" : "default"}
                        className="h-9 flex-1 rounded-md px-3.5 text-sm font-bold sm:flex-none"
                        onClick={() => openVideoFromList(video)}
                      >
                        <PlayCircle
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        {watched
                          ? "Rewatch"
                          : watchedPct > 0
                            ? "Continue"
                            : "Watch"}
                      </Button>

                      {targetExamId ? (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-md px-3 text-sm font-bold"
                        >
                          <Link href={`/exams/${targetExamId}`}>
                            {vidAttempt && vidAttempt.attemptCount > 0
                              ? vidAttempt.hasSealedResult &&
                                vidAttempt.bestScoreCenti === null
                                ? "Status"
                                : "Retake"
                              : "Exam"}
                            <ArrowRight
                              data-icon="inline-end"
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                      ) : topic ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={launchingId !== null}
                          className="h-9 rounded-md px-3 text-sm font-bold"
                          onClick={() =>
                            void handlePracticeTopic(topic, {
                              videoLessonId: video.id,
                              requireVideoBeforeExam: false,
                            })
                          }
                        >
                          {launchingId === topic.id ? (
                            <Spinner data-icon="inline-start" />
                          ) : null}
                          {vidAttempt && vidAttempt.attemptCount > 0
                            ? "Practice Again"
                            : "Practice"}
                        </Button>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )
      ) : /* SUBJECTS GRID VIEW */
      subjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface-elevated py-10 shadow-2xs">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BookOpen aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="font-extrabold">
                No subjects found
              </EmptyTitle>
              <EmptyDescription>
                Try another keyword or reset your filters.
              </EmptyDescription>
            </EmptyHeader>
            {activeChips.length > 0 && (
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetAllFilters}
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Reset Filters
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      ) : (
        <>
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
              const allSubjectVideosWatched =
                subject.videoCount > 0 &&
                subject.watchedCount === subject.videoCount
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(subject.id)}
                  className="group flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 text-left shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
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

                      {subject.videoCount > 0 &&
                        (allSubjectVideosWatched ? (
                          <Badge
                            variant="success"
                            className="shrink-0 gap-1 rounded-sm px-2.5 py-1 text-xs font-extrabold tabular-nums"
                          >
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Watched
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="shrink-0 gap-1.5 rounded-sm border-border bg-muted/40 px-2.5 py-1 text-xs font-extrabold text-foreground tabular-nums"
                          >
                            <Play className="size-3" aria-hidden="true" />
                            {subject.watchedCount > 0
                              ? `${subject.watchedCount}/${subject.videoCount} Watched`
                              : `Video ${subject.videoCount}`}
                          </Badge>
                        ))}
                    </div>

                    <h2 className="line-clamp-2 font-display text-base leading-snug font-bold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-lg">
                      {subject.name}
                    </h2>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {subject.topics.length}{" "}
                          {subject.topics.length === 1 ? "Topic" : "Topics"}
                        </span>
                      </span>
                      {subject.attemptCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-foreground">
                          <ClipboardCheck
                            className="size-3.5 text-accent-text"
                            aria-hidden="true"
                          />
                          {subject.attemptCount}{" "}
                          {subject.attemptCount === 1 ? "exam" : "exams"}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <Progress
                        value={subject.avgMastery}
                        label={`${subject.name} progress`}
                        className="h-2 flex-1"
                      />
                      <span
                        className={cn(
                          "shrink-0 text-sm font-bold tabular-nums",
                          subject.avgMastery > 0
                            ? "text-accent-text"
                            : "text-muted-foreground"
                        )}
                      >
                        {subject.avgMastery}%
                      </span>
                      <ChevronRight
                        className="size-4.5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          <PaginationBar
            pagination={data.pagination}
            onPageChange={setPage}
            loading={fetching}
          />
        </>
      )}

      {renderVideoModal()}
    </div>
  )
}
