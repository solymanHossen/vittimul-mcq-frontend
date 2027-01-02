"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Database,
  Layers,
  Pin,
  Plus,
  Target,
} from "lucide-react"
import { toast } from "sonner"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import type { Exam, Subject, Topic } from "@/types/domain"
import type { StudyDeckSummary } from "@/types/study-deck"
import type { PaginationMeta } from "@/lib/pagination"
import type {
  PreparationCreateInput,
  PreparationItem,
} from "@/types/preparation"
import { usePreparationSaved } from "@/components/platform/preparation-saved-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { FilterSearchInput } from "@/components/ui/filter-toolbar"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

type Kind = PreparationCreateInput["kind"]

const KIND_OPTIONS: Array<{
  value: Kind
  label: string
  icon: typeof BookOpen
}> = [
  { value: "STUDY", label: "পড়ব", icon: BookOpen },
  { value: "EXAM", label: "পরীক্ষা", icon: ClipboardList },
  { value: "PRACTICE", label: "অনুশীলন", icon: Target },
  { value: "PAPER", label: "প্রশ্নব্যাংক", icon: Database },
  { value: "MISTAKES", label: "ভুল প্রশ্ন", icon: AlertCircle },
  { value: "REVIEW", label: "প্রশ্নের সেট", icon: Layers },
]

interface PickerPaperItem {
  id: string
  folderId: string
  folderName: string
  title: string
  subtitle: string
  year: string
  questionCount: number
  durationMin: number
}

function getLocalDateIso(offsetDays = 0): string {
  const now = new Date()
  now.setDate(now.getDate() + offsetDays)
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function AddPreparationDialog({
  open,
  onOpenChange,
  initialKind = "STUDY",
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialKind?: Kind
  onSaved?: () => void
}) {
  const queryClient = useQueryClient()
  const savedCtx = usePreparationSaved()
  const [kind, setKind] = useState<Kind>(initialKind)
  const [subjectId, setSubjectId] = useState("")
  const [topicId, setTopicId] = useState("ALL")
  const [mistakeSubjectId, setMistakeSubjectId] = useState("ALL")
  const [questionCount, setQuestionCount] = useState("20")
  const [difficulty, setDifficulty] = useState("ALL")
  const [pinned, setPinned] = useState(false)
  const [targetDate, setTargetDate] = useState("")
  const [note, setNote] = useState("")
  const [showPlannerDetails, setShowPlannerDetails] = useState(false)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(`${kind}:${debouncedSearch}`)

  const curriculum = useQuery({
    queryKey: ["preparation-picker", "curriculum"],
    enabled:
      open && (kind === "STUDY" || kind === "PRACTICE" || kind === "MISTAKES"),
    queryFn: async ({ signal }) =>
      (
        await api.get<{ subjects: Subject[]; topics: Topic[] }>("/curriculum", {
          signal,
        })
      ).data,
  })

  const exams = useQuery({
    queryKey: ["preparation-picker", "exams", debouncedSearch, page],
    enabled: open && kind === "EXAM",
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        tab: "ALL",
        page: String(page),
        pageSize: "6",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      return (
        await api.get<{ exams: Exam[]; pagination?: PaginationMeta }>(
          `/exams?${params.toString()}`,
          { signal }
        )
      ).data
    },
  })

  const papers = useQuery({
    queryKey: ["preparation-picker", "papers", debouncedSearch, page],
    enabled: open && kind === "PAPER",
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        papers: "1",
        page: String(page),
        pageSize: "6",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      return (
        await api.get<{
          papers: PickerPaperItem[]
          pagination?: PaginationMeta
        }>(`/question-bank?${params.toString()}`, { signal })
      ).data
    },
  })

  const decks = useQuery({
    queryKey: ["preparation-picker", "decks"],
    enabled: open && kind === "REVIEW",
    queryFn: async ({ signal }) =>
      (await api.get<{ decks: StudyDeckSummary[] }>("/decks", { signal })).data,
  })

  const create = useMutation({
    mutationFn: async (payload: PreparationCreateInput) => {
      const res = await api.post<{ item?: PreparationItem }>(
        "/preparation",
        payload
      )
      return { payload, item: res.data?.item }
    },
    onSuccess: async ({ payload, item }) => {
      if (savedCtx && item?.id) {
        savedCtx.markSavedLocally(payload, item.id)
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.preparation.all }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        }),
      ])
      toast.success("আমার প্রস্তুতিতে রাখা হয়েছে।")
      setPinned(false)
      setTargetDate("")
      setNote("")
      setShowPlannerDetails(false)
      onSaved?.()
      onOpenChange(false)
    },
  })

  const topics = (curriculum.data?.topics ?? []).filter(
    (topic) => topic.subjectId === subjectId
  )
  const validSubject = curriculum.data?.subjects.some(
    (subject) => subject.id === subjectId
  )
  const validCount =
    /^\d+$/.test(questionCount) &&
    Number(questionCount) >= 1 &&
    Number(questionCount) <= 100
  const picker =
    kind === "EXAM"
      ? exams
      : kind === "PAPER"
        ? papers
        : kind === "REVIEW"
          ? decks
          : curriculum
  const error = create.error ?? picker.error

  const plannerMeta = {
    ...(pinned ? { pinned: true } : {}),
    ...(targetDate.trim() ? { targetDate: targetDate.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  const saveConfiguration = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (create.isPending) return
    if (kind === "MISTAKES") {
      if (!validCount) return
      create.mutate({
        kind: "MISTAKES",
        ...(mistakeSubjectId !== "ALL" ? { subjectId: mistakeSubjectId } : {}),
        questionCount: Number(questionCount),
        ...plannerMeta,
      })
      return
    }
    if (!validSubject || (kind === "PRACTICE" && !validCount)) return
    const topic = topicId !== "ALL" ? { topicId } : {}
    if (kind === "STUDY") {
      create.mutate({ kind, subjectId, ...topic, ...plannerMeta })
    } else if (kind === "PRACTICE") {
      create.mutate({
        kind,
        subjectId,
        ...topic,
        questionCount: Number(questionCount),
        ...(difficulty !== "ALL" ? { difficulty: Number(difficulty) } : {}),
        ...plannerMeta,
      })
    }
  }

  const todayIso = getLocalDateIso(0)
  const tomorrowIso = getLocalDateIso(1)
  const plannerExpanded =
    showPlannerDetails || Boolean(targetDate) || Boolean(note)

  const renderPlannerOptions = () => (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            variant={pinned ? "default" : "outline"}
            aria-pressed={pinned}
            disabled={create.isPending}
            onClick={() => setPinned((prev) => !prev)}
          >
            <Pin data-icon="inline-start" aria-hidden="true" />
            আজকের ফোকাস
          </Button>
          <Button
            type="button"
            size="xs"
            variant={targetDate === todayIso ? "default" : "outline"}
            disabled={create.isPending}
            onClick={() =>
              setTargetDate(targetDate === todayIso ? "" : todayIso)
            }
          >
            আজ
          </Button>
          <Button
            type="button"
            size="xs"
            variant={targetDate === tomorrowIso ? "default" : "outline"}
            disabled={create.isPending}
            onClick={() =>
              setTargetDate(targetDate === tomorrowIso ? "" : tomorrowIso)
            }
          >
            আগামীকাল
          </Button>
        </div>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => setShowPlannerDetails((prev) => !prev)}
          aria-expanded={plannerExpanded}
          className="text-muted-foreground"
        >
          <Calendar data-icon="inline-start" aria-hidden="true" />
          তারিখ ও নোট
          <ChevronDown
            data-icon="inline-end"
            aria-hidden="true"
            className={cn(
              "transition-transform duration-150",
              plannerExpanded && "rotate-180"
            )}
          />
        </Button>
      </div>

      {plannerExpanded && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Input
            type="date"
            aria-label="লক্ষ্য তারিখ"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            disabled={create.isPending}
            className="h-10 rounded-lg bg-surface-elevated text-sm font-semibold"
          />
          <Input
            maxLength={280}
            aria-label="ব্যক্তিগত নোট"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={create.isPending}
            placeholder="ছোট নোট (ঐচ্ছিক)"
            className="h-10 rounded-lg bg-surface-elevated text-sm"
          />
        </div>
      )}
    </div>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!create.isPending) {
          create.reset()
          if (!value) setSearch("")
          onOpenChange(value)
        }
      }}
    >
      <DialogContent
        className="max-h-11/12 overflow-y-auto rounded-xl p-5 sm:max-w-xl"
        showCloseButton={!create.isPending}
      >
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-extrabold sm:text-2xl">
            প্রস্তুতিতে যোগ করুন
          </DialogTitle>
          <DialogDescription>
            একবার বেছে রাখুন, পরে এখান থেকেই সরাসরি শুরু করুন।
          </DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          value={kind}
          onValueChange={(value) => {
            if (value) {
              setKind(value as Kind)
              setSearch("")
              create.reset()
            }
          }}
          aria-label="কী যোগ করবেন"
          className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {KIND_OPTIONS.map((option) => {
            const Icon = option.icon
            return (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="flex h-11 w-full items-center justify-start gap-2 rounded-lg border border-border bg-surface-elevated px-3 text-sm font-bold text-muted-foreground hover:border-primary/35 hover:text-foreground data-[state=on]:border-primary/45 data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{option.label}</span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>

        <Separator />

        {error && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {error instanceof Error
                  ? error.message
                  : "তালিকা লোড করা যায়নি।"}
              </span>
              {picker.isError && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void picker.refetch()}
                >
                  আবার চেষ্টা করুন
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        {(kind === "STUDY" || kind === "PRACTICE" || kind === "MISTAKES") && (
          <form onSubmit={saveConfiguration} className="flex flex-col gap-4">
            <FieldGroup className="gap-4">
              {kind === "MISTAKES" ? (
                <>
                  <Field>
                    <FieldLabel
                      htmlFor="preparation-mistake-subject"
                      className="font-bold"
                    >
                      বিষয় (ঐচ্ছিক)
                    </FieldLabel>
                    <Select
                      value={mistakeSubjectId}
                      onValueChange={setMistakeSubjectId}
                      disabled={curriculum.isPending || create.isPending}
                    >
                      <SelectTrigger
                        id="preparation-mistake-subject"
                        className="h-11 w-full rounded-lg text-sm font-bold"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">
                            সব বিষয়ের ভুল প্রশ্ন
                          </SelectItem>
                          {(curriculum.data?.subjects ?? []).map((subject) => (
                            <SelectItem key={subject.id} value={subject.id}>
                              {subject.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel
                      htmlFor="preparation-count"
                      className="font-bold"
                    >
                      প্রশ্নসংখ্যা
                    </FieldLabel>
                    <Input
                      id="preparation-count"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      required
                      value={questionCount}
                      onChange={(event) => setQuestionCount(event.target.value)}
                      disabled={create.isPending}
                      className="h-11 rounded-lg text-base font-extrabold tabular-nums"
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field>
                    <FieldLabel
                      htmlFor="preparation-subject"
                      className="font-bold"
                    >
                      বিষয়
                    </FieldLabel>
                    <Select
                      value={subjectId}
                      onValueChange={(value) => {
                        setSubjectId(value)
                        setTopicId("ALL")
                      }}
                      disabled={
                        curriculum.isPending ||
                        create.isPending ||
                        curriculum.isError
                      }
                    >
                      <SelectTrigger
                        id="preparation-subject"
                        className="h-11 w-full rounded-lg text-sm font-bold"
                      >
                        <SelectValue
                          placeholder={
                            curriculum.isPending
                              ? "লোড হচ্ছে…"
                              : "বিষয় বেছে নিন"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {(curriculum.data?.subjects ?? []).map((subject) => (
                            <SelectItem key={subject.id} value={subject.id}>
                              {subject.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {curriculum.isSuccess &&
                      !curriculum.data?.subjects.length && (
                        <FieldDescription>
                          এখন কোনো বিষয় পাওয়া যাচ্ছে না।
                        </FieldDescription>
                      )}
                  </Field>

                  <Field>
                    <FieldLabel
                      htmlFor="preparation-topic"
                      className="font-bold"
                    >
                      অধ্যায়
                    </FieldLabel>
                    <Select
                      value={topicId}
                      onValueChange={setTopicId}
                      disabled={!validSubject || create.isPending}
                    >
                      <SelectTrigger
                        id="preparation-topic"
                        className="h-11 w-full rounded-lg text-sm font-semibold"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">সব অধ্যায়</SelectItem>
                          {topics.map((topic) => (
                            <SelectItem key={topic.id} value={topic.id}>
                              {topic.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  {kind === "PRACTICE" && (
                    <div className="grid grid-cols-2 gap-3">
                      <Field>
                        <FieldLabel
                          htmlFor="preparation-count"
                          className="font-bold"
                        >
                          প্রশ্নসংখ্যা
                        </FieldLabel>
                        <Input
                          id="preparation-count"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={100}
                          required
                          value={questionCount}
                          onChange={(event) =>
                            setQuestionCount(event.target.value)
                          }
                          disabled={create.isPending}
                          aria-describedby="preparation-count-help"
                          className="h-11 rounded-lg text-base font-extrabold tabular-nums"
                        />
                        <FieldDescription
                          id="preparation-count-help"
                          className="text-xs"
                        >
                          প্রতি সেশনে ১–১০০টি প্রশ্ন।
                        </FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel
                          htmlFor="preparation-difficulty"
                          className="font-bold"
                        >
                          কঠিনতা
                        </FieldLabel>
                        <Select
                          value={difficulty}
                          onValueChange={setDifficulty}
                          disabled={create.isPending}
                        >
                          <SelectTrigger
                            id="preparation-difficulty"
                            className="h-11 w-full rounded-lg text-sm font-semibold"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">মিশ্র</SelectItem>
                              <SelectItem value="1">সহজ</SelectItem>
                              <SelectItem value="3">মাঝারি</SelectItem>
                              <SelectItem value="5">কঠিন</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                  )}
                </>
              )}
            </FieldGroup>

            {renderPlannerOptions()}

            <Button
              type="submit"
              size="lg"
              disabled={
                create.isPending ||
                (kind === "MISTAKES"
                  ? !validCount
                  : !validSubject || (kind === "PRACTICE" && !validCount))
              }
              className="w-full font-extrabold"
            >
              {create.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Plus data-icon="inline-start" aria-hidden="true" />
              )}
              তালিকায় রাখুন
            </Button>
          </form>
        )}

        {kind === "EXAM" && (
          <div className="flex flex-col gap-3">
            {renderPlannerOptions()}
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="পরীক্ষার নাম খুঁজুন"
              ariaLabel="প্রস্তুতিতে পরীক্ষার নাম খুঁজুন"
              className="h-11 rounded-lg"
            />
            {exams.isPending ? (
              <div
                role="status"
                aria-label="পরীক্ষা লোড হচ্ছে"
                className="flex flex-col gap-2 py-2"
              >
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : exams.isSuccess && !exams.data.exams.length ? (
              <p className="py-6 text-center text-sm font-semibold text-muted-foreground">
                কোনো পরীক্ষা পাওয়া যায়নি।
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(exams.data?.exams ?? []).map((exam) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "EXAM", examId: exam.id })
                  )
                  return (
                    <li
                      key={exam.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug font-bold text-pretty text-foreground sm:text-base">
                          {exam.title}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                          {exam.questionCount ?? exam.questionIds.length} প্রশ্ন
                          · {exam.durationMin} মিনিট
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={alreadySaved ? "outline" : "outline-primary"}
                        size="icon"
                        disabled={create.isPending || alreadySaved}
                        onClick={() =>
                          create.mutate({
                            kind: "EXAM",
                            examId: exam.id,
                            ...plannerMeta,
                          })
                        }
                        aria-label={
                          alreadySaved
                            ? `রাখা হয়েছে: ${exam.title}`
                            : `যোগ করুন: ${exam.title}`
                        }
                        className={cn(
                          "size-10 shrink-0 rounded-lg",
                          alreadySaved &&
                            "border-success/40 bg-success-subtle text-success disabled:opacity-100"
                        )}
                      >
                        {alreadySaved ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Plus aria-hidden="true" />
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            <PaginationBar
              pagination={exams.data?.pagination}
              onPageChange={setPage}
              loading={exams.isFetching || create.isPending}
            />
          </div>
        )}

        {kind === "PAPER" && (
          <div className="flex flex-col gap-3">
            {renderPlannerOptions()}
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="বিগত সালের প্রশ্নপত্র খুঁজুন"
              ariaLabel="প্রশ্নব্যাংকের প্রশ্নপত্র খুঁজুন"
              className="h-11 rounded-lg"
            />
            {papers.isPending ? (
              <div
                role="status"
                aria-label="প্রশ্নপত্র লোড হচ্ছে"
                className="flex flex-col gap-2 py-2"
              >
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : papers.isSuccess && !papers.data.papers.length ? (
              <p className="py-6 text-center text-sm font-semibold text-muted-foreground">
                কোনো প্রশ্নপত্র পাওয়া যায়নি।
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(papers.data?.papers ?? []).map((paper) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "PAPER", paperId: paper.id })
                  )
                  return (
                    <li
                      key={paper.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug font-bold text-pretty text-foreground sm:text-base">
                          {paper.title}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                          {paper.folderName} · {paper.questionCount} প্রশ্ন ·{" "}
                          {paper.year}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={alreadySaved ? "outline" : "outline-primary"}
                        size="icon"
                        disabled={create.isPending || alreadySaved}
                        onClick={() =>
                          create.mutate({
                            kind: "PAPER",
                            paperId: paper.id,
                            ...plannerMeta,
                          })
                        }
                        aria-label={
                          alreadySaved
                            ? `রাখা হয়েছে: ${paper.title}`
                            : `যোগ করুন: ${paper.title}`
                        }
                        className={cn(
                          "size-10 shrink-0 rounded-lg",
                          alreadySaved &&
                            "border-success/40 bg-success-subtle text-success disabled:opacity-100"
                        )}
                      >
                        {alreadySaved ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Plus aria-hidden="true" />
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            <PaginationBar
              pagination={papers.data?.pagination}
              onPageChange={setPage}
              loading={papers.isFetching || create.isPending}
            />
          </div>
        )}

        {kind === "REVIEW" && (
          <div className="flex flex-col gap-3">
            {renderPlannerOptions()}
            {decks.isPending ? (
              <div
                role="status"
                aria-label="প্রশ্নের সেট লোড হচ্ছে"
                className="flex flex-col gap-2 py-2"
              >
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : decks.isSuccess && !decks.data.decks.length ? (
              <p className="py-4 text-center text-sm font-semibold text-muted-foreground">
                পছন্দের প্রশ্ন দিয়ে আগে একটি সেট তৈরি করুন।
              </p>
            ) : (
              <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                {(decks.data?.decks ?? []).map((deck) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "REVIEW", deckId: deck.id })
                  )
                  return (
                    <li
                      key={deck.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold wrap-anywhere text-foreground sm:text-base">
                          {deck.name}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                          {deck.totalCards}টি কার্ড
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={alreadySaved ? "outline" : "outline-primary"}
                        size="icon"
                        disabled={create.isPending || alreadySaved}
                        onClick={() =>
                          create.mutate({
                            kind: "REVIEW",
                            deckId: deck.id,
                            ...plannerMeta,
                          })
                        }
                        aria-label={
                          alreadySaved
                            ? `রাখা হয়েছে: ${deck.name}`
                            : `যোগ করুন: ${deck.name}`
                        }
                        className={cn(
                          "size-10 shrink-0 rounded-lg",
                          alreadySaved &&
                            "border-success/40 bg-success-subtle text-success disabled:opacity-100"
                        )}
                      >
                        {alreadySaved ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Plus aria-hidden="true" />
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            <Button asChild variant="outline" className="w-full font-bold">
              <Link href="/practice">
                প্রশ্নের সেট তৈরি বা সাজান
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
