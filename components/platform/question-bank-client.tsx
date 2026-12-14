"use client"

import { Fragment, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import api, { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Input } from "@/components/ui/input"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import type {
  ExamCategory,
  QuestionBankBreadcrumb,
  QuestionBankFolder,
  QuestionBankFolderView,
  QuestionBankPaper,
  QuestionOption,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { PageHeader } from "@/components/ui/page-header"
import { SearchInput } from "@/components/ui/search-input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  Database,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderOpen,
  HelpCircle,
  Home,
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
    selectedCode: globalCategoryCode,
    activeCategory: globalActiveCategory,
    setSelectedCode: setGlobalCategoryCode,
  } = useWorkspaceCategory()
  const [folders, setFolders] = useState<QuestionBankFolder[]>([])
  const [categories, setCategories] = useState<ExamCategory[]>([])
  const selectedCategory = globalCategoryCode
  const setSelectedCategory = (val: string) => {
    const matched = categories.find(
      (c) => c.id === val || c.code === val || c.name === val
    )
    setGlobalCategoryCode(matched ? matched.code : val)
  }
  const [folderView, setFolderView] = useState<QuestionBankFolderView | null>(
    null
  )
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [search, setSearch] = useState(initialSearch)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [itemFilter, setItemFilter] = useState("")

  // Study Reader State (inline study mode with full question list & answer toggle)
  const [activePaper, setActivePaper] = useState<QuestionBankPaper | null>(null)
  const [paperBreadcrumbs, setPaperBreadcrumbs] = useState<
    QuestionBankBreadcrumb[]
  >([])
  const [paperQuestions, setPaperQuestions] = useState<PaperQuestionItem[]>([])
  const [loadingPaper, setLoadingPaper] = useState(false)
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [revealAll, setRevealAll] = useState(false)
  const [launchingPaperId, setLaunchingPaperId] = useState<string | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, selectedCategory, folderId])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        if (!folders.length && !folderView) setLoading(true)
        setFetching(true)
        setLoadError("")
        if (folderId) {
          const params = new URLSearchParams({ folderId })
          if (debouncedSearch) params.set("q", debouncedSearch)
          const res = await api.get<{
            folders: QuestionBankFolder[]
            folderView?: QuestionBankFolderView
          }>(`/question-bank?${params.toString()}`, {
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          setFolderView(res.data.folderView ?? null)
          setFolders(res.data.folders ?? [])
          setPagination(null)
        } else {
          const params = new URLSearchParams({
            page: String(page),
            pageSize: "12",
          })
          if (debouncedSearch) params.set("q", debouncedSearch)
          if (selectedCategory && selectedCategory !== "ALL") {
            params.set("category", selectedCategory)
          }
          const [res, catRes] = await Promise.all([
            api.get<{
              folders: QuestionBankFolder[]
              pagination?: PaginationMeta
            }>(`/question-bank?${params.toString()}`, {
              signal: controller.signal,
            }),
            categories.length === 0
              ? api.get<{ categories: ExamCategory[] }>("/categories", {
                  signal: controller.signal,
                })
              : Promise.resolve(null),
          ])
          if (controller.signal.aborted) return
          setFolderView(null)
          setFolders(res.data.folders ?? [])
          setPagination(res.data.pagination ?? null)
          if (catRes) setCategories(catRes.data.categories ?? [])
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Failed to load question bank. Please refresh."
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          setFetching(false)
        }
      }
    }
    void load()
    return () => {
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderId, debouncedSearch, selectedCategory, page])

  // Support deep-link ?paper=<paperId> for study mode
  useEffect(() => {
    if (!initialPaperId) return
    let active = true
    async function loadInitialPaper() {
      setLoadingPaper(true)
      setLoadError("")
      setRevealedIds([])
      setRevealAll(false)
      try {
        const res = await api.get<{
          paper: QuestionBankPaper
          breadcrumbs?: QuestionBankBreadcrumb[]
          questions: PaperQuestionItem[]
        }>(`/question-bank?paperId=${encodeURIComponent(initialPaperId!)}`)
        if (!active) return
        setActivePaper(res.data.paper)
        setPaperBreadcrumbs(res.data.breadcrumbs ?? [])
        setPaperQuestions(res.data.questions ?? [])
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Failed to load paper questions."
          )
        }
      } finally {
        if (active) setLoadingPaper(false)
      }
    }
    void loadInitialPaper()
    return () => {
      active = false
    }
  }, [initialPaperId])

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

  const openPaperStudy = async (paper: QuestionBankPaper) => {
    setActivePaper(paper)
    setLoadingPaper(true)
    setLoadError("")
    setRevealedIds([])
    setRevealAll(false)
    try {
      const res = await api.get<{
        paper: QuestionBankPaper
        breadcrumbs?: QuestionBankBreadcrumb[]
        questions: PaperQuestionItem[]
      }>(`/question-bank?paperId=${encodeURIComponent(paper.id)}`)
      setActivePaper(res.data.paper)
      setPaperBreadcrumbs(res.data.breadcrumbs ?? folderView?.breadcrumbs ?? [])
      setPaperQuestions(res.data.questions ?? [])
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "Failed to load paper questions."
      )
    } finally {
      setLoadingPaper(false)
    }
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
      <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
        <Skeleton className="h-10 w-72 rounded-full" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    )
  }

  if (loadError && !folderView && folders.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive" role="alert">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/question-bank">
            <ArrowLeft className="size-4" />
            Back to Question Bank
          </Link>
        </Button>
      </div>
    )
  }

  /* Study Mode: Centered Clean Paper Reader */
  if (activePaper) {
    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 rounded-full bg-card shadow-sm transition-all hover:-translate-x-0.5 hover:bg-card hover:shadow-md"
              aria-label="Back to folder"
              onClick={() => setActivePaper(null)}
            >
              <ArrowLeft className="size-4.5" strokeWidth={1.9} />
            </Button>
            <span className="truncate text-sm font-medium text-muted-foreground">
              {activePaper.unitCode} · {activePaper.year} ·{" "}
              {activePaper.durationMin} min · {paperQuestions.length} Qs
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10 rounded-full bg-card px-4 text-sm font-medium shadow-sm hover:bg-secondary"
              onClick={handleToggleRevealAll}
            >
              {revealAll ? (
                <>
                  <EyeOff className="size-4" />
                  Hide Answers
                </>
              ) : (
                <>
                  <Eye className="size-4" />
                  Show All
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-full px-5 text-sm font-medium shadow-sm"
              disabled={launchingPaperId === activePaper.id}
              onClick={() => void handleStartPaperExam(activePaper)}
            >
              <Play className="size-3.5 fill-current" />
              {launchingPaperId === activePaper.id
                ? "Starting..."
                : "Start Exam"}
            </Button>
          </div>
        </div>

        <h1 className="px-1 text-2xl leading-snug font-semibold tracking-tight text-foreground sm:text-3xl">
          {activePaper.title}
        </h1>

        {loadingPaper ? (
          <div className="flex flex-col gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-3xl" />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {paperQuestions.map((q, index) => {
              const revealed = revealedIds.includes(q.id)
              return (
                <article
                  key={q.id}
                  className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/12 px-2.5 text-xs font-semibold text-primary tabular-nums">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {q.topicName && (
                        <span className="rounded-full bg-secondary/75 px-3 py-0.5 text-xs font-medium text-muted-foreground">
                          {q.topicName}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 rounded-full px-3 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                      onClick={() => toggleReveal(q.id)}
                    >
                      {revealed ? (
                        <>
                          <EyeOff className="size-3.5" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="size-3.5" />
                          Answer
                        </>
                      )}
                    </Button>
                  </div>

                  <p className="study-copy text-lg leading-relaxed font-medium text-foreground sm:text-[20px]">
                    {q.statement}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    {q.options.map((opt) => (
                      <div
                        key={opt.optionKey}
                        className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] sm:text-base ${
                          revealed && opt.isCorrect
                            ? "bg-success-subtle font-semibold text-success ring-2 ring-success/40"
                            : "bg-secondary/55 text-foreground"
                        }`}
                      >
                        <span
                          className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            revealed && opt.isCorrect
                              ? "bg-success text-white"
                              : "bg-card text-foreground shadow-xs"
                          }`}
                        >
                          {opt.optionKey}
                        </span>
                        <span className="study-copy leading-snug">
                          {opt.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {revealed && q.explanation && (
                    <div className="study-copy rounded-2xl bg-secondary/50 p-4 text-[15px] text-foreground/85">
                      <span className="font-semibold text-foreground">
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
      <div className="flex min-w-0 flex-col gap-6">
        {loadError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}

        {/* Clean Folder Header + Floating Search */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3.5">
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 rounded-full bg-card shadow-sm transition-all hover:-translate-x-0.5 hover:bg-card hover:shadow-md"
              aria-label="Go back"
            >
              <Link href={backHref}>
                <ArrowLeft className="size-4.5" strokeWidth={1.9} />
              </Link>
            </Button>
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {folderView.folder.name}
            </h1>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
              placeholder="Filter sets or folders..."
              aria-label="Filter items"
              className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm transition-shadow focus-visible:shadow-md"
            />
            {itemFilter && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setItemFilter("")}
                className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Nested Sub-Folders Section */}
        {filteredChildFolders.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Folders
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredChildFolders.map((child) => (
                <Link
                  key={child.id}
                  href={`/question-bank/${child.id}`}
                  className="group flex min-w-0 flex-col justify-between gap-5 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary transition-all duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
                      <FolderOpen className="size-5.5" strokeWidth={1.85} />
                    </span>
                    <span className="rounded-full bg-secondary/80 px-3 py-1 font-mono text-xs font-semibold text-muted-foreground">
                      {child.shortCode}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                      {child.name}
                    </h3>
                    <div className="flex items-center justify-between pt-1 text-sm text-muted-foreground">
                      <span>
                        {child.paperCount}{" "}
                        {child.paperCount === 1 ? "set" : "sets"}
                      </span>
                      <ArrowRight
                        className="size-4.5 text-muted-foreground/70 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-primary"
                        strokeWidth={1.9}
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
          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Test Sets
            </h2>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                return (
                  <div
                    key={paper.id}
                    className="group flex min-w-0 flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg"
                  >
                    <div className="flex flex-col gap-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/12 text-primary transition-transform duration-300 group-hover:scale-105">
                          <FileText className="size-5" strokeWidth={1.85} />
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground tabular-nums">
                          <Clock className="size-4" />
                          {paper.durationMin} min
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                          {paper.title}
                        </h3>
                        {paper.subtitle && (
                          <p className="mt-1 line-clamp-1 text-[15px] text-muted-foreground">
                            {paper.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground tabular-nums">
                        <span className="rounded-full bg-secondary/75 px-3 py-1">
                          {paper.questionCount} Questions
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {paper.examId ? (
                        <Button
                          asChild
                          className="h-11 flex-1 rounded-full text-[15px] font-medium shadow-xs"
                        >
                          <Link href={`/exams/${paper.examId}`}>
                            <Play className="size-3.5 fill-current" />
                            Start Exam
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          className="h-11 flex-1 rounded-full text-[15px] font-medium shadow-xs"
                          disabled={isLaunching}
                          onClick={() => void handleStartPaperExam(paper)}
                        >
                          <Play className="size-3.5 fill-current" />
                          {isLaunching ? "Preparing..." : "Start Exam"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-11 rounded-full px-5 text-[15px] font-medium"
                        title="Read questions in study mode"
                        onClick={() => void openPaperStudy(paper)}
                      >
                        <BookOpen className="size-4" />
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
            icon={<FileText className="size-6" />}
            title="No matching items found"
            description="Try another keyword or return to the parent folder."
            action={
              itemFilter ? (
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => setItemFilter("")}
                >
                  Clear Filter
                </Button>
              ) : (
                <Button asChild variant="outline" className="rounded-full">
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
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Question Bank
          </h1>
          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-card px-2.5 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
            {pagination?.total ?? filteredRootFolders.length}
          </span>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question banks..."
            aria-label="Search question banks"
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

      {loadError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}

      {categories.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter question banks by category"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === "ALL"}
            onClick={() => setSelectedCategory("ALL")}
            className={cn(
              "h-10 rounded-full px-5 text-sm font-medium shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
              selectedCategory === "ALL"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card text-foreground"
            )}
          >
            All
          </button>
          {categories.map((cat) => {
            const isSelected =
              selectedCategory === cat.id || selectedCategory === cat.code
            const swatch = normalizeHexColor(
              cat.brandColor,
              DEFAULT_BRAND_COLOR
            )
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(cat.code)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full pr-4.5 pl-2.5 text-sm font-medium shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-card text-foreground"
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex size-5.5 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(255,255,255,0.22)"
                      : `${swatch}18`,
                    color: isSelected ? "#ffffff" : swatch,
                  }}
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
          icon={<Database className="size-6" />}
          title="No question banks found"
          description="Try another keyword or category."
          action={
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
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
            "grid grid-cols-1 gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
            fetching && "opacity-60"
          )}
        >
          {filteredRootFolders.map((folder) => {
            const folderCat = categories.find(
              (c) => c.id === folder.categoryId || c.code === folder.category
            )
            const swatch = normalizeHexColor(
              folderCat?.brandColor,
              DEFAULT_BRAND_COLOR
            )
            return (
              <Link
                key={folder.id}
                href={`/question-bank/${folder.id}`}
                className="group flex min-w-0 flex-col justify-between gap-6 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 text-left shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.1] hover:shadow-lg active:scale-[0.98]"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="flex size-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110"
                      style={{
                        backgroundColor: `${swatch}18`,
                        color: swatch,
                      }}
                    >
                      <Folder className="size-5.5" strokeWidth={1.85} />
                    </span>
                    <span className="rounded-full bg-secondary/80 px-3 py-1 font-mono text-xs font-semibold text-muted-foreground">
                      {folder.shortCode}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                      {folder.name}
                    </h2>
                    {folder.categoryName && (
                      <span
                        className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{
                          backgroundColor: `${swatch}14`,
                          color: swatch,
                        }}
                      >
                        <CategoryBrandIcon
                          iconKey={folderCat?.brandIcon}
                          className="size-3"
                        />
                        {folder.categoryName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm font-medium text-muted-foreground">
                  <span className="tabular-nums">
                    {(folder.childFolderCount ?? 0) > 0
                      ? `${folder.childFolderCount} folders · `
                      : ""}
                    {folder.paperCount}{" "}
                    {folder.paperCount === 1 ? "set" : "sets"}
                  </span>
                  <ArrowRight
                    className="size-4.5 text-muted-foreground/70 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-1 group-hover:text-primary"
                    strokeWidth={1.9}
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
