"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { formatOptionKeyLabel } from "@/lib/bangla"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import {
  AskAiQuestionButton,
  QuestionAnalyticsButton,
} from "@/components/platform/question-tools"
import { cn } from "@/lib/utils"
import type { GlobalSearchResponse } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Search,
  Sparkles,
  Timer,
} from "lucide-react"

type SearchScope = "ALL" | "QUESTIONS" | "EXAMS" | "RESOURCES" | "KNOWLEDGE"

const SCOPES: Array<{ value: SearchScope; label: string }> = [
  { value: "ALL", label: "সব" },
  { value: "QUESTIONS", label: "প্রশ্ন (MCQ)" },
  { value: "EXAMS", label: "পরীক্ষা" },
  { value: "RESOURCES", label: "PDF ও সিলেবাস" },
  { value: "KNOWLEDGE", label: "ডাইনামিক ও সংশোধনী" },
]

export function SmartSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<SearchScope>("ALL")
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const debouncedQ = useDebouncedValue(query.trim(), 250)
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onOpenChange])

  const searchQuery = useQuery({
    queryKey: queryKeys.smartSearch(debouncedQ, scope),
    enabled: open && debouncedQ.length >= 2,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ q: debouncedQ, scope })
      const res = await api.get<GlobalSearchResponse>(
        `/search?${params.toString()}`,
        { signal }
      )
      return res.data
    },
  })

  const data = searchQuery.data
  const totalHits =
    (data?.questions.length ?? 0) +
    (data?.exams.length ?? 0) +
    (data?.resources.length ?? 0) +
    (data?.knowledge.length ?? 0)

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setRevealedIds([])
        onOpenChange(next)
      }}
    >
      <DialogContent className="flex max-h-[85svh] w-[min(46rem,calc(100vw-1.5rem))] max-w-3xl flex-col gap-0 overflow-hidden rounded-xl border border-border bg-surface-elevated p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>স্মার্ট সার্চ (Global Smart Search)</DialogTitle>
          <DialogDescription>
            প্রশ্ন, ব্যাখ্যা, পরীক্ষা, PDF এবং ডাইনামিক তথ্য এক জায়গায় খুঁজুন।
          </DialogDescription>
        </DialogHeader>

        {/* Search Header */}
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="প্রশ্ন, ব্যাখ্যা, অনুচ্ছেদ ৭, সমতট, BCS বা PDF খুঁজুন..."
              aria-label="Global smart search"
              className="h-11 rounded-lg pl-10 pr-12 text-sm font-semibold"
            />
            {searchQuery.isFetching && (
              <span className="absolute right-3">
                <Spinner />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SCOPES.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setScope(s.value)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-bold transition-colors",
                  scope === s.value
                    ? "border-primary/40 bg-accent text-accent-text"
                    : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <ScrollArea className="min-h-60 flex-1 p-4">
          {debouncedQ.length < 2 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <Sparkles
                className="size-7 text-accent-text"
                aria-hidden="true"
              />
              <p className="font-display text-base font-extrabold text-foreground">
                স্মার্ট সার্চ — এক ক্লিকে সব উত্তর ও ব্যাখ্যা
              </p>
              <p className="max-w-md text-xs font-medium text-muted-foreground">
                যেকোনো টপিক, বাংলা/ইংরেজি কিওয়ার্ড বা বিগত পরীক্ষার নাম (যেমন:
                &ldquo;সংবিধান&rdquo;, &ldquo;Repo Rate&rdquo;, &ldquo;44th BCS&rdquo;)
                লিখে সার্চ করুন।
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {["সংবিধান", "অনুচ্ছেদ ৭", "Repo Rate", "BCS", "OMR"].map(
                  (chip) => (
                    <Button
                      key={chip}
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setQuery(chip)}
                      className="rounded-full text-xs font-bold"
                    >
                      {chip}
                    </Button>
                  )
                )}
              </div>
            </div>
          ) : searchQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-muted-foreground">
              <Spinner />
              খুঁজছি…
            </div>
          ) : searchQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-center">
              <Lock className="size-6 text-warning" aria-hidden="true" />
              <p className="text-sm font-bold text-foreground">
                {searchQuery.error instanceof ApiError &&
                searchQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                  ? "লাইভ পরীক্ষা চলাকালীন স্মার্ট সার্চ সাময়িকভাবে বন্ধ রয়েছে।"
                  : searchQuery.error instanceof ApiError
                    ? searchQuery.error.message
                    : "সার্চ ডেটা লোড করা যায়নি। আবার চেষ্টা করুন।"}
              </p>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void searchQuery.refetch()}
                className="h-8 rounded-md px-3 text-xs font-bold"
              >
                আবার চেষ্টা করুন
              </Button>
            </div>
          ) : data?.solutionsLocked ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <Lock className="size-6 text-warning" aria-hidden="true" />
              <p className="text-sm font-bold text-foreground">
                লাইভ পরীক্ষা চলাকালীন প্রশ্ন-উত্তর স্মার্ট সার্চ সাময়িকভাবে বন্ধ রয়েছে।
              </p>
            </div>
          ) : totalHits === 0 ? (
            <div className="py-12 text-center text-sm font-semibold text-muted-foreground">
              &ldquo;{debouncedQ}&rdquo; এর জন্য কোনো ফলাফল পাওয়া যায়নি।
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Questions Section */}
              {data && data.questions.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                      প্রশ্ন ও সমাধান ({data.questions.length})
                    </h3>
                  </div>
                  {data.questions.map((q) => {
                    const revealed = revealedIds.includes(q.id)
                    const correctOpt = q.options.find((o) => o.isCorrect)
                    return (
                      <article
                        key={q.id}
                        className="rounded-lg border border-border bg-card p-3.5 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant="accent"
                                className="rounded-sm px-1.5 py-0 text-[11px] font-bold"
                              >
                                {q.subjectName}
                              </Badge>
                              {q.examSourceNames.slice(0, 2).map((src) => (
                                <Badge
                                  key={src}
                                  variant="outline"
                                  className="rounded-sm px-1.5 py-0 text-[11px] font-semibold"
                                >
                                  {src}
                                </Badge>
                              ))}
                            </div>
                            <p className="text-sm leading-relaxed font-bold text-foreground">
                              {q.statement}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <QuestionAnalyticsButton
                              questionId={q.id}
                              initialStats={q.crowdStats}
                              statementHint={q.statement}
                            />
                            <AskAiQuestionButton
                              statement={q.statement}
                              correctLabel={correctOpt?.label}
                              onNavigate={() => onOpenChange(false)}
                            />
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant={revealed ? "secondary" : "outline"}
                            size="xs"
                            onClick={() => toggleReveal(q.id)}
                            className="h-7 rounded-md px-2.5 text-xs font-bold"
                          >
                            {revealed ? (
                              <>
                                <EyeOff
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                উত্তর লুকান
                              </>
                            ) : (
                              <>
                                <Eye
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                উত্তর ও ব্যাখ্যা
                              </>
                            )}
                          </Button>
                        </div>

                        {revealed && (
                          <div className="mt-2.5 flex flex-col gap-2 border-t border-border/60 pt-2.5">
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {q.options.map((opt) => (
                                <div
                                  key={opt.optionKey}
                                  className={cn(
                                    "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                                    opt.isCorrect
                                      ? "border-success/40 bg-success-subtle font-bold text-success"
                                      : "border-border/60 bg-muted/30 text-muted-foreground"
                                  )}
                                >
                                  <span className="font-extrabold">
                                    {formatOptionKeyLabel(
                                      opt.optionKey,
                                      optionLabelStyle,
                                      q.statement
                                    )}
                                    .
                                  </span>
                                  <span className="flex-1">{opt.label}</span>
                                  {opt.isCorrect && (
                                    <CheckCircle2
                                      className="size-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                            {q.explanation && (
                              <p className="rounded-md bg-muted/45 px-3 py-2 text-xs leading-relaxed text-foreground">
                                <strong className="text-accent-text">
                                  ব্যাখ্যা:{" "}
                                </strong>
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </article>
                    )
                  })}
                </section>
              )}

              {/* Exams Section */}
              {data && data.exams.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                    পরীক্ষা ও মডেল টেস্ট ({data.exams.length})
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {data.exams.map((exam) => (
                      <Link
                        key={exam.id}
                        href={`/exams/${exam.id}`}
                        onClick={() => onOpenChange(false)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-foreground">
                            {exam.title}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums">
                            <Timer className="size-3" aria-hidden="true" />
                            {exam.durationMin}m · {exam.questionCount} Qs ·{" "}
                            {exam.categoryName}
                          </p>
                        </div>
                        <ArrowRight
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Resources & Knowledge */}
              {data &&
                (data.resources.length > 0 || data.knowledge.length > 0) && (
                  <section className="flex flex-col gap-2">
                    <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                      PDF, সিলেবাস ও ডাইনামিক তথ্য
                    </h3>
                    <div className="flex flex-col gap-1.5">
                      {data.resources.map((res) => (
                        <Link
                          key={res.id}
                          href="/study-materials?view=resources"
                          onClick={() => onOpenChange(false)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm hover:border-primary/40"
                        >
                          <span className="flex min-w-0 items-center gap-2 font-bold text-foreground">
                            <FileText
                              className="size-4 shrink-0 text-accent-text"
                              aria-hidden="true"
                            />
                            <span className="truncate">{res.title}</span>
                          </span>
                          <Badge variant="outline" className="shrink-0 text-xs">
                            {res.kind.replace("_", " ")}
                          </Badge>
                        </Link>
                      ))}
                      {data.knowledge.map((kn) => (
                        <Link
                          key={kn.id}
                          href="/study-materials?view=knowledge"
                          onClick={() => onOpenChange(false)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm hover:border-primary/40"
                        >
                          <span className="flex min-w-0 items-center gap-2 font-bold text-foreground">
                            <BookOpen
                              className="size-4 shrink-0 text-success"
                              aria-hidden="true"
                            />
                            <span className="truncate">{kn.title}</span>
                          </span>
                          <Badge variant="outline" className="shrink-0 text-xs">
                            {kn.kind.replace("_", " ")}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
