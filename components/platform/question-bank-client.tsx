"use client"

import { Fragment, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import api, { ApiError } from "@/lib/api"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { Alert, AlertDescription } from "@/components/ui/alert"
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

  /* Study Mode: Full-List Paper Reader (zero pagination!) */
  if (activePaper) {
    const activeCrumbs =
      paperBreadcrumbs.length > 0
        ? paperBreadcrumbs
        : (folderView?.breadcrumbs ?? [])

    return (
      <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 rounded-full"
              aria-label="Back to folder"
              onClick={() => setActivePaper(null)}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <Link
              href="/question-bank"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:text-foreground"
            >
              <Home className="size-3.5" />
              Question Bank
            </Link>
            {activeCrumbs.map((crumb) => (
              <span key={crumb.id} className="inline-flex items-center gap-1.5">
                <ChevronRight className="size-3.5" />
                <Link
                  href={`/question-bank/${crumb.id}`}
                  onClick={() => setActivePaper(null)}
                  className="rounded-md px-1 py-1 transition-colors hover:text-foreground"
                >
                  {crumb.name}
                </Link>
              </span>
            ))}
            <ChevronRight className="size-3.5" />
            <span className="font-medium text-foreground">
              {activePaper.title}
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={handleToggleRevealAll}
            >
              {revealAll ? (
                <>
                  <EyeOff className="size-3.5" />
                  Hide All Answers
                </>
              ) : (
                <>
                  <Eye className="size-3.5" />
                  Reveal All Answers
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              disabled={launchingPaperId === activePaper.id}
              onClick={() => void handleStartPaperExam(activePaper)}
            >
              <Play className="size-3.5 fill-current" />
              {launchingPaperId === activePaper.id
                ? "Starting..."
                : "Start Timed Exam"}
            </Button>
          </div>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-full text-xs">
                {activePaper.unitCode}
              </Badge>
              <Badge variant="outline" className="rounded-full text-xs">
                {activePaper.year}
              </Badge>
              <Badge variant="outline" className="rounded-full text-xs">
                {activePaper.durationMin} mins · {paperQuestions.length} Qs
              </Badge>
            </div>
            <PageHeader className="mt-5" title={activePaper.title} />
          </CardContent>
        </Card>

        {loadingPaper ? (
          <div className="flex flex-col gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {paperQuestions.map((q, index) => {
              const revealed = revealedIds.includes(q.id)
              return (
                <Card key={q.id} className="rounded-3xl border-border/50 py-0">
                  <CardContent className="flex flex-col gap-4 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="rounded-full">
                          Q{index + 1}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="rounded-full text-xs"
                        >
                          {q.topicName}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-xs"
                        onClick={() => toggleReveal(q.id)}
                      >
                        {revealed ? (
                          <>
                            <EyeOff className="size-3.5" />
                            Hide Answer
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5" />
                            Show Answer
                          </>
                        )}
                      </Button>
                    </div>

                    <p className="text-lg study-copy font-medium text-foreground">
                      {q.statement}
                    </p>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {q.options.map((opt) => (
                        <div
                          key={opt.optionKey}
                          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
                            revealed && opt.isCorrect
                              ? "border-success/50 bg-success-subtle font-medium text-success"
                              : "border-border bg-secondary/40 text-foreground"
                          }`}
                        >
                          <span className="font-mono text-xs font-medium">
                            {opt.optionKey}.
                          </span>
                          <span className="study-copy">{opt.label}</span>
                        </div>
                      ))}
                    </div>

                    {revealed && (
                      <div className="rounded-xl border border-border bg-secondary/60 p-4 text-sm study-copy text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Explanation:{" "}
                        </span>
                        <SafeRichText as="span" content={q.explanation} />
                      </div>
                    )}
                  </CardContent>
                </Card>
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
      <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
        {loadError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}

        {/* Top Breadcrumb + Inline Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Button
              asChild
              variant="outline"
              size="icon"
              className="size-8 rounded-full"
              aria-label="Go back"
            >
              <Link href={backHref}>
                <ArrowLeft className="size-4" />
              </Link>
            </Button>

            <Breadcrumb>
              <BreadcrumbList className="text-xs">
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link
                      href="/question-bank"
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1"
                    >
                      <Home className="size-3.5" />
                      Question Bank
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>

                {folderView.breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === folderView.breadcrumbs.length - 1
                  return (
                    <Fragment key={crumb.id}>
                      <BreadcrumbSeparator />
                      <BreadcrumbItem>
                        {isLast ? (
                          <BreadcrumbPage className="font-medium">
                            {crumb.name}
                          </BreadcrumbPage>
                        ) : (
                          <BreadcrumbLink asChild>
                            <Link
                              href={`/question-bank/${crumb.id}`}
                              className="rounded-md px-1 py-1"
                            >
                              {crumb.name}
                            </Link>
                          </BreadcrumbLink>
                        )}
                      </BreadcrumbItem>
                    </Fragment>
                  )
                })}
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          <SearchInput
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value)}
            placeholder="Filter sets or folders..."
            aria-label="Filter items"
            containerClassName="w-full sm:w-72"
          />
        </div>

        {/* Folder Header */}
        <PageHeader title={folderView.folder.name} />

        {/* Nested Sub-Folders Section */}
        {filteredChildFolders.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium tracking-tight text-foreground">
                Folders ({filteredChildFolders.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredChildFolders.map((child) => (
                <Link
                  key={child.id}
                  href={`/question-bank/${child.id}`}
                  className="group block min-w-0 rounded-3xl border border-border/50 bg-card p-6 transition-colors hover:border-primary/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-secondary text-foreground transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                      <FolderOpen className="size-5" />
                    </div>
                    <Badge
                      variant="secondary"
                      className="rounded-full font-mono text-xs"
                    >
                      {child.shortCode}
                    </Badge>
                  </div>

                  <h3 className="mt-5 text-lg font-medium tracking-tight text-foreground">
                    {child.name}
                  </h3>

                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      {child.paperCount} test{" "}
                      {child.paperCount === 1 ? "set" : "sets"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      Open <ChevronRight className="size-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {filteredChildFolders.length > 0 && filteredPapers.length > 0 && (
          <Separator />
        )}

        {/* Practice Exam / Test Sets Grid (Screenshot Business Logic in Neutral shadcn Theme) */}
        {filteredPapers.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium tracking-tight text-foreground">
                Test Sets ({filteredPapers.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredPapers.map((paper) => {
                const isLaunching = launchingPaperId === paper.id
                return (
                  <Card
                    key={paper.id}
                    className="flex min-w-0 flex-col justify-between rounded-3xl border-border/50 bg-card py-0 transition-colors hover:border-primary/30"
                  >
                    <CardContent className="flex h-full flex-col justify-between gap-6 p-6">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-secondary/70 text-foreground">
                            <FileText className="size-4" />
                          </div>
                        </div>

                        <div>
                          <h3 className="text-lg font-medium tracking-tight text-foreground">
                            {paper.title}
                          </h3>
                          <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                            {paper.subtitle}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {paper.durationMin} min
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <HelpCircle className="size-3.5" />
                            {paper.questionCount} questions
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {paper.examId ? (
                          <Button
                            asChild
                            className="h-10 flex-1 rounded-full font-medium"
                          >
                            <Link href={`/exams/${paper.examId}`}>
                              <Play className="size-3.5 fill-current" />
                              Start Exam
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            className="h-10 flex-1 rounded-full font-medium"
                            disabled={isLaunching}
                            onClick={() => void handleStartPaperExam(paper)}
                          >
                            <Play className="size-3.5 fill-current" />
                            {isLaunching ? "Preparing..." : "Start Exam"}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-10 rounded-full px-3.5"
                          title="Read questions in study mode"
                          onClick={() => void openPaperStudy(paper)}
                        >
                          <BookOpen className="size-3.5" />
                          Study
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </section>
        )}

        {filteredChildFolders.length === 0 && filteredPapers.length === 0 && (
          <EmptyState
            icon={<FileText className="size-6" />}
            title="No matching items found"
            description="Try clearing your filter or return to the parent question bank folder."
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
                  <Link href={backHref}>Back to Parent Folder</Link>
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
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Question Bank" />
      {loadError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search question banks..."
          aria-label="Search question banks"
          containerClassName="w-full sm:w-80"
        />
      </div>

      {categories.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter question banks by dynamic category"
        >
          <Button
            type="button"
            size="sm"
            variant={selectedCategory === "ALL" ? "default" : "outline"}
            className="h-8 rounded-full px-3.5 text-xs"
            aria-pressed={selectedCategory === "ALL"}
            onClick={() => setSelectedCategory("ALL")}
          >
            All Categories
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.id}
              type="button"
              size="sm"
              variant={
                selectedCategory === cat.id || selectedCategory === cat.code
                  ? "default"
                  : "outline"
              }
              className="h-8 rounded-full px-3.5 text-xs"
              aria-pressed={
                selectedCategory === cat.id || selectedCategory === cat.code
              }
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.name}
            </Button>
          ))}
        </div>
      )}

      {filteredRootFolders.length === 0 ? (
        <EmptyState
          icon={<Database className="size-6" />}
          title="No question banks match your search"
          description="Clear your search or choose another category."
          action={
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setSearch("")}
            >
              Reset Search
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filteredRootFolders.map((folder) => (
            <Link
              key={folder.id}
              href={`/question-bank/${folder.id}`}
              className="group flex min-w-0 flex-col gap-6 rounded-3xl border border-border/50 bg-card p-6 text-left transition-colors hover:border-primary/30"
            >
              <div className="flex items-center justify-between gap-3">
                <Folder
                  className="size-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-muted-foreground">
                  {folder.shortCode}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <h2 className="text-lg font-medium tracking-tight text-foreground">
                  {folder.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  {folder.categoryName && (
                    <Badge variant="secondary" className="rounded-full text-xs">
                      {folder.categoryName}
                    </Badge>
                  )}
                  {(folder.childFolderCount ?? 0) > 0 && (
                    <Badge variant="secondary" className="rounded-full text-xs">
                      {folder.childFolderCount} folders
                    </Badge>
                  )}
                  <Badge variant="outline" className="rounded-full text-xs">
                    {folder.paperCount} sets
                  </Badge>
                </div>
              </div>
            </Link>
          ))}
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
