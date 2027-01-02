"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  formatOptionKeyLabel,
  formatQuestionNumber,
  readingFontClass,
  readingSurfaceClass,
} from "@/lib/bangla"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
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
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { cn } from "@/lib/utils"
import type { Exam, WrongUnansweredItem } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterField,
  UnifiedFilterBar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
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
import { Switch } from "@/components/ui/switch"
import { Check, FileSearch, Lock, Play, Volume2, X } from "lucide-react"

interface MistakesPayload {
  items: WrongUnansweredItem[]
  counts: { wrong: number; unanswered: number; correct: number }
  subjects: Array<{ id: string; name: string }>
  solutionsLocked: boolean
}

type OutcomeTab = "WRONG" | "UNANSWERED" | "CORRECT"

export function WrongUnansweredPanel() {
  const router = useRouter()
  const { selectedCode } = useWorkspaceCategory()
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)
  const readingTheme = useWorkspaceStore((s) => s.readingTheme)
  const readingFontScale = useWorkspaceStore((s) => s.readingFontScale)
  const { isBookmarked, toggleBookmark } = useQuestionBookmarks({
    enabled: true,
  })

  const [outcome, setOutcome] = useState<OutcomeTab>("WRONG")
  const [scope, setScope] = useState<"ALL" | "LIVE">("ALL")
  const [subjectId, setSubjectId] = useState("ALL")
  const [search, setSearch] = useState("")
  const [showAllExplanations, setShowAllExplanations] = useState(false)
  const [expandedExpIds, setExpandedExpIds] = useState<string[]>([])
  const [selectedAudioIds, setSelectedAudioIds] = useState<string[]>([])
  const [audioQueue, setAudioQueue] = useState<AudioQuestionItem[] | null>(null)
  const [audioStartIndex, setAudioStartIndex] = useState(0)
  const [launchingRetest, setLaunchingRetest] = useState(false)

  const query = useQuery({
    queryKey: queryKeys.mistakes.list({
      outcome,
      scope,
      subjectId,
      category: selectedCode,
      q: search.trim(),
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ outcome, scope })
      if (subjectId !== "ALL") params.set("subjectId", subjectId)
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      if (search.trim()) params.set("q", search.trim())
      const res = await api.get<MistakesPayload>(
        `/mistakes?${params.toString()}`,
        { signal }
      )
      return res.data
    },
  })

  const data = query.data
  const items = data?.items ?? []
  const counts = data?.counts ?? { wrong: 0, unanswered: 0, correct: 0 }
  const subjects = data?.subjects ?? []

  const outcomeOptions: FilterSegmentOption[] = [
    { value: "WRONG", label: "Wrong", count: counts.wrong },
    { value: "UNANSWERED", label: "Unanswered", count: counts.unanswered },
    { value: "CORRECT", label: "Correct", count: counts.correct },
  ]

  const toAudioItem = (item: WrongUnansweredItem): AudioQuestionItem => ({
    id: item.questionId,
    statement: item.statement,
    correctLabel: item.options.find((o) => o.isCorrect)?.label,
    explanation: item.explanation,
  })

  const handleStartMistakeRetest = async () => {
    setLaunchingRetest(true)
    try {
      const res = await api.post<{ exam: Exam }>("/mistakes", {
        scope,
        subjectId: subjectId !== "ALL" ? subjectId : null,
        maxQuestions: 20,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "মিস্টেক রিটেস্ট শুরু করা যায়নি।"
      )
    } finally {
      setLaunchingRetest(false)
    }
  }

  const activeFacetCount =
    (subjectId !== "ALL" ? 1 : 0) + (scope !== "ALL" ? 1 : 0)
  const activeChips: ActiveFilterChip[] = []
  if (subjectId !== "ALL") {
    const subj = subjects.find((s) => s.id === subjectId)
    activeChips.push({
      key: "subject",
      label: subj ? subj.name : "Subject",
      onClear: () => setSubjectId("ALL"),
    })
  }
  if (scope !== "ALL") {
    activeChips.push({
      key: "scope",
      label: "Live Exams Only",
      onClear: () => setScope("ALL"),
    })
  }
  const trimmedSearch = search.trim()
  if (trimmedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${trimmedSearch}"`,
      onClear: () => setSearch(""),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <UnifiedFilterBar
        aria-label="Filter wrong and unanswered questions"
        chips={activeChips}
        onResetAll={() => {
          setSubjectId("ALL")
          setScope("ALL")
          setSearch("")
        }}
        segments={{
          value: outcome,
          onValueChange: (v) => setOutcome(v as OutcomeTab),
          options: outcomeOptions,
          ariaLabel: "Filter by answer outcome",
        }}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "প্রশ্ন বা ব্যাখ্যা খুঁজুন...",
          ariaLabel: "Search mistakes",
        }}
        filters={{
          activeCount: activeFacetCount,
          title: "Filter Questions",
          mobileTitle: "Search & Filter",
          mobileDescription: "Filter by subject, exam scope, or keywords.",
          onClear: () => {
            setSubjectId("ALL")
            setScope("ALL")
          },
          content: (
            <>
              <FilterField label="Subject">
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger
                    aria-label="Filter by subject"
                    className="h-10 w-full rounded-xl text-sm font-bold"
                  >
                    <SelectValue placeholder="সকল বিষয়" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">সকল বিষয় (All Subjects)</SelectItem>
                      {subjects.map((sub) => (
                        <SelectItem key={sub.id} value={sub.id}>
                          {sub.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Exam Scope">
                <Select
                  value={scope}
                  onValueChange={(v) => setScope(v as "ALL" | "LIVE")}
                >
                  <SelectTrigger
                    aria-label="Filter exam scope"
                    className="h-10 w-full rounded-xl text-sm font-bold"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Exams</SelectItem>
                      <SelectItem value="LIVE">Live Exams Only</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            </>
          ),
        }}
      />

      {/* Action Control Strip: Show All Explanation + Audio Playlist + 1-Click Retest */}
      <div
        className={cn(
          CARD_SURFACE_CLASS,
          "flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-extrabold text-foreground">
            <Switch
              checked={showAllExplanations}
              onCheckedChange={setShowAllExplanations}
              aria-label="Show all explanations"
            />
            <span>Show All Explanation</span>
          </label>
          <ReadingComfortPopover compact />
          {selectedAudioIds.length > 0 && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                const picked = items
                  .filter((i) => selectedAudioIds.includes(i.questionId))
                  .map(toAudioItem)
                if (picked.length > 0) {
                  setAudioQueue(picked)
                  setAudioStartIndex(0)
                }
              }}
              className="text-accent-text"
            >
              <Volume2 data-icon="inline-start" aria-hidden="true" />
              Play Selected ({selectedAudioIds.length})
            </Button>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          disabled={launchingRetest || counts.wrong + counts.unanswered === 0}
          onClick={() => void handleStartMistakeRetest()}
        >
          {launchingRetest ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Play data-icon="inline-start" aria-hidden="true" />
          )}
          Retake Mistakes Test
        </Button>
      </div>

      {/* Question List */}
      {query.isLoading ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-40 rounded-[20px]" />
          <Skeleton className="h-40 rounded-[20px]" />
        </div>
      ) : query.isError ? (
        <EmptyState
          icon={<Lock aria-hidden="true" />}
          title={
            query.error instanceof ApiError &&
            query.error.code === "LIVE_EXAM_IN_PROGRESS"
              ? "লাইভ পরীক্ষা চলমান"
              : "প্রশ্নগুলো লোড করা যায়নি"
          }
          description={
            query.error instanceof ApiError
              ? query.error.message
              : "নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।"
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : data?.solutionsLocked ? (
        <EmptyState
          icon={<Lock aria-hidden="true" />}
          title="লাইভ পরীক্ষা চলমান"
          description="চলমান লাইভ পরীক্ষা শেষ হলেই আপনার ভুল ও উত্তর না করা প্রশ্নগুলো এখানে দেখতে পারবেন।"
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileSearch aria-hidden="true" />}
          title="No data found!"
          description={
            scope === "LIVE"
              ? "Only live exam's data will appear here. Switch scope to All Exams or take a live test."
              : "আপনার পরীক্ষার ভুল, উত্তর না করা বা সঠিক প্রশ্নগুলো এখানে সুন্দরভাবে সাজানো থাকবে।"
          }
        />
      ) : (
        <section
          aria-label="Wrong and unanswered question list"
          className="flex flex-col gap-3.5"
        >
          {items.map((item, idx) => {
            const expVisible =
              showAllExplanations || expandedExpIds.includes(item.questionId)
            const checkedForAudio = selectedAudioIds.includes(item.questionId)
            const correctOpt = item.options.find((o) => o.isCorrect)

            return (
              <article
                key={`${item.questionId}-${item.outcome}`}
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex flex-col gap-4 p-5 transition-colors",
                  readingSurfaceClass(readingTheme),
                  checkedForAudio && "border-primary/45 bg-accent/20"
                )}
              >
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={checkedForAudio}
                    aria-label={`Select question ${idx + 1} for audio playlist`}
                    onCheckedChange={(checked) => {
                      setSelectedAudioIds((prev) =>
                        checked
                          ? [...prev, item.questionId]
                          : prev.filter((id) => id !== item.questionId)
                      )
                    }}
                    className="mt-1 shrink-0"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="accent">{item.subjectName}</Badge>
                      <Badge variant="outline">{item.examTitle}</Badge>
                    </div>
                    <h3
                      className={cn(
                        "font-display font-extrabold text-pretty wrap-anywhere text-foreground",
                        readingFontClass(readingFontScale)
                      )}
                    >
                      <span className="mr-1.5 text-accent-text tabular-nums">
                        {formatQuestionNumber(
                          idx + 1,
                          optionLabelStyle,
                          item.statement
                        )}
                      </span>
                      {item.statement}
                    </h3>
                  </div>
                </div>

                <ul className="flex flex-col gap-2 sm:pl-7">
                  {item.options.map((opt) => {
                    const isRight = opt.isCorrect
                    const isWrongPick =
                      item.selectedOptionKey === opt.optionKey && !isRight
                    return (
                      <li
                        key={opt.optionKey}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm",
                          isRight
                            ? "border-success/35 bg-success-subtle font-bold text-success"
                            : isWrongPick
                              ? "border-destructive/35 bg-destructive-subtle font-bold text-destructive-text"
                              : "border-border/70 bg-muted/30 font-medium text-muted-foreground"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold",
                              isRight
                                ? "bg-success text-success-subtle"
                                : isWrongPick
                                  ? "bg-destructive text-destructive-foreground"
                                  : "border border-border bg-surface-elevated text-muted-foreground"
                            )}
                          >
                            {isRight ? (
                              <Check className="size-3.5" aria-hidden="true" />
                            ) : isWrongPick ? (
                              <X className="size-3.5" aria-hidden="true" />
                            ) : (
                              formatOptionKeyLabel(
                                opt.optionKey,
                                optionLabelStyle,
                                item.statement
                              )
                            )}
                          </span>
                          <span className="leading-snug">{opt.label}</span>
                        </span>
                        {isRight && (
                          <span className="shrink-0 text-xs font-extrabold text-success">
                            সঠিক উত্তর
                          </span>
                        )}
                        {isWrongPick && (
                          <span className="shrink-0 text-xs font-extrabold text-destructive-text">
                            আপনার উত্তর
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>

                {/* Unified 6-Tool Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 sm:pl-7">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      setExpandedExpIds((prev) =>
                        prev.includes(item.questionId)
                          ? prev.filter((id) => id !== item.questionId)
                          : [...prev, item.questionId]
                      )
                    }
                  >
                    {expVisible ? "ব্যাখ্যা লুকান" : "ব্যাখ্যা দেখুন"}
                  </Button>

                  <div className="flex flex-wrap items-center gap-0.5">
                    <QuestionAnalyticsButton
                      questionId={item.questionId}
                      initialStats={item.crowdStats}
                      statementHint={item.statement}
                    />
                    <PlayQuestionAudioButton
                      onPlay={() => {
                        setAudioQueue(items.map(toAudioItem))
                        setAudioStartIndex(idx)
                      }}
                    />
                    <AskAiQuestionButton
                      statement={item.statement}
                      correctLabel={correctOpt?.label}
                    />
                    <ReportQuestionButton
                      questionId={item.questionId}
                      statementPreview={item.statement}
                    />
                    <AddToDeckButton questionId={item.questionId} />
                    <FavoriteQuestionButton
                      saved={isBookmarked(item.questionId)}
                      onToggle={() => toggleBookmark(item.questionId)}
                    />
                  </div>
                </div>

                {expVisible && item.explanation && (
                  <div
                    className={cn(
                      "flex flex-col gap-1 rounded-xl border border-primary/20 bg-accent/50 px-4 py-3 text-foreground sm:ml-7",
                      readingFontClass(readingFontScale)
                    )}
                  >
                    <p className="text-xs font-extrabold text-accent-text">
                      ব্যাখ্যা (Explanation)
                    </p>
                    <SafeRichText as="div" content={item.explanation} />
                  </div>
                )}
              </article>
            )
          })}
        </section>
      )}

      {audioQueue && (
        <AudioStudyPlayer
          key={`wrong-${audioStartIndex}-${audioQueue.length}`}
          queue={audioQueue}
          startIndex={audioStartIndex}
          onClose={() => setAudioQueue(null)}
        />
      )}
    </div>
  )
}
