"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api, { ApiError } from "@/lib/api"
import { Alert, AlertDescription } from "@/components/ui/alert"
import type {
  Exam,
  QuestionBankFolder,
  QuestionBankPaper,
  QuestionOption,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Database,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Home,
  Search,
  Timer,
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

export function QuestionBankClient() {
  const router = useRouter()
  const [folders, setFolders] = useState<QuestionBankFolder[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [search, setSearch] = useState("")
  const [itemFilter, setItemFilter] = useState("")
  const [selectedFolder, setSelectedFolder] =
    useState<QuestionBankFolder | null>(null)
  const [activePaper, setActivePaper] = useState<QuestionBankPaper | null>(null)
  const [paperQuestions, setPaperQuestions] = useState<PaperQuestionItem[]>([])
  const [loadingPaper, setLoadingPaper] = useState(false)
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [launchingExam, setLaunchingExam] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        setLoadError("")
        const res = await api.get<{ folders: QuestionBankFolder[] }>(
          "/question-bank"
        )
        if (active) setFolders(res.data.folders ?? [])
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Failed to load question bank. Please refresh."
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const filteredFolders = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return folders
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.shortCode.toLowerCase().includes(q) ||
        f.subtitle.toLowerCase().includes(q)
    )
  }, [folders, search])

  const filteredPapers = useMemo(() => {
    if (!selectedFolder) return []
    const q = itemFilter.trim().toLowerCase()
    if (!q) return selectedFolder.papers
    return selectedFolder.papers.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.unitCode.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    )
  }, [selectedFolder, itemFilter])

  const openPaper = async (paper: QuestionBankPaper) => {
    setActivePaper(paper)
    setLoadingPaper(true)
    setLoadError("")
    setRevealedIds([])
    try {
      const res = await api.get<{ questions: PaperQuestionItem[] }>(
        `/question-bank?paperId=${encodeURIComponent(paper.id)}`
      )
      setPaperQuestions(res.data.questions ?? [])
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "Failed to load paper questions."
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

  const launchPaperAsExam = async (paper: QuestionBankPaper) => {
    setLaunchingExam(true)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        subjectId: paper.subjectIds[0],
        maxQuestions: Math.min(25, paper.questionCount),
        title: `${paper.title} — Past Paper Mock`,
        durationMin: Math.min(30, paper.durationMin),
      })
      router.push(`/exams/${res.data.exam.id}`)
    } finally {
      setLaunchingExam(false)
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-52 w-full rounded-3xl" />
        ))}
      </div>
    )
  }

  /* Level 3: Paper Study & Timed Exam Reader */
  if (selectedFolder && activePaper) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-full"
              aria-label="Back to folder"
              onClick={() => setActivePaper(null)}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <button
              type="button"
              onClick={() => {
                setActivePaper(null)
                setSelectedFolder(null)
              }}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <Home className="h-3.5 w-3.5" />
              Question Bank
            </button>
            <ChevronRight className="h-3.5 w-3.5" />
            <button
              type="button"
              onClick={() => setActivePaper(null)}
              className="hover:text-foreground"
            >
              {selectedFolder.name}
            </button>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-foreground">
              {activePaper.title}
            </span>
          </div>

          <Button
            type="button"
            className="rounded-full"
            disabled={launchingExam}
            onClick={() => void launchPaperAsExam(activePaper)}
          >
            <Timer className="h-4 w-4" />
            {launchingExam ? "Launching Exam..." : "Take as Timed Exam"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="rounded-3xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="rounded-full">
              {activePaper.unitCode}
            </Badge>
            <Badge variant="outline" className="rounded-full">
              {activePaper.year}
            </Badge>
            <Badge variant="outline" className="rounded-full">
              {activePaper.durationMin} mins
            </Badge>
          </div>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
            {activePaper.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {activePaper.subtitle} · Study mode with instant answer &amp;
            explanation toggle.
          </p>
        </div>

        {loadingPaper ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-3xl" />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {paperQuestions.map((q, index) => {
              const revealed = revealedIds.includes(q.id)
              return (
                <div
                  key={q.id}
                  className="space-y-4 rounded-3xl border border-border bg-card p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="rounded-full">
                        Q{index + 1}
                      </Badge>
                      <Badge variant="outline" className="rounded-full text-xs">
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
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide Answer
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Show Answer
                        </>
                      )}
                    </Button>
                  </div>

                  <p className="text-base font-medium leading-relaxed text-foreground">
                    {q.statement}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt) => (
                      <div
                        key={opt.optionKey}
                        className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${
                          revealed && opt.isCorrect
                            ? "border-primary bg-primary text-primary-foreground font-medium"
                            : "border-border bg-secondary/40 text-foreground"
                        }`}
                      >
                        <span className="font-mono text-xs font-semibold">
                          {opt.optionKey}.
                        </span>
                        <span>{opt.label}</span>
                      </div>
                    ))}
                  </div>

                  {revealed && (
                    <div className="rounded-2xl border border-border bg-secondary/60 p-4 text-sm leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Explanation:{" "}
                      </span>
                      {q.explanation}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  /* Level 2: Folder Drill-Down (Screenshot #8 Business Logic) */
  if (selectedFolder) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-full"
              aria-label="Back to question bank"
              onClick={() => {
                setSelectedFolder(null)
                setItemFilter("")
              }}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <button
              type="button"
              onClick={() => {
                setSelectedFolder(null)
                setItemFilter("")
              }}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <Home className="h-3.5 w-3.5" />
              Question Bank
            </button>
            <ChevronRight className="h-3.5 w-3.5" />
            <span>প্রশ্নব্যাংক</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-foreground">
              {selectedFolder.name}
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value)}
              placeholder="Filter items..."
              aria-label="Filter items"
              className="h-10 rounded-full pl-11"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Badge variant="secondary" className="rounded-full text-[10px] uppercase">
            Folder
          </Badge>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {selectedFolder.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {selectedFolder.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredPapers.map((paper) => (
            <button
              key={paper.id}
              type="button"
              onClick={() => void openPaper(paper)}
              className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-5 text-left transition-all hover:border-foreground/30 hover:shadow-sm"
            >
              <div className="flex h-32 flex-col justify-between rounded-2xl border border-border bg-secondary/60 p-4 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase opacity-75">
                    {paper.year}
                  </span>
                  <FileText className="h-4 w-4 opacity-75" />
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight">
                    {selectedFolder.shortCode} {paper.unitCode}
                  </p>
                  <p className="text-[11px] opacity-80">Question Bank</p>
                </div>
              </div>

              <div className="mt-4 space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {paper.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  File · {paper.questionCount} Qs · {paper.durationMin}m
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    )
  }

  /* Level 1: Vault Folder Grid (Screenshot #7 Business Logic in Neutral Theme) */
  return (
    <div className="space-y-6">
      {loadError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <p className="text-sm font-medium text-muted-foreground">
          Explore the Resource Vault
        </p>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question banks..."
            aria-label="Search question banks"
            className="h-11 rounded-full pl-11"
          />
        </div>
      </div>

      <div className="space-y-5 rounded-3xl border border-border bg-card/50 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-foreground">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              প্রশ্নব্যাংক (Past Paper Archive)
            </h2>
            <p className="text-xs text-muted-foreground">
              বিগত বছরের ভর্তি ও নিয়োগ পরীক্ষার প্রশ্ন ও ব্যাখ্যা
            </p>
          </div>
        </div>

        {filteredFolders.length === 0 ? (
          <EmptyState
            icon={<Folder className="h-5 w-5" />}
            title="No question bank folders found"
            description="Try clearing your search query."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredFolders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => setSelectedFolder(folder)}
                className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md"
              >
                <div className="flex h-32 flex-col justify-between rounded-xl border border-border/80 bg-secondary/50 p-4 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md border border-current/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                      {folder.category}
                    </span>
                    <Folder className="h-4 w-4 opacity-70" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold tracking-tight">
                      {folder.shortCode}
                    </p>
                    <p className="text-[11px] font-medium opacity-80">
                      Question Bank
                    </p>
                  </div>
                </div>

                <div className="mt-3 px-0.5">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {folder.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Folder · {folder.paperCount} sets
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
