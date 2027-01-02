"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, Check, Plus } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  FilterSearchInput,
  FilterSegmentGroup,
} from "@/components/ui/filter-toolbar"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

type Kind = PreparationCreateInput["kind"]
const KIND_OPTIONS = [
  { value: "STUDY", label: "পড়ব" },
  { value: "EXAM", label: "পরীক্ষা" },
  { value: "PRACTICE", label: "অনুশীলন" },
  { value: "REVIEW", label: "প্রশ্নের সেট" },
]

export function AddPreparationDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: () => void
}) {
  const queryClient = useQueryClient()
  const savedCtx = usePreparationSaved()
  const [kind, setKind] = useState<Kind>("STUDY")
  const [subjectId, setSubjectId] = useState("")
  const [topicId, setTopicId] = useState("ALL")
  const [questionCount, setQuestionCount] = useState("20")
  const [difficulty, setDifficulty] = useState("ALL")
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(`${kind}:${debouncedSearch}`)

  const curriculum = useQuery({
    queryKey: ["preparation-picker", "curriculum"],
    enabled: open && (kind === "STUDY" || kind === "PRACTICE"),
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
  const picker = kind === "EXAM" ? exams : kind === "REVIEW" ? decks : curriculum
  const error = create.error ?? picker.error

  const saveConfiguration = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (
      !validSubject ||
      create.isPending ||
      (kind === "PRACTICE" && !validCount)
    )
      return
    const topic = topicId !== "ALL" ? { topicId } : {}
    if (kind === "STUDY") create.mutate({ kind, subjectId, ...topic })
    else if (kind === "PRACTICE")
      create.mutate({
        kind,
        subjectId,
        ...topic,
        questionCount: Number(questionCount),
        ...(difficulty !== "ALL" ? { difficulty: Number(difficulty) } : {}),
      })
  }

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
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-4 sm:max-w-xl sm:p-5"
        showCloseButton={!create.isPending}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold">
            প্রস্তুতিতে যোগ করুন
          </DialogTitle>
          <DialogDescription>
            একবার বেছে রাখুন, পরে এখান থেকেই শুরু করুন।
          </DialogDescription>
        </DialogHeader>

        <FilterSegmentGroup
          value={kind}
          onValueChange={(value) => {
            setKind(value as Kind)
            setSearch("")
            create.reset()
          }}
          options={KIND_OPTIONS}
          ariaLabel="কী যোগ করবেন"
          className="w-full"
        />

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

        {(kind === "STUDY" || kind === "PRACTICE") && (
          <form onSubmit={saveConfiguration} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="preparation-subject" className="font-bold">
                বিষয়
              </Label>
              <Select
                value={subjectId}
                onValueChange={(value) => {
                  setSubjectId(value)
                  setTopicId("ALL")
                }}
                disabled={
                  curriculum.isPending || create.isPending || curriculum.isError
                }
              >
                <SelectTrigger
                  id="preparation-subject"
                  className="h-12 w-full rounded-xl text-base font-bold"
                >
                  <SelectValue
                    placeholder={
                      curriculum.isPending ? "লোড হচ্ছে…" : "বিষয় বেছে নিন"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {(curriculum.data?.subjects ?? []).map((subject) => (
                    <SelectItem key={subject.id} value={subject.id}>
                      {subject.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {curriculum.isSuccess && !curriculum.data?.subjects.length && (
                <p className="text-sm text-muted-foreground">
                  এখন কোনো বিষয় পাওয়া যাচ্ছে না।
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="preparation-topic" className="font-bold">
                অধ্যায়
              </Label>
              <Select
                value={topicId}
                onValueChange={setTopicId}
                disabled={!validSubject || create.isPending}
              >
                <SelectTrigger
                  id="preparation-topic"
                  className="h-12 w-full rounded-xl font-semibold"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">সব অধ্যায়</SelectItem>
                  {topics.map((topic) => (
                    <SelectItem key={topic.id} value={topic.id}>
                      {topic.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {kind === "PRACTICE" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="preparation-count" className="font-bold">
                    প্রশ্নসংখ্যা
                  </Label>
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
                    aria-describedby="preparation-count-help"
                    className="h-12 rounded-xl text-lg font-extrabold"
                  />
                  <p
                    id="preparation-count-help"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    প্রতি সেশনে ১–১০০টি প্রশ্ন।
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="preparation-difficulty" className="font-bold">
                    কঠিনতা
                  </Label>
                  <Select
                    value={difficulty}
                    onValueChange={setDifficulty}
                    disabled={create.isPending}
                  >
                    <SelectTrigger
                      id="preparation-difficulty"
                      className="h-12 w-full rounded-xl font-semibold"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">মিশ্র</SelectItem>
                      <SelectItem value="1">সহজ</SelectItem>
                      <SelectItem value="3">মাঝারি</SelectItem>
                      <SelectItem value="5">কঠিন</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <Button
              type="submit"
              disabled={
                !validSubject ||
                create.isPending ||
                (kind === "PRACTICE" && !validCount)
              }
              className="mt-1 min-h-12 rounded-xl text-base font-bold"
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
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="পরীক্ষার নাম খুঁজুন"
              ariaLabel="প্রস্তুতিতে পরীক্ষার নাম খুঁজুন"
            />
            {exams.isPending ? (
              <div
                role="status"
                aria-label="পরীক্ষা লোড হচ্ছে"
                className="flex flex-col gap-2.5 py-2"
              >
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : exams.isSuccess && !exams.data.exams.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                কোনো পরীক্ষা পাওয়া যায়নি।
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {(exams.data?.exams ?? []).map((exam) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "EXAM", examId: exam.id })
                  )
                  return (
                    <li key={exam.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-base leading-relaxed font-bold text-pretty">
                          {exam.title}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-muted-foreground tabular-nums">
                          {exam.questionCount ?? exam.questionIds.length} প্রশ্ন
                          · {exam.durationMin} মিনিট
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={create.isPending || alreadySaved}
                        onClick={() =>
                          create.mutate({ kind: "EXAM", examId: exam.id })
                        }
                        aria-label={
                          alreadySaved
                            ? `রাখা হয়েছে: ${exam.title}`
                            : `যোগ করুন: ${exam.title}`
                        }
                        className={cn(
                          "size-11 shrink-0 rounded-xl",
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

        {kind === "REVIEW" && (
          <div className="flex flex-col gap-3">
            {decks.isPending ? (
              <div
                role="status"
                aria-label="প্রশ্নের সেট লোড হচ্ছে"
                className="flex flex-col gap-2.5 py-2"
              >
                {[1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : decks.isSuccess && !decks.data.decks.length ? (
              <p className="py-4 text-sm text-muted-foreground">
                পছন্দের প্রশ্ন দিয়ে আগে একটি সেট তৈরি করুন।
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
                {(decks.data?.decks ?? []).map((deck) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "REVIEW", deckId: deck.id })
                  )
                  return (
                    <li key={deck.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-bold wrap-anywhere">
                          {deck.name}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-muted-foreground tabular-nums">
                          {deck.totalCards}টি কার্ড
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={create.isPending || alreadySaved}
                        onClick={() =>
                          create.mutate({ kind: "REVIEW", deckId: deck.id })
                        }
                        aria-label={
                          alreadySaved
                            ? `রাখা হয়েছে: ${deck.name}`
                            : `যোগ করুন: ${deck.name}`
                        }
                        className={cn(
                          "size-11 shrink-0 rounded-xl",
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
            <Button
              asChild
              variant="outline"
              className="min-h-11 rounded-xl font-bold"
            >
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
