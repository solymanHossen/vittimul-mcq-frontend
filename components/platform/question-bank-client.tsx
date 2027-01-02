"use client"

import { CONTENT_CARD } from "@/lib/content-card"
import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"

import { Fragment, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { PageHeader } from "@/components/ui/page-header"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"
import {
  AskAiQuestionButton,
  PlayQuestionAudioButton,
  QuestionAnalyticsButton,
  ReadingComfortPopover,
  ReportQuestionButton,
} from "@/components/platform/question-tools"
import {
  AudioStudyPlayer,
  type AudioQuestionItem,
} from "@/components/platform/audio-study-player"
import {
  formatOptionKeyLabel,
  formatQuestionNumber,
  readingFontClass,
  readingSurfaceClass,
} from "@/lib/bangla"
import {
  isSavedOffline,
  removeOfflinePack,
  saveOfflinePack,
} from "@/lib/offline-cache"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import { Progress } from "@/components/ui/progress"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import type {
  QuestionBankBreadcrumb,
  QuestionBankFolder,
  QuestionBankFolderView,
  QuestionBankPaper,
  QuestionCrowdStats,
  QuestionOption,
} from "@/types/domain"
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  CloudDownload,
  Database,
  Eye,
  EyeOff,
  FileText,
  FilterX,
  Folder,
  FolderOpen,
  Layers,
  Play,
  Volume2,
} from "lucide-react"

interface PaperQuestionItem {
  id: string
  statement: string
  explanation: string
  difficulty: number
  topicName: string
  subjectName: string
  examSourceNames: string[]
  options: QuestionOption[]
  crowdStats?: QuestionCrowdStats
}

interface QuestionBankClientProps {
  initialSearch?: string
  folderId?: string
  initialPaperId?: string
}

type FolderSectionFilter = "ALL" | "FOLDERS" | "PAPERS"
type RootBankLens = "EXAMS" | "TOPICS" | "AUTHORITIES"

export function QuestionBankClient({
  folderId,
  initialPaperId,
  initialSearch = "",
}: QuestionBankClientProps) {
  const router = useRouter()
  const {
    categories,
    activeCategory,
    selectedCode: globalCategoryCode,
    setSelectedCode: setGlobalCategoryCode,
  } = useWorkspaceCategory()
  const selectedCategory = globalCategoryCode
  const setSelectedCategory = (val: string) => {
    const matched = categories.find(
      (c) => c.id === val || c.code === val || c.name === val
    )
    setGlobalCategoryCode(matched ? matched.code : val)
  }
  const [actionError, setActionError] = useState("")
  const [search, setSearch] = useState(initialSearch)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(
    `${folderId ?? ""}::${selectedCategory}::${debouncedSearch}`
  )
  const [itemFilter, setItemFilter] = useState("")
  const [folderSidebarFilter, setFolderSidebarFilter] = useState("")
  const [sectionFilter, setSectionFilter] = useState<FolderSectionFilter>("ALL")
  const [selectedSubjectFilter, setSelectedSubjectFilter] =
    useState<string>("ALL")

  // Study Reader State (inline study mode with full question list & answer toggle)
  const queryClient = useQueryClient()
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(
    initialPaperId ?? null
  )
  const [optimisticPaper, setOptimisticPaper] =
    useState<QuestionBankPaper | null>(null)
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [revealAll, setRevealAll] = useState(false)
  const [launchingPaperId, setLaunchingPaperId] = useState<string | null>(null)
  const [rootLens, setRootLens] = useState<RootBankLens>("EXAMS")
  const [lensReader, setLensReader] = useState<{
    title: string
    subtitle: string
    topicId?: string
    authority?: string
  } | null>(null)
  const { isBookmarked, toggleBookmark } = useQuestionBookmarks({
    enabled: Boolean(selectedPaperId || lensReader),
  })
  const [selectedAudioIds, setSelectedAudioIds] = useState<string[]>([])
  const [audioQueue, setAudioQueue] = useState<AudioQuestionItem[] | null>(null)
  const [audioStartIndex, setAudioStartIndex] = useState(0)
  const [offlineTick, setOfflineTick] = useState(0)
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)
  const readingTheme = useWorkspaceStore((s) => s.readingTheme)
  const readingFontScale = useWorkspaceStore((s) => s.readingFontScale)

  const lensesQuery = useQuery({
    queryKey: ["question-bank-lenses", rootLens, debouncedSearch],
    enabled: !folderId && rootLens !== "EXAMS",
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        lens: rootLens === "TOPICS" ? "topics" : "authorities",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      const res = await api.get<{
        topics: Array<{
          topicId: string
          topicName: string
          subjectId: string
          subjectName: string
          questionCount: number
        }>
        authorities: Array<{
          authority: string
          sourceNames: string[]
          questionCount: number
        }>
      }>(`/question-bank?${params.toString()}`, { signal })
      return res.data
    },
  })

  const lensQuestionsQuery = useQuery({
    queryKey: [
      "question-bank-lens-questions",
      lensReader?.topicId ?? "",
      lensReader?.authority ?? "",
    ],
    enabled: Boolean(lensReader),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (lensReader?.topicId) params.set("topicId", lensReader.topicId)
      if (lensReader?.authority) params.set("authority", lensReader.authority)
      const res = await api.get<{ questions: PaperQuestionItem[] }>(
        `/question-bank?${params.toString()}`,
        { signal }
      )
      return res.data.questions ?? []
    },
  })

  const readPaperQuery = useQuery({
    queryKey: queryKeys.readStatus.type("PAPER"),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ checkedIds: string[] }>(
        "/read-status?entityType=PAPER",
        { signal }
      )
      return res.data.checkedIds ?? []
    },
  })
  const [checkedPaperOverrides, setCheckedPaperOverrides] = useState<
    Record<string, boolean>
  >({})
  const isPaperChecked = (paperId: string) => {
    if (paperId in checkedPaperOverrides)
      return Boolean(checkedPaperOverrides[paperId])
    return (readPaperQuery.data ?? []).includes(paperId)
  }
  const markPaperChecked = async (paperId: string, checked: boolean) => {
    const prevVal = isPaperChecked(paperId)
    setCheckedPaperOverrides((prev) => ({ ...prev, [paperId]: checked }))
    try {
      await api.post("/read-status", {
        entityType: "PAPER",
        entityId: paperId,
        checked,
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.readStatus.type("PAPER"),
      })
    } catch {
      setCheckedPaperOverrides((prev) => ({ ...prev, [paperId]: prevVal }))
      toast.error("রিড স্ট্যাটাস সেভ করা যায়নি।")
    }
  }

  const vaultQuery = useQuery({
    queryKey: queryKeys.questionBank.list({
      folderId: folderId ?? "",
      category: folderId ? "" : selectedCategory,
      q: debouncedSearch,
      page: folderId ? 1 : page,
      pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      if (folderId) {
        const params = new URLSearchParams({ folderId })
        if (debouncedSearch) params.set("q", debouncedSearch)
        const res = await api.get<{
          folders: QuestionBankFolder[]
          folderView?: QuestionBankFolderView
          pagination?: PaginationMeta
        }>(`/question-bank?${params.toString()}`, { signal })
        return res.data
      }
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "12",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      if (selectedCategory && selectedCategory !== "ALL") {
        params.set("category", selectedCategory)
      }
      const res = await api.get<{
        folders: QuestionBankFolder[]
        folderView?: QuestionBankFolderView
        pagination?: PaginationMeta
      }>(`/question-bank?${params.toString()}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const paperQuery = useQuery({
    queryKey: queryKeys.questionBank.paper(selectedPaperId ?? ""),
    queryFn: async ({ signal }) => {
      const res = await api.get<{
        paper: QuestionBankPaper
        breadcrumbs?: QuestionBankBreadcrumb[]
        questions: PaperQuestionItem[]
      }>(`/question-bank?paperId=${encodeURIComponent(selectedPaperId!)}`, {
        signal,
      })
      return res.data
    },
    enabled: Boolean(selectedPaperId),
  })

  const folders = useMemo(
    () => vaultQuery.data?.folders ?? [],
    [vaultQuery.data?.folders]
  )
  const folderView = folderId ? (vaultQuery.data?.folderView ?? null) : null
  const pagination = folderId ? null : (vaultQuery.data?.pagination ?? null)
  const loading = vaultQuery.isPending && !vaultQuery.data
  const fetching = vaultQuery.isFetching

  const activePaper = selectedPaperId
    ? (paperQuery.data?.paper ?? optimisticPaper)
    : null
  const paperQuestions = paperQuery.data?.questions ?? []
  const loadingPaper = Boolean(selectedPaperId) && paperQuery.isPending

  const queryErrorObj = vaultQuery.error ?? paperQuery.error
  const loadError =
    actionError ||
    (queryErrorObj
      ? queryErrorObj instanceof ApiError
        ? queryErrorObj.message
        : "Failed to load question bank. Please refresh."
      : "")
  const setLoadError = setActionError

  const filteredRootFolders = folders

  const filteredChildFolders = useMemo(() => {
    if (!folderView) return []
    const q = itemFilter.trim().toLowerCase()
    if (!q) return folderView.childFolders
    return folderView.childFolders.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortCode.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
    )
  }, [folderView, itemFilter])

  const filteredPapers = useMemo(() => {
    if (!folderView) return []
    const q = itemFilter.trim().toLowerCase()
    if (!q) return folderView.papers
    return folderView.papers.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.unitCode.toLowerCase().includes(q) ||
        p.year.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    )
  }, [folderView, itemFilter])

  const topicSubjects = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>()
    for (const t of lensesQuery.data?.topics ?? []) {
      const prev = map.get(t.subjectName)
      if (prev) {
        prev.count += t.questionCount
      } else {
        map.set(t.subjectName, { name: t.subjectName, count: t.questionCount })
      }
    }
    return Array.from(map.values())
  }, [lensesQuery.data?.topics])

  const visibleTopics = useMemo(() => {
    const all = lensesQuery.data?.topics ?? []
    if (selectedSubjectFilter === "ALL") return all
    return all.filter((t) => t.subjectName === selectedSubjectFilter)
  }, [lensesQuery.data?.topics, selectedSubjectFilter])

  const totalVisibleQuestions = useMemo(
    () => folders.reduce((sum, f) => sum + (f.totalQuestions ?? 0), 0),
    [folders]
  )

  const sidebarQuery = folderSidebarFilter.trim().toLowerCase()

  const sidebarChildFolders = useMemo(() => {
    if (!sidebarQuery) return filteredChildFolders
    return filteredChildFolders.filter(
      (c) =>
        c.name.toLowerCase().includes(sidebarQuery) ||
        c.shortCode.toLowerCase().includes(sidebarQuery)
    )
  }, [filteredChildFolders, sidebarQuery])

  const sidebarTopicSubjects = useMemo(() => {
    if (!sidebarQuery) return topicSubjects
    return topicSubjects.filter((s) =>
      s.name.toLowerCase().includes(sidebarQuery)
    )
  }, [topicSubjects, sidebarQuery])

  const sidebarCategories = useMemo(() => {
    if (!sidebarQuery) return categories
    return categories.filter((c) => c.name.toLowerCase().includes(sidebarQuery))
  }, [categories, sidebarQuery])

  const sidebarRootFolders = useMemo(() => {
    if (!sidebarQuery) return filteredRootFolders
    return filteredRootFolders.filter(
      (f) =>
        f.name.toLowerCase().includes(sidebarQuery) ||
        f.shortCode.toLowerCase().includes(sidebarQuery)
    )
  }, [filteredRootFolders, sidebarQuery])

  const openPaperStudy = (paper: QuestionBankPaper) => {
    setOptimisticPaper(paper)
    setSelectedPaperId(paper.id)
    setActionError("")
    setRevealedIds([])
    setRevealAll(false)
    setSelectedAudioIds([])
    if (!isPaperChecked(paper.id)) {
      void markPaperChecked(paper.id, true)
    }
  }

  const closePaperStudy = () => {
    setSelectedPaperId(null)
    setOptimisticPaper(null)
  }

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  /**
   * Launches the canonical reusable Exam directly (zero duplicate DB exam creation!).
   * If a paper already has a linked canonical examId (99.9% of papers), navigates immediately.
   * Only falls back to idempotent ENSURE_PAPER_EXAM once for unlinked legacy papers.
   */
  const handleStartPaperExam = async (paper: QuestionBankPaper) => {
    if (paper.examId) {
      router.push(`/exams/${paper.examId}`)
      return
    }
    setLaunchingPaperId(paper.id)
    setLoadError("")
    try {
      const res = await api.post<{ examId: string }>("/question-bank", {
        action: "ENSURE_PAPER_EXAM",
        paperId: paper.id,
      })
      router.push(`/exams/${res.data.examId}`)
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "Failed to start practice exam."
      )
    } finally {
      setLaunchingPaperId(null)
    }
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading question bank"
        aria-busy="true"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-52 rounded-xl" />
            <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
          </div>
          <Skeleton className="h-7 w-36 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Skeleton className="h-80 w-full rounded-[20px] bg-surface-elevated" />
          <div className="flex flex-col gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton
                key={i}
                className="h-28 w-full rounded-[20px] bg-surface-elevated"
              />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (loadError && !folderView && folders.length === 0) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-4">
        <Alert variant="destructive" role="alert">
          <AlertDescription className="text-sm font-bold">
            {loadError}
          </AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href="/question-bank">
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            Back to Question Bank
          </Link>
        </Button>
      </div>
    )
  }

  /* Study Mode: Clean Full-Width Paper OR Topic/Authority Reader */
  if (activePaper || lensReader) {
    const isLaunchingActive = activePaper
      ? launchingPaperId === activePaper.id
      : false
    const readerTitle = activePaper?.title ?? lensReader?.title ?? "Study Set"
    const readerQuestions = activePaper
      ? paperQuestions
      : (lensQuestionsQuery.data ?? [])
    const readerLoading = activePaper
      ? loadingPaper
      : lensQuestionsQuery.isPending
    const offlineKey = activePaper ? `paper:${activePaper.id}` : null
    const paperOfflineSaved = offlineKey ? isSavedOffline(offlineKey) : false

    const toAudio = (q: PaperQuestionItem): AudioQuestionItem => ({
      id: q.id,
      statement: q.statement,
      correctLabel: q.options.find((o) => o.isCorrect)?.label,
      explanation: q.explanation,
    })

    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5 pb-12"
        data-offline-tick={offlineTick}
      >
        <header
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6"
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="mt-0.5 shrink-0"
              aria-label="Back to folder"
              onClick={() => {
                closePaperStudy()
                setLensReader(null)
                setSelectedAudioIds([])
              }}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 className="font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                {readerTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                {activePaper?.unitCode && (
                  <Badge variant="accent">{activePaper.unitCode}</Badge>
                )}
                {activePaper ? (
                  <>
                    <span>{activePaper.year}</span>
                    <span>{activePaper.durationMin} min</span>
                    <span>{readerQuestions.length} MCQs</span>
                  </>
                ) : (
                  <>
                    {lensReader?.subtitle && <span>{lensReader.subtitle}</span>}
                    <span>{readerQuestions.length} MCQs</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePaper && (
              <SaveToPreparationButton
                item={{ kind: "PAPER", paperId: activePaper.id }}
                title={activePaper.title}
                showLabel
              />
            )}
            <ReadingComfortPopover compact />
            {selectedAudioIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const picked = readerQuestions
                    .filter((q) => selectedAudioIds.includes(q.id))
                    .map(toAudio)
                  if (picked.length > 0) {
                    setAudioQueue(picked)
                    setAudioStartIndex(0)
                  }
                }}
                className="text-accent-text"
              >
                <Volume2 data-icon="inline-start" aria-hidden="true" />
                Play ({selectedAudioIds.length})
              </Button>
            )}
            {activePaper && offlineKey && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={cn(
                  paperOfflineSaved &&
                    "border-success/30 bg-success-subtle text-success hover:bg-success-subtle/80 hover:text-success"
                )}
                onClick={() => {
                  if (paperOfflineSaved) {
                    removeOfflinePack(offlineKey)
                    toast.success("অফলাইন সেভ থেকে সরানো হয়েছে।")
                  } else {
                    const ok = saveOfflinePack({
                      id: offlineKey,
                      kind: "PAPER",
                      title: activePaper.title,
                      subtitle: `${activePaper.year} ${readerQuestions.length} MCQs`,
                      questionCount: readerQuestions.length,
                      payload: readerQuestions,
                    })
                    if (ok) {
                      toast.success("অফলাইন পড়ার জন্য সেভ হয়েছে!")
                    } else {
                      toast.error(
                        "ব্রাউজার স্টোরেজ পূর্ণ বা সীমাবদ্ধ — অফলাইন সেভ করা যায়নি।"
                      )
                    }
                  }
                  setOfflineTick((t) => t + 1)
                }}
              >
                {paperOfflineSaved ? (
                  <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <CloudDownload data-icon="inline-start" aria-hidden="true" />
                )}
                {paperOfflineSaved ? "Offline" : "Save Offline"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (revealAll) {
                  setRevealAll(false)
                  setRevealedIds([])
                } else {
                  setRevealAll(true)
                  setRevealedIds(readerQuestions.map((q) => q.id))
                }
              }}
            >
              {revealAll ? (
                <>
                  <EyeOff data-icon="inline-start" aria-hidden="true" />
                  Hide Answers
                </>
              ) : (
                <>
                  <Eye data-icon="inline-start" aria-hidden="true" />
                  Show All
                </>
              )}
            </Button>
            {activePaper && (
              <Button
                type="button"
                size="sm"
                disabled={isLaunchingActive}
                onClick={() => void handleStartPaperExam(activePaper)}
              >
                {isLaunchingActive ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Play data-icon="inline-start" aria-hidden="true" />
                )}
                {isLaunchingActive ? "Starting..." : "Start Exam"}
              </Button>
            )}
          </div>
        </header>

        {(loadError || (!activePaper && lensQuestionsQuery.isError)) && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="text-sm font-bold">
              {loadError ||
                (lensQuestionsQuery.error instanceof ApiError
                  ? lensQuestionsQuery.error.message
                  : "প্রশ্নগুলো লোড করা যায়নি। আবার চেষ্টা করুন।")}
            </AlertDescription>
          </Alert>
        )}

        {readerLoading ? (
          <div className="flex flex-col gap-4" role="status">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton
                key={i}
                className="h-44 w-full rounded-[20px] bg-surface-elevated"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {readerQuestions.map((q, index) => {
              const revealed = revealedIds.includes(q.id)
              const checkedForAudio = selectedAudioIds.includes(q.id)
              const correctOpt = q.options.find((o) => o.isCorrect)
              return (
                <article
                  key={q.id}
                  className={cn(
                    CONTENT_CARD.root,
                    "flex flex-col gap-4 p-5 sm:p-6",
                    readingSurfaceClass(readingTheme),
                    checkedForAudio && "border-primary/45 bg-accent/25"
                  )}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Checkbox
                        checked={checkedForAudio}
                        aria-label={`Select question ${index + 1} for audio`}
                        onCheckedChange={(checked) => {
                          setSelectedAudioIds((prev) =>
                            checked
                              ? [...prev, q.id]
                              : prev.filter((id) => id !== q.id)
                          )
                        }}
                      />
                      <Badge variant="accent" className="tabular-nums">
                        {formatQuestionNumber(
                          index + 1,
                          optionLabelStyle,
                          q.statement
                        )}
                      </Badge>
                      {q.topicName && (
                        <Badge variant="outline">{q.topicName}</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <QuestionAnalyticsButton
                        questionId={q.id}
                        initialStats={q.crowdStats}
                        statementHint={q.statement}
                      />
                      <PlayQuestionAudioButton
                        onPlay={() => {
                          setAudioQueue(readerQuestions.map(toAudio))
                          setAudioStartIndex(index)
                        }}
                      />
                      <AskAiQuestionButton
                        statement={q.statement}
                        correctLabel={correctOpt?.label}
                      />
                      <ReportQuestionButton
                        questionId={q.id}
                        statementPreview={q.statement}
                      />
                      <AddToDeckButton questionId={q.id} />
                      <FavoriteQuestionButton
                        saved={isBookmarked(q.id)}
                        onToggle={() => toggleBookmark(q.id)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-1"
                        onClick={() => toggleReveal(q.id)}
                      >
                        {revealed ? (
                          <>
                            <EyeOff
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye data-icon="inline-start" aria-hidden="true" />
                            Answer
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <p
                    className={cn(
                      "font-display leading-relaxed font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground",
                      readingFontScale === "LG"
                        ? "text-xl sm:text-2xl"
                        : readingFontScale === "SM"
                          ? "text-base sm:text-lg"
                          : "text-lg sm:text-xl"
                    )}
                  >
                    {q.statement}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isCorrectShown = revealed && opt.isCorrect
                      return (
                        <div
                          key={opt.optionKey}
                          className={cn(
                            "flex items-center gap-3 rounded-xl border px-4 py-3 text-sm sm:text-base",
                            isCorrectShown
                              ? "border-success/40 bg-success-subtle font-extrabold text-success"
                              : "border-border bg-muted/35 font-semibold text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold",
                              isCorrectShown
                                ? "bg-success text-success-subtle"
                                : "border border-border bg-surface-elevated text-foreground"
                            )}
                          >
                            {formatOptionKeyLabel(
                              opt.optionKey,
                              optionLabelStyle,
                              q.statement
                            )}
                          </span>
                          <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                            {opt.label}
                          </span>
                          {isCorrectShown && (
                            <CheckCircle2
                              className="size-4 shrink-0 text-success"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {revealed && q.explanation && (
                    <div
                      className={cn(
                        "rounded-xl border border-primary/20 bg-accent/50 p-4 text-pretty wrap-anywhere text-foreground",
                        readingFontClass(readingFontScale)
                      )}
                    >
                      <span className="font-extrabold text-accent-text">
                        Explanation:{" "}
                      </span>
                      <SafeRichText as="span" content={q.explanation} />
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}

        {audioQueue && (
          <AudioStudyPlayer
            key={`qb-${audioStartIndex}-${audioQueue.length}`}
            queue={audioQueue}
            startIndex={audioStartIndex}
            onClose={() => setAudioQueue(null)}
          />
        )}
      </div>
    )
  }

  /* Nested Route Folder View (/question-bank/[folderId]) */
  if (folderId && folderView) {
    const parentCrumb =
      folderView.breadcrumbs.length >= 2
        ? folderView.breadcrumbs[folderView.breadcrumbs.length - 2]
        : null
    const backHref = parentCrumb
      ? `/question-bank/${parentCrumb.id}`
      : "/question-bank"

    const hasBothSections =
      folderView.childFolders.length > 0 && folderView.papers.length > 0
    const showFolders =
      sectionFilter !== "PAPERS" && filteredChildFolders.length > 0
    const showPapers = sectionFilter !== "FOLDERS" && filteredPapers.length > 0

    const folderChips: ActiveFilterChip[] = []
    if (sectionFilter !== "ALL") {
      folderChips.push({
        key: "section",
        label: sectionFilter === "FOLDERS" ? "Folders Only" : "Test Sets Only",
        onClear: () => setSectionFilter("ALL"),
      })
    }
    if (itemFilter.trim()) {
      folderChips.push({
        key: "filter",
        label: `Search: "${itemFilter.trim()}"`,
        onClear: () => setItemFilter(""),
      })
    }

    const folderSegmentOptions: FilterSegmentOption[] = [
      {
        value: "ALL",
        label: "All",
        count: folderView.childFolders.length + folderView.papers.length,
      },
      {
        value: "FOLDERS",
        label: "Folders",
        count: folderView.childFolders.length,
      },
      {
        value: "PAPERS",
        label: "Test Sets",
        count: folderView.papers.length,
      },
    ]

    const folderSubtitleParts: string[] = []
    if (folderView.childFolders.length > 0) {
      folderSubtitleParts.push(
        `${folderView.childFolders.length} ${folderView.childFolders.length === 1 ? "folder" : "folders"}`
      )
    }
    folderSubtitleParts.push(
      `${folderView.papers.length} ${folderView.papers.length === 1 ? "test set" : "test sets"}`
    )

    return (
      <div className="flex w-full min-w-0 flex-col gap-5">
        {loadError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="text-sm font-bold">
              {loadError}
            </AlertDescription>
          </Alert>
        )}

        {/* Breadcrumb trail */}
        {folderView.breadcrumbs.length > 0 && (
          <nav
            aria-label="Question bank breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted-foreground sm:text-sm"
          >
            <Link
              href="/question-bank"
              className="rounded-lg px-1.5 py-0.5 transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              Question Bank
            </Link>
            {folderView.breadcrumbs.map((crumb, index) => {
              const isLast = index === folderView.breadcrumbs.length - 1
              return (
                <Fragment key={crumb.id}>
                  <ChevronRight
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {isLast ? (
                    <span className="truncate px-1 py-0.5 font-extrabold text-foreground">
                      {crumb.name}
                    </span>
                  ) : (
                    <Link
                      href={`/question-bank/${crumb.id}`}
                      className="truncate rounded-lg px-1.5 py-0.5 transition-colors hover:bg-muted/60 hover:text-foreground"
                    >
                      {crumb.name}
                    </Link>
                  )}
                </Fragment>
              )
            })}
          </nav>
        )}

        <PageHeader
          title={folderView.folder.name}
          subtitle={folderSubtitleParts.join(", ")}
          icon={<FolderOpen aria-hidden="true" />}
          actions={
            <div className="flex items-center gap-2">
              {folderView.folder.categoryName && (
                <Badge variant="accent">
                  Filtered: {folderView.folder.categoryName}
                </Badge>
              )}
              <Button asChild variant="outline" size="sm" aria-label="Go back">
                <Link href={backHref}>
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  Back
                </Link>
              </Button>
            </div>
          }
        />

        <FilterToolbar
          aria-label="Filter items in folder"
          chips={folderChips}
          onResetAll={() => {
            setItemFilter("")
            setSectionFilter("ALL")
          }}
        >
          {hasBothSections ? (
            <FilterSegmentGroup
              value={sectionFilter}
              onValueChange={(value) =>
                setSectionFilter(value as FolderSectionFilter)
              }
              options={folderSegmentOptions}
              ariaLabel="Filter folder contents"
            />
          ) : (
            <div className="hidden xl:block" />
          )}

          <div className="flex flex-1 xl:max-w-md xl:justify-end">
            <FilterSearchInput
              value={itemFilter}
              onChange={setItemFilter}
              placeholder="Filter sets or folders..."
              ariaLabel="Filter items"
              className="rounded-xl"
            />
          </div>
        </FilterToolbar>

        {!showFolders && !showPapers ? (
          <EmptyState
            icon={<FileText aria-hidden="true" />}
            title="No matching items found"
            description="Try another keyword or return to the parent folder."
            action={
              folderChips.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setItemFilter("")
                    setSectionFilter("ALL")
                  }}
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Reset Filters
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={backHref}>Back</Link>
                </Button>
              )
            }
          />
        ) : showFolders && showPapers ? (
          /* Clean 2-column Dashboard v3 layout: Folders sidebar + Topic/Test Set stack */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
            <aside
              aria-label="Subfolders"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-2 p-3.5 sm:p-4 lg:sticky lg:top-6"
              )}
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="font-display text-[15px] font-extrabold text-foreground">
                  Folders
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {filteredChildFolders.length}
                </Badge>
              </div>
              <FilterSearchInput
                value={folderSidebarFilter}
                onChange={setFolderSidebarFilter}
                placeholder="Filter folders"
                ariaLabel="Filter folders"
                className="h-9 rounded-xl border-border/70 bg-muted/40 shadow-none"
              />
              <div className="flex flex-col gap-1">
                {sidebarChildFolders.map((child) => (
                  <Link
                    key={child.id}
                    href={`/question-bank/${child.id}`}
                    className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm font-bold text-foreground transition-colors hover:bg-accent hover:text-accent-text"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Folder
                        className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent-text"
                        aria-hidden="true"
                      />
                      <span className="truncate">{child.name}</span>
                    </span>
                    <span className="shrink-0 text-xs font-extrabold text-muted-foreground tabular-nums group-hover:text-accent-text">
                      {child.totalQuestions > 0
                        ? child.totalQuestions.toLocaleString()
                        : child.paperCount}
                    </span>
                  </Link>
                ))}
                {sidebarChildFolders.length === 0 && (
                  <p className="px-2 py-2 text-xs font-medium text-muted-foreground">
                    No folders match.
                  </p>
                )}
              </div>
            </aside>

            <section
              aria-label="Test Sets"
              className="flex min-w-0 flex-col gap-3.5"
            >
              {filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                const checked = isPaperChecked(paper.id)
                const solvedPct = checked ? 100 : 0
                return (
                  <article
                    key={paper.id}
                    className={cn(
                      CONTENT_CARD.root,
                      "flex min-w-0 flex-col gap-4 p-5"
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <h3 className={cn(CONTENT_CARD.title)}>
                          {paper.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                          <span>{paper.questionCount} MCQs</span>
                          <span>{paper.durationMin} min</span>
                          {paper.year && <span>{paper.year}</span>}
                          {paper.subtitle && (
                            <span className="truncate">{paper.subtitle}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {paper.unitCode && (
                          <Badge variant="accent">{paper.unitCode}</Badge>
                        )}
                        <SaveToPreparationButton
                          item={{ kind: "PAPER", paperId: paper.id }}
                          title={paper.title}
                        />
                        <button
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            void markPaperChecked(paper.id, !checked)
                          }
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                            checked
                              ? "border-success/30 bg-success-subtle text-success"
                              : "border-border bg-muted/60 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {checked && (
                            <CheckCircle2
                              className="size-3"
                              aria-hidden="true"
                            />
                          )}
                          {checked ? "Reviewed" : "Mark read"}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5">
                      <Progress
                        value={solvedPct}
                        label={`${paper.title} progress`}
                        className="min-w-36 flex-1"
                      />
                      <span
                        className={cn(
                          "shrink-0 text-xs font-extrabold tabular-nums",
                          checked ? "text-success" : "text-accent-text"
                        )}
                      >
                        {checked ? "100% read" : "Ready"}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Read questions in study mode"
                          className="border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                          onClick={() => void openPaperStudy(paper)}
                        >
                          <BookOpen
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Read
                        </Button>
                        {paper.examId ? (
                          <Button asChild size="sm">
                            <Link href={`/exams/${paper.examId}`}>
                              Practice Set
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isLaunching}
                            onClick={() => void handleStartPaperExam(paper)}
                          >
                            {isLaunching && (
                              <Spinner data-icon="inline-start" />
                            )}
                            {isLaunching ? "Preparing..." : "Practice Set"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </section>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {showFolders &&
              filteredChildFolders.map((child) => (
                <article
                  key={child.id}
                  className={cn(
                    CONTENT_CARD.root,
                    "flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                      <FolderOpen className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 className={cn(CONTENT_CARD.title)}>{child.name}</h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                        {child.totalQuestions > 0 && (
                          <span>
                            {child.totalQuestions.toLocaleString()} MCQs
                          </span>
                        )}
                        <span>
                          {child.paperCount}{" "}
                          {child.paperCount === 1 ? "set" : "sets"}
                        </span>
                        {child.subtitle && <span>{child.subtitle}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Badge variant="outline" className="font-mono">
                      {child.shortCode}
                    </Badge>
                    <Button asChild size="sm">
                      <Link href={`/question-bank/${child.id}`}>
                        Open Folder
                      </Link>
                    </Button>
                  </div>
                </article>
              ))}

            {showPapers &&
              filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                const checked = isPaperChecked(paper.id)
                const solvedPct = checked ? 100 : 0
                return (
                  <article
                    key={paper.id}
                    className={cn(
                      CONTENT_CARD.root,
                      "flex min-w-0 flex-col gap-4 p-5"
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <h3 className={cn(CONTENT_CARD.title)}>
                          {paper.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                          <span>{paper.questionCount} MCQs</span>
                          <span>{paper.durationMin} min</span>
                          {paper.year && <span>{paper.year}</span>}
                          {paper.subtitle && (
                            <span className="truncate">{paper.subtitle}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {paper.unitCode && (
                          <Badge variant="accent">{paper.unitCode}</Badge>
                        )}
                        <SaveToPreparationButton
                          item={{ kind: "PAPER", paperId: paper.id }}
                          title={paper.title}
                        />
                        <button
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            void markPaperChecked(paper.id, !checked)
                          }
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                            checked
                              ? "border-success/30 bg-success-subtle text-success"
                              : "border-border bg-muted/60 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {checked && (
                            <CheckCircle2
                              className="size-3"
                              aria-hidden="true"
                            />
                          )}
                          {checked ? "Reviewed" : "Mark read"}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5">
                      <Progress
                        value={solvedPct}
                        label={`${paper.title} progress`}
                        className="min-w-36 flex-1"
                      />
                      <span
                        className={cn(
                          "shrink-0 text-xs font-extrabold tabular-nums",
                          checked ? "text-success" : "text-accent-text"
                        )}
                      >
                        {checked ? "100% read" : "Ready"}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Read questions in study mode"
                          className="border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                          onClick={() => void openPaperStudy(paper)}
                        >
                          <BookOpen
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Read
                        </Button>
                        {paper.examId ? (
                          <Button asChild size="sm">
                            <Link href={`/exams/${paper.examId}`}>
                              Practice Set
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isLaunching}
                            onClick={() => void handleStartPaperExam(paper)}
                          >
                            {isLaunching && (
                              <Spinner data-icon="inline-start" />
                            )}
                            {isLaunching ? "Preparing..." : "Practice Set"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
          </div>
        )}
      </div>
    )
  }

  /* Root Vault View (/question-bank) */
  const rootChips: ActiveFilterChip[] = []
  if (activeCategory) {
    rootChips.push({
      key: "category",
      label: `Category: ${activeCategory.name}`,
      onClear: () => setSelectedCategory("ALL"),
    })
  }
  if (debouncedSearch) {
    rootChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetRootFilters = () => {
    setSearch("")
    setSelectedCategory("ALL")
    setSelectedSubjectFilter("ALL")
  }

  const filteredBadgeLabel = activeCategory
    ? `Filtered: ${activeCategory.name}`
    : "Filtered: All Tracks"

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Question Bank"
        subtitle={
          totalVisibleQuestions > 0
            ? `${totalVisibleQuestions.toLocaleString()} verified MCQs organized by folder, topic, and exam year.`
            : "Verified MCQs organized by folder, topic, and exam year."
        }
        actions={
          <Badge variant="accent" className="px-3 py-1 text-xs font-extrabold">
            {filteredBadgeLabel}
          </Badge>
        }
      />

      {/* Lens Switcher + Search */}
      <FilterToolbar
        aria-label="Filter question banks"
        chips={rootLens === "EXAMS" ? rootChips : []}
        onResetAll={resetRootFilters}
      >
        <FilterSegmentGroup
          value={rootLens}
          onValueChange={(v) => {
            setRootLens(v as RootBankLens)
            setSelectedSubjectFilter("ALL")
          }}
          options={[
            {
              value: "EXAMS",
              label: "By Exam",
              icon: <Folder className="size-3.5" aria-hidden="true" />,
            },
            {
              value: "TOPICS",
              label: "By Topic",
              icon: <Layers className="size-3.5" aria-hidden="true" />,
            },
            {
              value: "AUTHORITIES",
              label: "By Authority",
              icon: <Building2 className="size-3.5" aria-hidden="true" />,
            },
          ]}
          ariaLabel="Switch question bank browsing lens"
        />

        <div className="flex flex-1 xl:max-w-md xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search question banks, topics, or authorities..."
            ariaLabel="Search question banks"
            className="rounded-xl"
          />
        </div>
      </FilterToolbar>

      {rootLens === "TOPICS" ? (
        lensesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Skeleton className="h-72 rounded-[20px] bg-surface-elevated" />
            <div className="flex flex-col gap-3.5">
              <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
              <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
              <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
            </div>
          </div>
        ) : lensesQuery.isError ? (
          <EmptyState
            icon={<Layers aria-hidden="true" />}
            title={
              lensesQuery.error instanceof ApiError &&
              lensesQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                ? "লাইভ পরীক্ষা চলমান"
                : "টপিক তালিকা লোড করা যায়নি"
            }
            description={
              lensesQuery.error instanceof ApiError
                ? lensesQuery.error.message
                : "আবার চেষ্টা করুন।"
            }
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void lensesQuery.refetch()}
              >
                আবার চেষ্টা করুন
              </Button>
            }
          />
        ) : visibleTopics.length === 0 ? (
          <EmptyState
            icon={<Layers aria-hidden="true" />}
            title="No topics found"
            description="Try a different search keyword."
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
            <aside
              aria-label="Subjects"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-2 p-3.5 sm:p-4 lg:sticky lg:top-6"
              )}
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="font-display text-[15px] font-extrabold text-foreground">
                  Folders
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {topicSubjects.length} subjects
                </Badge>
              </div>
              <FilterSearchInput
                value={folderSidebarFilter}
                onChange={setFolderSidebarFilter}
                placeholder="Filter folders"
                ariaLabel="Filter folders"
                className="h-9 rounded-xl border-border/70 bg-muted/40 shadow-none"
              />
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedSubjectFilter("ALL")}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                    selectedSubjectFilter === "ALL"
                      ? "border border-primary/25 bg-accent font-extrabold text-accent-text"
                      : "border border-transparent font-bold text-foreground hover:bg-muted/60"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Folder className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">All Subjects</span>
                  </span>
                  <span className="shrink-0 text-xs font-extrabold tabular-nums opacity-80">
                    {(lensesQuery.data?.topics ?? []).reduce(
                      (sum, t) => sum + t.questionCount,
                      0
                    )}
                  </span>
                </button>
                {sidebarTopicSubjects.map((sub) => {
                  const isActive = selectedSubjectFilter === sub.name
                  return (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() => setSelectedSubjectFilter(sub.name)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                        isActive
                          ? "border border-primary/25 bg-accent font-extrabold text-accent-text"
                          : "border border-transparent font-bold text-foreground hover:bg-muted/60"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Folder
                          className={cn(
                            "size-4 shrink-0",
                            !isActive && "text-muted-foreground"
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{sub.name}</span>
                      </span>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums opacity-80">
                        {sub.count.toLocaleString()}
                      </span>
                    </button>
                  )
                })}
                {sidebarTopicSubjects.length === 0 && (
                  <p className="px-2 py-2 text-xs font-medium text-muted-foreground">
                    No folders match.
                  </p>
                )}
              </div>
            </aside>

            <div className="flex min-w-0 flex-col gap-3.5">
              {visibleTopics.map((t) => (
                <article
                  key={t.topicId}
                  className={cn(
                    CONTENT_CARD.root,
                    "flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                  )}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className={cn(CONTENT_CARD.title)}>{t.topicName}</h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                      <span>{t.questionCount} MCQs</span>
                      <span>{t.subjectName}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Badge variant="accent">Topic Guru</Badge>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setRevealedIds([])
                        setRevealAll(false)
                        setLensReader({
                          title: t.topicName,
                          subtitle: `${t.subjectName} Topic Guru`,
                          topicId: t.topicId,
                        })
                      }}
                    >
                      Practice Set
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )
      ) : rootLens === "AUTHORITIES" ? (
        lensesQuery.isLoading ? (
          <div className="flex flex-col gap-3.5">
            <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
            <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
            <Skeleton className="h-28 rounded-[20px] bg-surface-elevated" />
          </div>
        ) : lensesQuery.isError ? (
          <EmptyState
            icon={<Building2 aria-hidden="true" />}
            title={
              lensesQuery.error instanceof ApiError &&
              lensesQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                ? "লাইভ পরীক্ষা চলমান"
                : "কর্তৃপক্ষ তালিকা লোড করা যায়নি"
            }
            description={
              lensesQuery.error instanceof ApiError
                ? lensesQuery.error.message
                : "আবার চেষ্টা করুন।"
            }
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void lensesQuery.refetch()}
              >
                আবার চেষ্টা করুন
              </Button>
            }
          />
        ) : (lensesQuery.data?.authorities ?? []).length === 0 ? (
          <EmptyState
            icon={<Building2 aria-hidden="true" />}
            title="No exam authorities found"
            description="Try clearing your search filter."
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {(lensesQuery.data?.authorities ?? []).map((auth) => (
              <article
                key={auth.authority}
                className={cn(
                  CONTENT_CARD.root,
                  "flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                    <Building2 className="size-5" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
                      {auth.authority}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                        {auth.questionCount} MCQs
                      </span>
                      {auth.sourceNames.slice(0, 3).map((src) => (
                        <Badge key={src} variant="outline">
                          {src}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    setRevealedIds([])
                    setRevealAll(false)
                    setLensReader({
                      title: auth.authority,
                      subtitle: "Authority Job Solution",
                      authority: auth.authority,
                    })
                  }}
                >
                  Practice Set
                </Button>
              </article>
            ))}
          </div>
        )
      ) : (
        <>
          {loadError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription className="text-sm font-bold">
                {loadError}
              </AlertDescription>
            </Alert>
          )}

          {/* Clean 2-column Dashboard v3 layout: Folders Sidebar + Stacked Topic/Folder Cards */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
            <aside
              aria-label="Folders"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-2 p-3.5 sm:p-4 lg:sticky lg:top-6"
              )}
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="font-display text-[15px] font-extrabold text-foreground">
                  Folders
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {categories.length > 0
                    ? `${categories.length} ${categories.length === 1 ? "track" : "tracks"}`
                    : `${filteredRootFolders.length}`}
                </Badge>
              </div>

              <FilterSearchInput
                value={folderSidebarFilter}
                onChange={setFolderSidebarFilter}
                placeholder="Filter folders"
                ariaLabel="Filter folders"
                className="h-9 rounded-xl border-border/70 bg-muted/40 shadow-none"
              />

              <div className="flex flex-col gap-1">
                {categories.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("ALL")}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                        !selectedCategory || selectedCategory === "ALL"
                          ? "border border-primary/25 bg-accent font-extrabold text-accent-text"
                          : "border border-transparent font-bold text-foreground hover:bg-muted/60"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Folder
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">All Folders</span>
                      </span>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums opacity-80">
                        {pagination?.total ?? folders.length}
                      </span>
                    </button>
                    {sidebarCategories.map((cat) => {
                      const isActive =
                        selectedCategory === cat.code ||
                        activeCategory?.id === cat.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat.code)}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                            isActive
                              ? "border border-primary/25 bg-accent font-extrabold text-accent-text"
                              : "border border-transparent font-bold text-foreground hover:bg-muted/60"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <CategoryBrandIcon
                              iconKey={cat.brandIcon}
                              className={cn(
                                "size-4 shrink-0",
                                !isActive && "text-muted-foreground"
                              )}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          {typeof cat.examCount === "number" &&
                            cat.examCount > 0 && (
                              <span className="shrink-0 text-xs font-extrabold tabular-nums opacity-80">
                                {cat.examCount.toLocaleString()}
                              </span>
                            )}
                        </button>
                      )
                    })}
                    {sidebarCategories.length === 0 && (
                      <p className="px-2 py-2 text-xs font-medium text-muted-foreground">
                        No folders match.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {sidebarRootFolders.map((folder) => {
                      const hasPapers = folder.papers.length > 0
                      const readPct = hasPapers
                        ? Math.round(
                            (folder.papers.filter((p) => isPaperChecked(p.id))
                              .length /
                              folder.papers.length) *
                              100
                          )
                        : null
                      return (
                        <Link
                          key={folder.id}
                          href={`/question-bank/${folder.id}`}
                          className="group flex items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-2 text-sm font-bold text-foreground transition-colors hover:bg-accent hover:text-accent-text"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Folder
                              className="size-4 shrink-0 text-muted-foreground group-hover:text-accent-text"
                              aria-hidden="true"
                            />
                            <span className="truncate">{folder.name}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                            {readPct !== null && (
                              <span className="font-bold text-muted-foreground group-hover:text-accent-text">
                                {readPct}%
                              </span>
                            )}
                            <span className="font-extrabold text-muted-foreground group-hover:text-accent-text">
                              {folder.totalQuestions > 0
                                ? folder.totalQuestions.toLocaleString()
                                : folder.paperCount}
                            </span>
                          </span>
                        </Link>
                      )
                    })}
                    {sidebarRootFolders.length === 0 && (
                      <p className="px-2 py-2 text-xs font-medium text-muted-foreground">
                        No folders match.
                      </p>
                    )}
                  </>
                )}
              </div>
            </aside>

            <div className="flex min-w-0 flex-col gap-4">
              {filteredRootFolders.length === 0 ? (
                <EmptyState
                  icon={<Database aria-hidden="true" />}
                  title="No question banks found"
                  description="Try another keyword or clear your active category filter."
                  action={
                    rootChips.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={resetRootFilters}
                      >
                        <FilterX data-icon="inline-start" aria-hidden="true" />
                        Reset Filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div
                  className={cn(
                    "flex flex-col gap-3.5 transition-opacity",
                    fetching && "opacity-60"
                  )}
                >
                  {filteredRootFolders.map((folder) => {
                    const folderCat = categories.find(
                      (c) =>
                        c.id === folder.categoryId || c.code === folder.category
                    )
                    const hasInlinePapers = folder.papers.length > 0
                    const checkedCount = hasInlinePapers
                      ? folder.papers.filter((p) => isPaperChecked(p.id)).length
                      : 0
                    const solvedPct = hasInlinePapers
                      ? Math.round((checkedCount / folder.papers.length) * 100)
                      : 0

                    return (
                      <article
                        key={folder.id}
                        className={cn(
                          CONTENT_CARD.root,
                          "flex min-w-0 flex-col gap-3.5 p-5"
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <h2 className={cn(CONTENT_CARD.title)}>
                              {folder.name}
                            </h2>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-[13px]">
                              {folder.totalQuestions > 0 && (
                                <span>
                                  {folder.totalQuestions.toLocaleString()} MCQs
                                </span>
                              )}
                              {(folder.childFolderCount ?? 0) > 0 && (
                                <span>
                                  {folder.childFolderCount}{" "}
                                  {folder.childFolderCount === 1
                                    ? "folder"
                                    : "folders"}
                                </span>
                              )}
                              <span>
                                {folder.paperCount}{" "}
                                {folder.paperCount === 1 ? "set" : "sets"}
                              </span>
                              {folder.subtitle && (
                                <span className="truncate">
                                  {folder.subtitle}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {folder.categoryName ? (
                              <Badge variant="accent">
                                <CategoryBrandIcon
                                  iconKey={folderCat?.brandIcon}
                                  className="size-3"
                                />
                                {folder.categoryName}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="font-mono">
                                {folder.shortCode}
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3.5">
                          {hasInlinePapers ? (
                            <>
                              <Progress
                                value={solvedPct}
                                label={`${folder.name} progress`}
                                className="min-w-36 flex-1"
                              />
                              <span className="shrink-0 text-xs font-extrabold text-accent-text tabular-nums">
                                {solvedPct}% solved
                              </span>
                            </>
                          ) : (
                            <span className="flex-1 text-xs font-semibold text-muted-foreground">
                              Open folder to view curated sets and start
                              practicing.
                            </span>
                          )}

                          <div className="flex shrink-0 items-center gap-2">
                            {hasInlinePapers && folder.papers.length === 1 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="border-border/70 bg-muted/70 text-foreground hover:bg-muted"
                                onClick={() =>
                                  void openPaperStudy(folder.papers[0]!)
                                }
                              >
                                <BookOpen
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                Read
                              </Button>
                            )}
                            <Button asChild size="sm" className="shrink-0">
                              <Link href={`/question-bank/${folder.id}`}>
                                Practice Set
                              </Link>
                            </Button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}

              <PaginationBar
                pagination={pagination}
                onPageChange={setPage}
                loading={fetching}
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
