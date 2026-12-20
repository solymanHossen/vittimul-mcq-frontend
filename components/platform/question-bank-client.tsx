"use client"

import { Fragment, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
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
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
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
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderOpen,
  Play,
  Search,
  X,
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
}

interface QuestionBankClientProps {
  initialSearch?: string
  folderId?: string
  initialPaperId?: string
}

export function QuestionBankClient({
  folderId,
  initialPaperId,
  initialSearch = "",
}: QuestionBankClientProps) {
  const router = useRouter()
  const {
    categories,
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

  // Study Reader State (inline study mode with full question list & answer toggle)
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(
    initialPaperId ?? null
  )
  const { isBookmarked, toggleBookmark } = useQuestionBookmarks({
    enabled: Boolean(selectedPaperId),
  })
  const [optimisticPaper, setOptimisticPaper] =
    useState<QuestionBankPaper | null>(null)
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [revealAll, setRevealAll] = useState(false)
  const [launchingPaperId, setLaunchingPaperId] = useState<string | null>(null)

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
      }>(
        `/question-bank?paperId=${encodeURIComponent(selectedPaperId!)}`,
        { signal }
      )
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

  const openPaperStudy = (paper: QuestionBankPaper) => {
    setOptimisticPaper(paper)
    setSelectedPaperId(paper.id)
    setActionError("")
    setRevealedIds([])
    setRevealAll(false)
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

  const handleToggleRevealAll = () => {
    if (revealAll) {
      setRevealAll(false)
      setRevealedIds([])
    } else {
      setRevealAll(true)
      setRevealedIds(paperQuestions.map((q) => q.id))
    }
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
        className="flex min-w-0 flex-col gap-3.5"
        role="status"
        aria-label="Loading question bank"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-lg sm:size-11" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-48 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-36 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      </div>
    )
  }

  if (loadError && !folderView && folders.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="destructive" role="alert">
          <AlertDescription className="font-bold">{loadError}</AlertDescription>
        </Alert>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="w-fit rounded-md font-bold"
        >
          <Link href="/question-bank">
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            Back to Question Bank
          </Link>
        </Button>
      </div>
    )
  }

  /* Study Mode: Centered Clean Paper Reader */
  if (activePaper) {
    const isLaunchingActive = launchingPaperId === activePaper.id
    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-3.5 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 shadow-2xs sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="shrink-0 rounded-md"
              aria-label="Back to folder"
              onClick={closePaperStudy}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-bold text-muted-foreground tabular-nums">
              {activePaper.unitCode && (
                <Badge
                  variant="outline"
                  className="rounded-sm border-border bg-muted/45 px-2 py-0.5 text-xs font-extrabold text-foreground"
                >
                  {activePaper.unitCode}
                </Badge>
              )}
              <span>
                {activePaper.year} · {activePaper.durationMin} min ·{" "}
                {paperQuestions.length} Qs
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md px-3 text-xs font-extrabold sm:text-sm"
              onClick={handleToggleRevealAll}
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
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-md px-3.5 text-xs font-extrabold sm:text-sm"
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
          </div>
        </div>

        <h1 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
          {activePaper.title}
        </h1>

        {loadError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="font-bold">
              {loadError}
            </AlertDescription>
          </Alert>
        )}

        {loadingPaper ? (
          <div className="flex flex-col gap-3" role="status">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton
                key={i}
                className="h-40 w-full rounded-lg bg-surface-elevated shadow-2xs"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {paperQuestions.map((q, index) => {
              const revealed = revealedIds.includes(q.id)
              return (
                <article
                  key={q.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs sm:p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-sm border border-primary/20 bg-accent px-2 text-xs font-extrabold text-accent-text tabular-nums">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {q.topicName && (
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/45 px-2 py-0.5 text-xs font-bold text-muted-foreground"
                        >
                          {q.topicName}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AddToDeckButton questionId={q.id} />
                      <FavoriteQuestionButton
                        saved={isBookmarked(q.id)}
                        onToggle={() => toggleBookmark(q.id)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="h-8 rounded-md px-2.5 text-xs font-bold text-foreground"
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

                  <p className="text-base leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground sm:text-lg">
                    {q.statement}
                  </p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isCorrectShown = revealed && opt.isCorrect
                      return (
                        <div
                          key={opt.optionKey}
                          className={cn(
                            "flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-sm sm:text-base",
                            isCorrectShown
                              ? "border-success/45 bg-success-subtle font-bold text-success"
                              : "border-border bg-muted/35 font-medium text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-sm text-xs font-extrabold",
                              isCorrectShown
                                ? "bg-success text-success-subtle"
                                : "border border-border bg-surface-elevated text-foreground"
                            )}
                          >
                            {opt.optionKey}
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
                    <div className="rounded-md border border-primary/20 bg-accent/45 p-3.5 text-sm leading-relaxed text-pretty wrap-anywhere text-foreground">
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

    return (
      <div className="flex min-w-0 flex-col gap-3.5">
        {loadError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="font-bold">
              {loadError}
            </AlertDescription>
          </Alert>
        )}

        {/* Breadcrumb trail when nested */}
        {folderView.breadcrumbs.length > 0 && (
          <nav
            aria-label="Question bank breadcrumb"
            className="flex flex-wrap items-center gap-1 text-xs font-bold text-muted-foreground"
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

        {/* Compact Folder Header + Filter Input */}
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              asChild
              variant="outline"
              size="icon-sm"
              className="shrink-0 rounded-md"
              aria-label="Go back"
            >
              <Link href={backHref}>
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs">
              <FolderOpen
                className="size-5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                {folderView.folder.name}
              </h1>
              <p className="mt-0.5 text-xs font-bold text-muted-foreground tabular-nums">
                {folderView.childFolders.length > 0 &&
                  `${folderView.childFolders.length} folders · `}
                {folderView.papers.length}{" "}
                {folderView.papers.length === 1 ? "test set" : "test sets"}
              </p>
            </div>
          </div>

          <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:w-72">
            <InputGroupAddon align="inline-start" className="pl-3">
              <Search className="text-muted-foreground" aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
              placeholder="Filter sets or folders..."
              aria-label="Filter items"
              className="h-full text-sm font-semibold"
            />
            {itemFilter && (
              <InputGroupAddon align="inline-end" className="pr-1">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear filter"
                  onClick={() => setItemFilter("")}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </header>

        {/* Nested Sub-Folders Section */}
        {filteredChildFolders.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
              Folders
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredChildFolders.map((child) => (
                <Link
                  key={child.id}
                  href={`/question-bank/${child.id}`}
                  className="group flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                      <FolderOpen
                        className="size-4.5"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </span>
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/45 px-2 py-0.5 font-mono text-xs font-extrabold text-muted-foreground"
                    >
                      {child.shortCode}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <h3 className="font-display text-base leading-snug font-extrabold tracking-tight text-foreground">
                      {child.name}
                    </h3>
                    <div className="flex items-center justify-between text-xs font-bold text-muted-foreground tabular-nums">
                      <span>
                        {child.paperCount}{" "}
                        {child.paperCount === 1 ? "set" : "sets"}
                      </span>
                      <ArrowRight
                        className="size-4 text-muted-foreground transition-colors duration-150 group-hover:text-accent-text"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Practice Exam / Test Sets Grid */}
        {filteredPapers.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
              Test Sets
            </h2>

            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                return (
                  <div
                    key={paper.id}
                    className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 sm:p-4"
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <FileText
                            className="size-4.5"
                            strokeWidth={2.2}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-muted-foreground tabular-nums">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {paper.durationMin} min
                        </span>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <h3 className="font-display text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                          {paper.title}
                        </h3>
                        {paper.subtitle && (
                          <p className="line-clamp-1 text-xs font-semibold text-muted-foreground">
                            {paper.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/45 px-2 py-0.5 text-xs font-extrabold text-foreground"
                        >
                          {paper.questionCount} Questions
                        </Badge>
                        {paper.year && (
                          <Badge
                            variant="outline"
                            className="rounded-sm border-border bg-background px-2 py-0.5 text-xs font-bold text-muted-foreground"
                          >
                            {paper.year}
                          </Badge>
                        )}
                        {paper.unitCode && (
                          <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                            {paper.unitCode}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto flex items-center gap-2 pt-0.5">
                      {paper.examId ? (
                        <Button
                          asChild
                          size="sm"
                          className="h-9 flex-1 rounded-md text-xs font-extrabold sm:text-sm"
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
                          className="h-9 flex-1 rounded-md text-xs font-extrabold sm:text-sm"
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
                        className="h-9 rounded-md px-3.5 text-xs font-bold sm:text-sm"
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
                )
              })}
            </div>
          </section>
        )}

        {filteredChildFolders.length === 0 && filteredPapers.length === 0 && (
          <EmptyState
            icon={<FileText aria-hidden="true" />}
            title="No matching items found"
            description="Try another keyword or return to the parent folder."
            action={
              itemFilter ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-md font-bold"
                  onClick={() => setItemFilter("")}
                >
                  Clear Filter
                </Button>
              ) : (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="rounded-md font-bold"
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
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs sm:size-11">
            <Database
              className="size-5"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                Question Bank
              </h1>
              <Badge className="rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text tabular-nums">
                {pagination?.total ?? filteredRootFolders.length}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground sm:text-sm">
              Structured past-year exam sets, study mode solutions, and instant
              mock launch.
            </p>
          </div>
        </div>

        <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:w-80">
          <InputGroupAddon align="inline-start" className="pl-3">
            <Search className="text-muted-foreground" aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question banks..."
            aria-label="Search question banks"
            className="h-full text-sm font-semibold"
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

      {loadError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="font-bold">{loadError}</AlertDescription>
        </Alert>
      )}

      {categories.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter question banks by category"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === "ALL"}
            onClick={() => setSelectedCategory("ALL")}
            className={cn(
              "inline-flex h-9 items-center rounded-md border px-3 text-xs font-extrabold transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm",
              selectedCategory === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
            )}
          >
            All
          </button>
          {categories.map((cat) => {
            const isSelected =
              selectedCategory === cat.id || selectedCategory === cat.code
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(cat.code)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-extrabold transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-sm",
                    isSelected
                      ? "bg-primary-foreground/15 text-primary-foreground"
                      : "bg-accent text-accent-text"
                  )}
                >
                  <CategoryBrandIcon
                    iconKey={cat.brandIcon}
                    className="size-3.5"
                  />
                </span>
                {cat.name}
              </button>
            )
          })}
        </div>
      )}

      {filteredRootFolders.length === 0 ? (
        <EmptyState
          icon={<Database aria-hidden="true" />}
          title="No question banks found"
          description="Try another keyword or category."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-md font-bold"
              onClick={() => {
                setSearch("")
                setSelectedCategory("ALL")
              }}
            >
              Reset
            </Button>
          }
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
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
                className="group flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-4"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                      <Folder
                        className="size-4.5"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </span>
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/45 px-2 py-0.5 font-mono text-xs font-extrabold text-muted-foreground"
                    >
                      {folder.shortCode}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <h2 className="font-display text-base leading-snug font-extrabold tracking-tight text-foreground sm:text-lg">
                      {folder.name}
                    </h2>
                    {folder.categoryName && (
                      <Badge className="w-fit gap-1.5 rounded-sm border border-primary/20 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
                        <CategoryBrandIcon
                          iconKey={folderCat?.brandIcon}
                          className="size-3"
                        />
                        {folder.categoryName}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground tabular-nums">
                  <span>
                    {(folder.childFolderCount ?? 0) > 0
                      ? `${folder.childFolderCount} folders · `
                      : ""}
                    {folder.paperCount}{" "}
                    {folder.paperCount === 1 ? "set" : "sets"}
                  </span>
                  <ArrowRight
                    className="size-4 text-muted-foreground transition-colors duration-150 group-hover:text-accent-text"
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
    </div>
  )
}
