"use client"

import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"

import { CONTENT_CARD } from "@/lib/content-card"
import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { CategoryBadge } from "@/components/ui/category-badge"

import { useCallback, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { getSubjectVisual } from "@/lib/subject-icons"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { formatVideoDuration } from "@/lib/youtube"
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
  UnifiedFilterBar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { PageHeader } from "@/components/ui/page-header"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
  ClipboardCheck,
  FilterX,
  GitBranch,
  Play,
  PlayCircle,
  Video,
} from "lucide-react"

const V3_STUDY_TONES = [
  {
    chartVar: "var(--chart-1)",
    iconClass: "text-accent-text",
    barClass: "bg-chart-1",
    badgeVariant: "accent" as const,
  },
  {
    chartVar: "var(--chart-2)",
    iconClass: "text-success",
    barClass: "bg-chart-2",
    badgeVariant: "success" as const,
  },
  {
    chartVar: "var(--chart-3)",
    iconClass: "text-warning",
    barClass: "bg-chart-3",
    badgeVariant: "warning" as const,
  },
  {
    chartVar: "var(--chart-4)",
    iconClass: "text-success",
    barClass: "bg-chart-4",
    badgeVariant: "success" as const,
  },
  {
    chartVar: "var(--chart-5)",
    iconClass: "text-destructive-text",
    barClass: "bg-chart-5",
    badgeVariant: "destructive" as const,
  },
]

type StudyViewMode =
  "VIDEOS" | "RESOURCES" | "KNOWLEDGE" | "SUBJECTS" | "OFFLINE"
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

function getRequiredWatchPercent(
  item: StudyMaterialVideoItem,
  examId: string | null
): number {
  return (
    (
      item.linkedExams.find((exam) => exam.id === examId) ??
      item.linkedExams.find((exam) => exam.requireVideoBeforeExam)
    )?.minVideoWatchPercent ?? 80
  )
}

function findContinueVideo(
  videoItems: StudyMaterialVideoItem[],
  getProgress: (videoId: string) => UserVideoProgressSummary | null,
  selectedExamId: string | null
): { item: StudyMaterialVideoItem; pct: number; remainingSec: number } | null {
  for (const item of videoItems) {
    const progress = getProgress(item.id)
    if (!progress || progress.completedAtMs !== null) continue
    const requiredPct = getRequiredWatchPercent(item, selectedExamId)
    if (isVideoWatched(progress, requiredPct)) continue
    const pct = progress.watchPercent
    if (pct > 0 && pct < 100) {
      const remainingSec =
        item.durationSec > 0
          ? Math.max(0, Math.round(item.durationSec * (1 - pct / 100)))
          : 0
      return { item, pct, remainingSec }
    }
  }
  return null
}

export function StudyMaterialsClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  const examFilter = (searchParams.get("examId") ?? "").trim() || "ALL"
  const subjectFilter = (searchParams.get("subjectId") ?? "").trim() || "ALL"
  const focusTopicId = (searchParams.get("topicId") ?? "").trim() || null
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

  const [search, setSearch] = useState(() =>
    (searchParams.get("q") ?? "").trim()
  )
  const [filtersOpen, setFiltersOpen] = useState(false)

  const debouncedSearch = useDebouncedValue(search.trim(), 280)
  const [page, setPage] = useResettablePage(
    `${examFilter}::${subjectFilter}::${debouncedSearch}`
  )
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    () =>
      rawView === "SUBJECTS" && subjectFilter !== "ALL" ? subjectFilter : null
  )
  const launchLock = useRef(false)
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
        isVideoWatched(
          getVideoProgress(item.id),
          getRequiredWatchPercent(item, selectedExam?.id ?? null)
        )
      ).length,
    [allVideoItems, getVideoProgress, selectedExam?.id]
  )

  const filteredVideoItems = useMemo(() => {
    return allVideoItems.filter((item) => {
      if (watchFilter !== "ALL") {
        const watched = isVideoWatched(
          getVideoProgress(item.id),
          getRequiredWatchPercent(item, selectedExam?.id ?? null)
        )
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
  }, [
    allVideoItems,
    attemptFilter,
    data?.videoAttempts,
    getVideoProgress,
    watchFilter,
    selectedExam?.id,
  ])

  const selectedExamAttempt = useMemo(
    () =>
      selectedExam ? (data?.examAttempts?.[selectedExam.id] ?? null) : null,
    [data?.examAttempts, selectedExam]
  )

  const continueVideo = findContinueVideo(
    allVideoItems,
    getVideoProgress,
    selectedExam?.id ?? null
  )

  const subjects = useMemo(() => {
    if (!data) return []
    return data.subjects.map((subject) => {
      const subjectTopics = data.topics.filter(
        (t) => t.subjectId === subject.id
      )
      const topicIds = new Set(subjectTopics.map((t) => t.id))
      const masteryItems = data.topicMastery.filter(
        (m) => topicIds.has(m.topicId) && m.totalAnswered > 0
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
        hasMastery: masteryItems.length > 0,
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
    syncUrlParams({
      view: nextView,
      ...(nextView === "SUBJECTS" ? { watch: "ALL", attempt: "ALL" } : {}),
    })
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
    if (launchLock.current) return
    launchLock.current = true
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
      launchLock.current = false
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
          ? parts.join(" · ")
          : "Your progress saves automatically.",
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
      subtitle: topic.name,
    })
  }

  const viewTabs: Array<{ value: StudyViewMode; label: string }> = [
    { value: "VIDEOS", label: "Videos" },
    { value: "RESOURCES", label: "Notes & PDFs" },
    { value: "SUBJECTS", label: "Subjects" },
    { value: "KNOWLEDGE", label: "Knowledge" },
    { value: "OFFLINE", label: "Offline" },
  ]
  const isCurriculumView = view === "VIDEOS" || view === "SUBJECTS"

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
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-[20px] p-4 sm:max-w-3xl sm:p-6 [&_[data-slot=dialog-close]]:size-11">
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
                className="min-h-11 rounded-xl font-bold"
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
                    className="min-h-11 rounded-xl font-bold"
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
                    className="min-h-11 rounded-xl font-bold"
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
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-48 rounded-full" />
            <Skeleton className="h-4 w-72 rounded-full" />
          </div>
          <Skeleton className="h-10 w-full rounded-full sm:w-96" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-28 rounded-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-[20px]" />
          ))}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className={cn(CARD_SURFACE_CLASS, "py-10")}>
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
        <PageHeader
          title={selectedSubject.name}
          subtitle={`${selectedSubject.topics.length} ${selectedSubject.topics.length === 1 ? "chapter" : "chapters"} in this subject track.`}
          badge={
            <Badge variant="accent" className="tabular-nums">
              {selectedSubject.avgMastery}% Mastery
            </Badge>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <SaveToPreparationButton
                item={{ kind: "STUDY", subjectId: selectedSubject.id }}
                title={selectedSubject.name}
                showLabel
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedSubjectId(null)
                  if (subjectFilter !== "ALL" || focusTopicId) {
                    setSearch("")
                    syncUrlParams({ subjectId: "ALL", q: "", view: "SUBJECTS" })
                  }
                }}
              >
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                All Subjects
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {[...selectedSubject.topics]
            .sort((a, b) => {
              if (!focusTopicId) return 0
              if (a.id === focusTopicId) return -1
              if (b.id === focusTopicId) return 1
              return 0
            })
            .map((topic, idx) => {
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
            const tone = V3_STUDY_TONES[idx % V3_STUDY_TONES.length]!
            const isFocusedTopic = focusTopicId === topic.id

            return (
              <Card
                key={topic.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex min-w-0 flex-col justify-between gap-4 p-5",
                  isFocusedTopic && "border-primary/50 ring-1 ring-primary/25"
                )}
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums",
                          tone.iconClass
                        )}
                        style={{
                          backgroundColor: `color-mix(in oklch, ${tone.chartVar} 14%, transparent)`,
                        }}
                      >
                        {String(topic.order || idx + 1).padStart(2, "0")}
                      </span>
                      <h2 className={cn(CONTENT_CARD.title)}>{topic.name}</h2>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {topicAttempt && topicAttempt.attemptCount > 0 && (
                        <Badge variant="outline" className="tabular-nums">
                          <ClipboardCheck
                            className="size-3 text-accent-text"
                            aria-hidden="true"
                          />
                          {topicAttempt.attemptCount}x
                        </Badge>
                      )}
                      <Badge
                        variant={mastery > 0 ? "accent" : "outline"}
                        className="shrink-0 tabular-nums"
                      >
                        {mastery}%
                      </Badge>
                      <SaveToPreparationButton
                        item={{
                          kind: "STUDY",
                          subjectId: selectedSubject.id,
                          topicId: topic.id,
                        }}
                        title={topic.name}
                      />
                    </div>
                  </div>

                  {topic.description && (
                    <p className="line-clamp-2 text-sm leading-relaxed font-medium text-pretty wrap-anywhere text-muted-foreground">
                      {topic.description}
                    </p>
                  )}

                  <Progress
                    value={mastery}
                    label={`${topic.name} mastery`}
                    className="h-1.5"
                    indicatorClassName={tone.barClass}
                  />

                  {prereqs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <GitBranch
                        className="size-4 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      {prereqs.map((name) => (
                        <Badge key={name} variant="outline">
                          {name}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {topicVideos.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-muted/35 p-2.5">
                      {topicVideos.map((vid) => {
                        const progress = getVideoProgress(vid.id)
                        const watchedPct = progress?.watchPercent ?? 0
                        const watched = isVideoWatched(progress, 80)
                        return (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() => openVideoFromTopic(topic, vid)}
                            className="flex min-h-12 w-full items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-surface-elevated px-3 py-2 text-left text-sm transition-[background-color,border-color] duration-150 hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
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
                                <Badge variant="success">Watched</Badge>
                              ) : watchedPct > 0 ? (
                                <Badge variant="accent">{watchedPct}%</Badge>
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
                      variant="outline"
                      size="sm"
                      className="min-h-11 flex-1 rounded-xl font-bold sm:flex-none"
                      onClick={() => openVideoFromTopic(topic, topicVideos[0]!)}
                    >
                      <PlayCircle data-icon="inline-start" aria-hidden="true" />
                      Watch Class
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 flex-1 rounded-xl font-bold sm:flex-none"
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
          <Card className={cn(CARD_SURFACE_CLASS, "py-4")}>
            <CardHeader className="flex flex-row items-center gap-2.5 px-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                <BookOpen
                  className="size-5"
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
                  className="rounded-xl border border-border/70 bg-muted/40 p-4"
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
      <PageHeader
        title="Study Materials"
        subtitle="Find a lesson. Keep learning."
      />
      <div className="sm:hidden">
        <Select
          value={view}
          onValueChange={(value) => handleViewChange(value as StudyViewMode)}
        >
          <SelectTrigger
            aria-label="Study section"
            className="h-12 w-full rounded-xl bg-surface-elevated text-base font-extrabold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {viewTabs.map((tab) => (
                <SelectItem key={tab.value} value={tab.value}>
                  {tab.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <Tabs
        className="hidden sm:flex"
        value={view}
        onValueChange={(value) => handleViewChange(value as StudyViewMode)}
      >
        <TabsList
          aria-label="Study sections"
          className="flex w-full flex-wrap justify-start gap-1 rounded-2xl bg-muted/60 p-1.5 sm:w-fit sm:rounded-2xl"
        >
          {viewTabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="min-h-11 flex-auto rounded-xl px-4 text-sm font-extrabold sm:flex-none"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {curriculumQuery.isError && (
        <Alert variant="destructive" className="rounded-[20px]">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Unable to refresh study materials right now.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="min-h-11 rounded-xl font-bold"
              onClick={() => void curriculumQuery.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {view === "VIDEOS" && continueVideo && (
        <section
          aria-label="Continue watching"
          className="flex flex-col gap-3.5 rounded-[20px] border border-primary/40 bg-accent/20 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-accent/70 text-accent-text">
              <Video className="size-5" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p className="text-sm font-bold text-accent-text">
                Continue watching
              </p>
              <h2 className={cn(CONTENT_CARD.title, "line-clamp-2")}>
                {continueVideo.item.title}
              </h2>
              <Progress
                value={continueVideo.pct}
                label={`${continueVideo.item.title} progress`}
                className="h-1.5 max-w-2xl"
              />
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="h-11 shrink-0 rounded-xl font-extrabold"
            onClick={() => openVideoFromList(continueVideo.item)}
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            Continue lesson
          </Button>
        </section>
      )}

      {isCurriculumView && (
        <UnifiedFilterBar
          aria-label="Filter study materials"
          chips={activeChips}
          onResetAll={resetAllFilters}
          search={{
            value: search,
            onChange: setSearch,
            placeholder:
              view === "VIDEOS" ? "Search lessons…" : "Search subjects…",
            ariaLabel: "Search study materials",
          }}
          desktopExtra={
            <Select
              value={subjectFilter}
              onValueChange={handleSubjectFilterChange}
            >
              <SelectTrigger
                aria-label="Filter by subject"
                className="h-10 w-56 rounded-full border-border/80 bg-surface-elevated px-3.5 text-sm font-bold shadow-2xs"
              >
                <SelectValue placeholder="All subjects" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">All subjects</SelectItem>
                  {allSubjectsList.map((subject) => (
                    <SelectItem key={subject.id} value={subject.id}>
                      {subject.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          }
          filters={{
            open: filtersOpen,
            onOpenChange: setFiltersOpen,
            activeCount: activeFacetCount,
            title: "Filter Study Materials",
            mobileTitle: "Filter Study Materials",
            mobileDescription:
              "Filter lessons and study guides by subject, exam, or progress.",
            onClear: () => {
              syncUrlParams({
                examId: "ALL",
                subjectId: "ALL",
                watch: "ALL",
                attempt: "ALL",
              })
            },
            content: (
              <>
                {linkedExamsList.length > 0 && (
                  <FilterField label="Exam">
                    <Select
                      value={examFilter}
                      onValueChange={handleExamFilterChange}
                    >
                      <SelectTrigger
                        aria-label="Filter by exam"
                        className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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

                {view === "VIDEOS" && (
                  <>
                    <FilterField label="Watch Status">
                      <Select
                        value={watchFilter}
                        onValueChange={(val) =>
                          handleWatchFilterChange(val as WatchStatusFilter)
                        }
                      >
                        <SelectTrigger
                          aria-label="Filter by watch status"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Items" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Items</SelectItem>
                            <SelectItem value="ATTEMPTED">Exam Taken</SelectItem>
                            <SelectItem value="UNATTEMPTED">
                              Not Taken Yet
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </>
                )}
              </>
            ),
            mobileContent: (
              <>
                <FilterField label="Subject">
                  <Select
                    value={subjectFilter}
                    onValueChange={handleSubjectFilterChange}
                  >
                    <SelectTrigger
                      aria-label="Filter by subject"
                      className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                    >
                      <SelectValue placeholder="All subjects" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">All subjects</SelectItem>
                        {allSubjectsList.map((subject) => (
                          <SelectItem key={subject.id} value={subject.id}>
                            {subject.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FilterField>

                {linkedExamsList.length > 0 && (
                  <FilterField label="Exam">
                    <Select
                      value={examFilter}
                      onValueChange={handleExamFilterChange}
                    >
                      <SelectTrigger
                        aria-label="Filter by exam"
                        className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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

                {view === "VIDEOS" && (
                  <>
                    <FilterField label="Watch Status">
                      <Select
                        value={watchFilter}
                        onValueChange={(val) =>
                          handleWatchFilterChange(val as WatchStatusFilter)
                        }
                      >
                        <SelectTrigger
                          aria-label="Filter by watch status"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Items" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Items</SelectItem>
                            <SelectItem value="ATTEMPTED">Exam Taken</SelectItem>
                            <SelectItem value="UNATTEMPTED">
                              Not Taken Yet
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </>
                )}
              </>
            ),
          }}
        />
      )}

      {/* Compact Study Progress & Exam Attempt Summary Strip */}
      {isCurriculumView && selectedExam && (
        <section
          aria-label="Selected exam study plan"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col gap-3.5 p-5 sm:flex-row sm:items-center sm:justify-between"
          )}
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge brandColor={selectedExam.categoryColor}>
                {selectedExam.categoryName}
              </CategoryBadge>
              {selectedExam.subjectName && (
                <Badge variant="outline">
                  <BookOpen
                    className="size-3 text-accent-text"
                    aria-hidden="true"
                  />
                  {selectedExam.subjectName}
                </Badge>
              )}
              {allVideoItems.length > 0 &&
                watchedInScopeCount === allVideoItems.length && (
                  <Badge variant="success">
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    All Watched
                  </Badge>
                )}
            </div>
            <h2 className="font-display text-base leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-lg">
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
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span>
                      Taken{" "}
                      <strong className="font-extrabold text-foreground">
                        {selectedExamAttempt.attemptCount}
                      </strong>{" "}
                      {selectedExamAttempt.attemptCount === 1
                        ? "time"
                        : "times"}
                    </span>
                    {selectedExamAttempt.bestScoreCenti !== null ? (
                      <span>
                        Best{" "}
                        <strong className="font-extrabold text-foreground">
                          {formatCentiMarks(selectedExamAttempt.bestScoreCenti)}
                        </strong>
                      </span>
                    ) : selectedExamAttempt.hasSealedResult ? (
                      <span>Result pending</span>
                    ) : null}
                  </span>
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
              className="min-h-11 rounded-xl font-bold"
              onClick={() => handleExamFilterChange("ALL")}
            >
              All Materials
            </Button>
            <Button asChild size="sm" className="min-h-11 rounded-xl font-bold">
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
          <div className={cn(CARD_SURFACE_CLASS, "border-dashed py-10")}>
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
                    className="min-h-11 rounded-xl font-bold"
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
          <div
            className={cn(
              "grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3",
              fetching && "opacity-60"
            )}
          >
            {filteredVideoItems.map((video) => {
              const progress = getVideoProgress(video.id)
              const watchedPct = progress?.watchPercent ?? 0
              const requiredPct = getRequiredWatchPercent(
                video,
                selectedExam?.id ?? null
              )
              const watched = isVideoWatched(progress, requiredPct)
              const vidAttempt = data.videoAttempts?.[video.id] ?? null
              const topic = video.topicId
                ? (topicById.get(video.topicId) ?? null)
                : null
              const targetExamId =
                (selectedExam &&
                video.linkedExams.some((ex) => ex.id === selectedExam.id)
                  ? selectedExam.id
                  : video.linkedExams[0]?.id) ?? null
              const watchRequirement = video.linkedExams.find(
                (exam) =>
                  exam.id === targetExamId && exam.requireVideoBeforeExam
              )
              const progressValue = watched ? 100 : watchedPct

              return (
                <article
                  key={video.id}
                  className={cn(
                    CONTENT_CARD.root,
                    "flex min-w-0 flex-col justify-between gap-4 p-5"
                  )}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-xl",
                          watched
                            ? "bg-success-subtle text-success"
                            : "bg-accent text-accent-text"
                        )}
                      >
                        {watched ? (
                          <CheckCircle2 className="size-5" aria-hidden="true" />
                        ) : (
                          <Video className="size-5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-sm font-bold text-muted-foreground tabular-nums">
                        {video.durationSec > 0
                          ? formatVideoDuration(video.durationSec)
                          : "Video lesson"}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h2 className={cn(CONTENT_CARD.title, "line-clamp-2")}>
                        <button
                          type="button"
                          onClick={() => openVideoFromList(video)}
                          className="min-h-11 text-left transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {video.title}
                        </button>
                      </h2>
                      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                        {video.subjectName && <span>{video.subjectName}</span>}
                        {video.topicName && (
                          <span className="truncate">{video.topicName}</span>
                        )}
                        {vidAttempt && vidAttempt.attemptCount > 0 && (
                          <span className="font-semibold text-foreground">
                            Taken {vidAttempt.attemptCount}x
                            {vidAttempt.bestScoreCenti !== null
                              ? ` Best ${formatCentiMarks(vidAttempt.bestScoreCenti)}`
                              : vidAttempt.hasSealedResult
                                ? " Pending"
                                : ""}
                          </span>
                        )}
                        {!video.durationSec &&
                          !video.topicName &&
                          !(vidAttempt && vidAttempt.attemptCount > 0) && (
                            <span>Video lecture</span>
                          )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto flex flex-col gap-3">
                    {(watched || watchedPct > 0) && (
                      <Progress
                        value={progressValue}
                        label={`${video.title} progress`}
                        className="h-1.5"
                        indicatorClassName={
                          watched ? "bg-success" : "bg-primary"
                        }
                      />
                    )}

                    {(watched || watchedPct > 0) && (
                      <p
                        className={cn(
                          "text-xs font-bold tabular-nums",
                          watched ? "text-success" : "text-accent-text"
                        )}
                      >
                        {watched ? "Watched" : `${watchedPct}% watched`}
                      </p>
                    )}
                    {watchRequirement &&
                      !isVideoWatched(
                        progress,
                        watchRequirement.minVideoWatchPercent
                      ) && (
                        <p className="text-xs font-semibold text-muted-foreground">
                          Watch {watchRequirement.minVideoWatchPercent}% before
                          the linked exam.
                        </p>
                      )}
                    <div className="border-t border-border/60 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {targetExamId ? (
                          <Button
                            asChild
                            variant="outline"
                            size="xs"
                            className="h-11 rounded-xl px-4 text-sm font-bold"
                          >
                            <Link href={`/exams/${targetExamId}`}>
                              {vidAttempt && vidAttempt.attemptCount > 0
                                ? vidAttempt.hasSealedResult &&
                                  vidAttempt.bestScoreCenti === null
                                  ? "Status"
                                  : "Retake"
                                : "Exam"}
                            </Link>
                          </Button>
                        ) : topic ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={launchingId !== null}
                            className="h-11 rounded-xl px-4 text-sm font-bold"
                            onClick={() =>
                              void handlePracticeTopic(topic, {
                                videoLessonId: video.id,
                                requireVideoBeforeExam: false,
                              })
                            }
                          >
                            {launchingId === topic.id && (
                              <Spinner data-icon="inline-start" />
                            )}
                            {vidAttempt && vidAttempt.attemptCount > 0
                              ? "Retake"
                              : "Practice"}
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          size="sm"
                          variant={watched ? "outline" : "default"}
                          className={cn(
                            "h-11 flex-1 rounded-xl px-4 text-sm font-extrabold",
                            watched &&
                              "border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                          )}
                          onClick={() => openVideoFromList(video)}
                        >
                          {watched
                            ? "Review"
                            : watchedPct > 0
                              ? "Continue"
                              : "Watch"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )
      ) : /* SUBJECTS GRID VIEW */
      subjects.length === 0 ? (
        <div className={cn(CARD_SURFACE_CLASS, "border-dashed py-10")}>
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
              "grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3",
              fetching && "opacity-60"
            )}
          >
            {subjects.map((subject, idx) => {
              const { icon: Icon } = getSubjectVisual(
                `${subject.slug} ${subject.name}`
              )
              const tone = V3_STUDY_TONES[idx % V3_STUDY_TONES.length]!
              const allSubjectVideosWatched =
                subject.videoCount > 0 &&
                subject.watchedCount === subject.videoCount
              const isCompleted =
                subject.avgMastery >= 100 || allSubjectVideosWatched

              return (
                <article
                  key={subject.id}
                  className={cn(
                    CONTENT_CARD.root,
                    "flex min-w-0 flex-col justify-between gap-4 p-5"
                  )}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl",
                          isCompleted
                            ? "bg-success-subtle text-success"
                            : tone.iconClass
                        )}
                        style={
                          isCompleted
                            ? undefined
                            : {
                                backgroundColor: `color-mix(in oklch, ${tone.chartVar} 14%, transparent)`,
                              }
                        }
                      >
                        <Icon
                          className="size-5"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </span>

                      {subject.videoCount > 0 ? (
                        allSubjectVideosWatched ? (
                          <Badge variant="success">Completed</Badge>
                        ) : (
                          <Badge
                            variant={tone.badgeVariant}
                            className="tabular-nums"
                          >
                            {subject.watchedCount > 0
                              ? `${subject.watchedCount}/${subject.videoCount} Watched`
                              : `${subject.videoCount} Videos`}
                          </Badge>
                        )
                      ) : (
                        <Badge variant="outline" className="tabular-nums">
                          {subject.topics.length} Topics
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className={cn(CONTENT_CARD.title, "min-w-0 flex-1 line-clamp-2")}>
                          {subject.name}
                        </h2>
                        <SaveToPreparationButton item={{ kind: "STUDY", subjectId: subject.id }} title={subject.name} />
                      </div>
                      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                        <span>
                          {subject.topics.length}{" "}
                          {subject.topics.length === 1 ? "topic" : "topics"}
                        </span>
                        {subject.attemptCount > 0 && (
                          <span>
                            {subject.attemptCount}{" "}
                            {subject.attemptCount === 1 ? "exam" : "exams"}{" "}
                            taken
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto flex flex-col gap-3">
                    {subject.hasMastery && (
                      <Progress
                        value={subject.avgMastery}
                        label={`${subject.name} mastery`}
                        className="h-1.5"
                        indicatorClassName={
                          isCompleted ? "bg-success" : tone.barClass
                        }
                      />
                    )}

                    <div className="flex flex-col items-stretch gap-3">
                      <span
                        className={cn(
                          "text-xs font-bold tabular-nums",
                          isCompleted
                            ? "text-success"
                            : subject.avgMastery > 0
                              ? "text-accent-text"
                              : "text-muted-foreground"
                        )}
                      >
                        {subject.hasMastery
                          ? `${subject.avgMastery}% mastery`
                          : "No practice yet"}
                      </span>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-11 w-full rounded-xl border-border bg-muted/50 px-4 text-sm font-extrabold text-foreground hover:bg-muted"
                        onClick={() => setSelectedSubjectId(subject.id)}
                      >
                        {subject.avgMastery >= 100
                          ? "Review"
                          : subject.avgMastery > 0
                            ? "Continue"
                            : "Open"}
                      </Button>
                    </div>
                  </div>
                </article>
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
