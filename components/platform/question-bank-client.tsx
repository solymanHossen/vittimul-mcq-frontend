"use client"

import { Fragment, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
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
import { isSavedOffline, removeOfflinePack, saveOfflinePack } from "@/lib/offline-cache"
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
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import type {
  QuestionBankBreadcrumb,
  QuestionBankFolder,
  QuestionBankFolderView,
  QuestionBankPaper,
  QuestionOption,
} from "@/types/domain"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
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
import type { QuestionCrowdStats } from "@/types/domain"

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
  const [sectionFilter, setSectionFilter] =
    useState<FolderSectionFilter>("ALL")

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
    if (paperId in checkedPaperOverrides) return Boolean(checkedPaperOverrides[paperId])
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

  const folders = vaultQuery.data?.folders ?? []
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

  const categorySegmentOptions: FilterSegmentOption[] = useMemo(
    () => [
      {
        value: "ALL",
        label: "All",
      },
      ...categories.map((cat) => ({
        value: cat.code,
        label: cat.name,
        icon: (
          <CategoryBrandIcon iconKey={cat.brandIcon} className="size-3.5" />
        ),
      })),
    ],
    [categories]
  )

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
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Skeleton className="h-11 w-80 rounded-lg" />
          <Skeleton className="h-11 w-full rounded-md xl:max-w-md" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-48 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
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
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-10 w-fit rounded-md px-4 text-sm font-extrabold"
        >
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
        <header className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:flex-row sm:items-center sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="mt-0.5 shrink-0 rounded-md"
              aria-label="Back to folder"
              onClick={() => {
                closePaperStudy()
                setLensReader(null)
                setSelectedAudioIds([])
              }}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="font-display text-2xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-3xl">
                {readerTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
                {activePaper?.unitCode && (
                  <Badge className="rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text sm:text-sm">
                    {activePaper.unitCode}
                  </Badge>
                )}
                <span>
                  {activePaper
                    ? `${activePaper.year} · ${activePaper.durationMin} min · ${readerQuestions.length} MCQs`
                    : `${lensReader?.subtitle ?? ""} · ${readerQuestions.length} MCQs`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                className="h-10 rounded-md px-3 text-xs font-extrabold text-accent-text"
              >
                <Volume2 data-icon="inline-start" aria-hidden="true" />
                Play ({selectedAudioIds.length})
              </Button>
            )}
            {activePaper && offlineKey && (
              <Button
                type="button"
                variant={paperOfflineSaved ? "secondary" : "outline"}
                size="sm"
                onClick={() => {
                  if (paperOfflineSaved) {
                    removeOfflinePack(offlineKey)
                    toast.success("অফলাইন সেভ থেকে সরানো হয়েছে।")
                  } else {
                    const ok = saveOfflinePack({
                      id: offlineKey,
                      kind: "PAPER",
                      title: activePaper.title,
                      subtitle: `${activePaper.year} · ${readerQuestions.length} MCQs`,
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
                className="h-10 rounded-md px-3 text-xs font-extrabold"
              >
                <CloudDownload data-icon="inline-start" aria-hidden="true" />
                {paperOfflineSaved ? "Offline ✓" : "Save Offline"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-md px-3.5 text-sm font-extrabold"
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
                className="h-10 rounded-md px-4 text-sm font-extrabold"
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
                className="h-48 w-full rounded-lg bg-surface-elevated shadow-2xs"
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
                    "flex flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6",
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
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-sm border border-primary/20 bg-accent px-2.5 text-sm font-extrabold text-accent-text tabular-nums">
                        {formatQuestionNumber(
                          index + 1,
                          optionLabelStyle,
                          q.statement
                        )}
                      </span>
                      {q.topicName && (
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/45 px-2.5 py-0.5 text-xs font-extrabold text-muted-foreground sm:text-sm"
                        >
                          {q.topicName}
                        </Badge>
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
                        className="ml-1 h-9 rounded-md px-3 text-sm font-extrabold text-foreground"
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
                      "font-display font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground",
                      readingFontScale === "LG"
                        ? "text-xl sm:text-2xl leading-relaxed"
                        : readingFontScale === "SM"
                          ? "text-base sm:text-lg leading-relaxed"
                          : "text-lg sm:text-xl leading-relaxed"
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
                            "flex items-center gap-3 rounded-md border px-4 py-3 text-sm sm:text-base",
                            isCorrectShown
                              ? "border-success/45 bg-success-subtle font-extrabold text-success"
                              : "border-border bg-muted/35 font-semibold text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-sm text-sm font-extrabold",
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
                              className="size-5 shrink-0 text-success"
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
                        "rounded-md border border-primary/20 bg-accent/45 p-4 text-pretty wrap-anywhere text-foreground",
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
    const showFolders = sectionFilter !== "PAPERS" && filteredChildFolders.length > 0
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

    return (
      <div className="flex w-full min-w-0 flex-col gap-5">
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

        {/* Breadcrumb trail when nested */}
        {folderView.breadcrumbs.length > 0 && (
          <nav
            aria-label="Question bank breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-muted-foreground"
          >
            <Link
              href="/question-bank"
              className="rounded-sm px-1.5 py-0.5 transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              Question Bank
            </Link>
            {folderView.breadcrumbs.map((crumb, index) => {
              const isLast = index === folderView.breadcrumbs.length - 1
              return (
                <Fragment key={crumb.id}>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {isLast ? (
                    <span className="truncate px-1 py-0.5 font-extrabold text-foreground">
                      {crumb.name}
                    </span>
                  ) : (
                    <Link
                      href={`/question-bank/${crumb.id}`}
                      className="truncate rounded-sm px-1.5 py-0.5 transition-colors hover:bg-muted/60 hover:text-foreground"
                    >
                      {crumb.name}
                    </Link>
                  )}
                </Fragment>
              )
            })}
          </nav>
        )}

        {/* Drill-down Folder Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              asChild
              variant="outline"
              size="icon"
              className="shrink-0 rounded-md"
              aria-label="Go back"
            >
              <Link href={backHref}>
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs">
              <FolderOpen
                className="size-5.5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
                {folderView.folder.name}
              </h1>
              <p className="mt-0.5 text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
                {folderView.childFolders.length > 0 &&
                  `${folderView.childFolders.length} folders · `}
                {folderView.papers.length}{" "}
                {folderView.papers.length === 1 ? "test set" : "test sets"}
              </p>
            </div>
          </div>
        </header>

        {/* Folder Filter Toolbar */}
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
            />
          </div>
        </FilterToolbar>

        {/* Nested Sub-Folders Section */}
        {showFolders && (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              Folders
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredChildFolders.map((child) => (
                <Link
                  key={child.id}
                  href={`/question-bank/${child.id}`}
                  className="group flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex w-full items-center justify-between gap-3">
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                        <FolderOpen
                          className="size-6"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </span>
                      <Badge
                        variant="outline"
                        className="rounded-sm border-border bg-muted/45 px-2.5 py-0.5 font-mono text-xs font-extrabold text-muted-foreground sm:text-sm"
                      >
                        {child.shortCode}
                      </Badge>
                    </div>

                    <h3 className="line-clamp-2 font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                      {child.name}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-border/75 pt-4 text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
                    <span>
                      <strong className="font-extrabold text-foreground">
                        {child.paperCount}
                      </strong>{" "}
                      {child.paperCount === 1 ? "set" : "sets"}
                    </span>
                    <ArrowRight
                      className="size-5 text-muted-foreground transition-colors duration-150 group-hover:text-accent-text"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Practice Exam / Test Sets Grid */}
        {showPapers && (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              Test Sets
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                return (
                  <article
                    key={paper.id}
                    className="flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-xs sm:p-6"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex w-full items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          {paper.unitCode ? (
                            <Badge className="rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text sm:text-sm">
                              {paper.unitCode}
                            </Badge>
                          ) : (
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                              <FileText
                                className="size-5"
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            </span>
                          )}
                          {paper.year && (
                            <span className="text-sm font-extrabold text-muted-foreground tabular-nums sm:text-base">
                              {paper.year}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void markPaperChecked(
                                paper.id,
                                !isPaperChecked(paper.id)
                              )
                            }
                            className={cn(
                              "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-extrabold transition-colors",
                              isPaperChecked(paper.id)
                                ? "border-primary/30 bg-accent text-accent-text"
                                : "border-border bg-muted/45 text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {isPaperChecked(paper.id) ? "✓ Checked" : "Unchecked"}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <h3 className="line-clamp-2 font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                          {paper.title}
                        </h3>
                        {paper.subtitle && (
                          <p className="line-clamp-1 text-sm font-semibold text-muted-foreground sm:text-base">
                            {paper.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto flex flex-col gap-4">
                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border/75 pt-4 text-sm tabular-nums sm:text-base">
                        <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                          <FileText
                            className="size-4 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-extrabold text-foreground">
                              {paper.questionCount}
                            </strong>{" "}
                            MCQs
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                          <Clock
                            className="size-4 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-extrabold text-foreground">
                              {paper.durationMin}
                            </strong>{" "}
                            min
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {paper.examId ? (
                          <Button
                            asChild
                            size="sm"
                            className="h-11 flex-1 rounded-md text-sm font-extrabold sm:text-base"
                          >
                            <Link href={`/exams/${paper.examId}`}>
                              <Play
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Start Exam
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            className="h-11 flex-1 rounded-md text-sm font-extrabold sm:text-base"
                            disabled={isLaunching}
                            onClick={() => void handleStartPaperExam(paper)}
                          >
                            {isLaunching ? (
                              <Spinner data-icon="inline-start" />
                            ) : (
                              <Play
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {isLaunching ? "Preparing..." : "Start Exam"}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-11 rounded-md px-4 text-sm font-extrabold sm:text-base"
                          title="Read questions in study mode"
                          onClick={() => void openPaperStudy(paper)}
                        >
                          <BookOpen
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Study
                        </Button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        {!showFolders && !showPapers && (
          <EmptyState
            icon={<FileText aria-hidden="true" />}
            title="No matching items found"
            description="Try another keyword or return to the parent folder."
            action={
              folderChips.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
                  onClick={() => {
                    setItemFilter("")
                    setSectionFilter("ALL")
                  }}
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Reset Filters
                </Button>
              ) : (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
                >
                  <Link href={backHref}>Back</Link>
                </Button>
              )
            }
          />
        )}
      </div>
    )
  }

  /* Root Vault Grid (/question-bank) */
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
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Question Bank</h1>

      {/* Multi-Lens Job Solution Switcher: By Exam | Topic Guru | Authority/Faculty */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterSegmentGroup
          value={rootLens}
          onValueChange={(v) => setRootLens(v as RootBankLens)}
          options={[
            {
              value: "EXAMS",
              label: "By Exam (Job Solution)",
              icon: <Folder className="size-3.5" aria-hidden="true" />,
            },
            {
              value: "TOPICS",
              label: "By Topic (Topic Guru)",
              icon: <Layers className="size-3.5" aria-hidden="true" />,
            },
            {
              value: "AUTHORITIES",
              label: "By Authority / Faculty",
              icon: <Building2 className="size-3.5" aria-hidden="true" />,
            },
          ]}
          ariaLabel="Switch question bank browsing lens"
        />
      </div>

      <FilterToolbar
        aria-label="Filter question banks"
        chips={rootLens === "EXAMS" ? rootChips : []}
        onResetAll={resetRootFilters}
      >
        {rootLens === "EXAMS" && categories.length > 0 ? (
          <FilterSegmentGroup
            value={selectedCategory || "ALL"}
            onValueChange={setSelectedCategory}
            options={categorySegmentOptions}
            ariaLabel="Filter question banks by category"
          />
        ) : (
          <div className="hidden xl:block" />
        )}

        <div className="flex flex-1 xl:max-w-md xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search question banks, topics, or authorities..."
            ariaLabel="Search question banks"
          />
        </div>
      </FilterToolbar>

      {rootLens === "TOPICS" ? (
        lensesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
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
                className="rounded-md font-bold"
              >
                আবার চেষ্টা করুন
              </Button>
            }
          />
        ) : (lensesQuery.data?.topics ?? []).length === 0 ? (
          <EmptyState
            icon={<Layers aria-hidden="true" />}
            title="No topics found"
            description="Try a different search keyword."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(lensesQuery.data?.topics ?? []).map((t) => (
              <button
                key={t.topicId}
                type="button"
                onClick={() => {
                  setRevealedIds([])
                  setRevealAll(false)
                  setLensReader({
                    title: t.topicName,
                    subtitle: `${t.subjectName} · Topic Guru`,
                    topicId: t.topicId,
                  })
                }}
                className="group flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-elevated p-5 text-left shadow-2xs transition-colors hover:border-primary/40 hover:bg-muted/35"
              >
                <div className="flex flex-col gap-1.5">
                  <Badge
                    variant="accent"
                    className="w-fit rounded-sm text-xs font-extrabold"
                  >
                    {t.subjectName}
                  </Badge>
                  <h2 className="font-display text-lg font-extrabold text-foreground">
                    {t.topicName}
                  </h2>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-3 text-sm font-bold text-muted-foreground tabular-nums">
                  <span>{t.questionCount} MCQs</span>
                  <ArrowRight
                    className="size-4 transition-colors group-hover:text-accent-text"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ))}
          </div>
        )
      ) : rootLens === "AUTHORITIES" ? (
        lensesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-36 rounded-xl" />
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
                className="rounded-md font-bold"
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(lensesQuery.data?.authorities ?? []).map((auth) => (
              <button
                key={auth.authority}
                type="button"
                onClick={() => {
                  setRevealedIds([])
                  setRevealAll(false)
                  setLensReader({
                    title: auth.authority,
                    subtitle: "Authority / Faculty Job Solution",
                    authority: auth.authority,
                  })
                }}
                className="group flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-elevated p-5 text-left shadow-2xs transition-colors hover:border-primary/40 hover:bg-muted/35"
              >
                <div className="flex flex-col gap-2">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-text">
                    <Building2 className="size-5" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-lg font-extrabold text-foreground">
                    {auth.authority}
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {auth.sourceNames.slice(0, 3).map((src) => (
                      <Badge
                        key={src}
                        variant="outline"
                        className="rounded-sm text-[11px] font-semibold"
                      >
                        {src}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-3 text-sm font-bold text-muted-foreground tabular-nums">
                  <span>{auth.questionCount} MCQs</span>
                  <ArrowRight
                    className="size-4 transition-colors group-hover:text-accent-text"
                    aria-hidden="true"
                  />
                </div>
              </button>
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
                className="h-10 rounded-md px-4 text-sm font-extrabold"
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
            "grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            fetching && "opacity-60"
          )}
        >
          {filteredRootFolders.map((folder) => {
            const folderCat = categories.find(
              (c) => c.id === folder.categoryId || c.code === folder.category
            )
            return (
              <Link
                key={folder.id}
                href={`/question-bank/${folder.id}`}
                className="group flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 text-left shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                      <Folder
                        className="size-6"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </span>
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/45 px-2.5 py-0.5 font-mono text-xs font-extrabold text-muted-foreground sm:text-sm"
                    >
                      {folder.shortCode}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-2">
                    <h2 className="line-clamp-2 font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                      {folder.name}
                    </h2>
                    {folder.categoryName && (
                      <Badge className="w-fit gap-1.5 rounded-sm border border-primary/20 bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-text sm:text-sm">
                        <CategoryBrandIcon
                          iconKey={folderCat?.brandIcon}
                          className="size-3.5"
                        />
                        {folder.categoryName}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-border/75 pt-4 text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
                  <span>
                    {(folder.childFolderCount ?? 0) > 0
                      ? `${folder.childFolderCount} folders · `
                      : ""}
                    <strong className="font-extrabold text-foreground">
                      {folder.paperCount}
                    </strong>{" "}
                    {folder.paperCount === 1 ? "set" : "sets"}
                  </span>
                  <ArrowRight
                    className="size-5 text-muted-foreground transition-colors duration-150 group-hover:text-accent-text"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <PaginationBar
        pagination={pagination}
        onPageChange={setPage}
        loading={fetching}
      />
      </>
      )}
    </div>
  )
}
