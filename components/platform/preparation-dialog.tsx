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
  Search,
  Target,
  X,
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
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { DatePicker } from "@/components/ui/date-picker"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { ScrollArea } from "@/components/ui/scroll-area"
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
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

type Kind = PreparationCreateInput["kind"]

const KIND_OPTIONS: Array<{
  value: Kind
  label: string
  icon: typeof BookOpen
}> = [
  { value: "STUDY", label: "Study", icon: BookOpen },
  { value: "EXAM", label: "Exam", icon: ClipboardList },
  { value: "PRACTICE", label: "Practice", icon: Target },
  { value: "PAPER", label: "Question Bank", icon: Database },
  { value: "MISTAKES", label: "Mistakes", icon: AlertCircle },
  { value: "REVIEW", label: "Review Deck", icon: Layers },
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
      toast.success("Added to My Preparation.")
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
    <Collapsible
      open={plannerExpanded}
      onOpenChange={setShowPlannerDetails}
      className="flex flex-col gap-3 border-t border-border/60 pt-3 [&_[data-slot=toggle]]:min-h-10 [&_[data-slot=toggle-group-item]]:min-h-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Toggle
            variant="surface"
            size="sm"
            pressed={pinned}
            onPressedChange={setPinned}
            disabled={create.isPending}
          >
            <Pin aria-hidden="true" />
            Focus
          </Toggle>
          <ToggleGroup
            type="single"
            variant="surface"
            size="sm"
            value={
              targetDate === todayIso
                ? todayIso
                : targetDate === tomorrowIso
                  ? tomorrowIso
                  : ""
            }
            onValueChange={(value) => setTargetDate(value)}
            disabled={create.isPending}
            aria-label="Quick date presets"
          >
            <ToggleGroupItem value={todayIso}>Today</ToggleGroupItem>
            <ToggleGroupItem value={tomorrowIso}>Tomorrow</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="xs" className="min-h-10 rounded-lg font-semibold">
            <Calendar data-icon="inline-start" aria-hidden="true" />
            Date &amp; Note
            <ChevronDown
              data-icon="inline-end"
              aria-hidden="true"
              className={cn(
                "transition-transform duration-150",
                plannerExpanded && "rotate-180"
              )}
            />
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent>
        <FieldGroup className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="prep-add-date" className="sr-only">
              Target Date
            </FieldLabel>
            <DatePicker
              id="prep-add-date"
              value={targetDate}
              onChange={setTargetDate}
              disabled={create.isPending}
              placeholder="Pick a date"
              aria-label="Target date"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="prep-add-note" className="sr-only">
              Personal Note
            </FieldLabel>
            <Input
              id="prep-add-note"
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={create.isPending}
              placeholder="Short note (optional)"
            />
          </Field>
        </FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  )

  const renderSearchField = (placeholder: string, ariaLabel: string) => (
    <InputGroup className="h-10 border-border bg-card shadow-2xs">
      <InputGroupAddon align="inline-start">
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
      />
      {search && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Clear search"
            onClick={() => setSearch("")}
          >
            <X aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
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
        className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto rounded-2xl p-4 sm:max-w-xl sm:p-6 [&_[data-slot=field-label]]:text-sm [&_[data-slot=field-label]]:font-bold [&_[data-slot=select-trigger]]:h-12 [&_[data-slot=select-trigger]]:rounded-xl [&_[data-slot=select-trigger]]:text-base [&_[data-slot=select-trigger]]:font-semibold [&_[data-slot=input]]:h-12 [&_[data-slot=input]]:rounded-xl"
        showCloseButton={!create.isPending}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl font-extrabold tracking-tight">Add to Preparation</DialogTitle>
          <DialogDescription>
            Choose what to study or practise next.
          </DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="surface"
          size="lg"
          value={kind}
          onValueChange={(value) => {
            if (value) {
              setKind(value as Kind)
              setSearch("")
              create.reset()
            }
          }}
          aria-label="Select item type"
          className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {KIND_OPTIONS.map((option) => {
            const Icon = option.icon
            return (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-h-12 w-full justify-start gap-2 rounded-xl px-3 text-sm font-bold data-[state=on]:border-primary/60 data-[state=on]:bg-accent/60 data-[state=on]:text-accent-text"
              >
                <Icon aria-hidden="true" />
                <span className="truncate">{option.label}</span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>

        {error && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>
              {error instanceof Error ? error.message : "Could not load items."}
            </AlertDescription>
            {picker.isError && (
              <AlertAction>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => void picker.refetch()}
                >
                  Try Again
                </Button>
              </AlertAction>
            )}
          </Alert>
        )}

        {(kind === "STUDY" || kind === "PRACTICE" || kind === "MISTAKES") && (
          <form onSubmit={saveConfiguration} className="flex flex-col gap-4">
            <FieldGroup className="gap-4">
              {kind === "MISTAKES" ? (
                <>
                  <Field>
                    <FieldLabel htmlFor="preparation-mistake-subject">
                      Subject (optional)
                    </FieldLabel>
                    <Select
                      value={mistakeSubjectId}
                      onValueChange={setMistakeSubjectId}
                      disabled={curriculum.isPending || create.isPending}
                    >
                      <SelectTrigger
                        id="preparation-mistake-subject"
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">
                            Mistakes from all subjects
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
                    <FieldLabel htmlFor="preparation-count">
                      Questions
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
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field>
                    <FieldLabel htmlFor="preparation-subject">
                      Subject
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
                        className="w-full"
                      >
                        <SelectValue
                          placeholder={
                            curriculum.isPending
                              ? "Loading…"
                              : "Select a subject"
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
                          No subjects available right now.
                        </FieldDescription>
                      )}
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="preparation-topic">Topic</FieldLabel>
                    <Select
                      value={topicId}
                      onValueChange={setTopicId}
                      disabled={!validSubject || create.isPending}
                    >
                      <SelectTrigger id="preparation-topic" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Topics</SelectItem>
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
                        <FieldLabel htmlFor="preparation-count">
                          Questions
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
                        />
                        <FieldDescription id="preparation-count-help">
                          1–100 questions per session.
                        </FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="preparation-difficulty">
                          Difficulty
                        </FieldLabel>
                        <Select
                          value={difficulty}
                          onValueChange={setDifficulty}
                          disabled={create.isPending}
                        >
                          <SelectTrigger
                            id="preparation-difficulty"
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">Mixed</SelectItem>
                              <SelectItem value="1">Easy</SelectItem>
                              <SelectItem value="3">Medium</SelectItem>
                              <SelectItem value="5">Hard</SelectItem>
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
              disabled={
                create.isPending ||
                (kind === "MISTAKES"
                  ? !validCount
                  : !validSubject || (kind === "PRACTICE" && !validCount))
              }
              className="min-h-12 w-full rounded-xl text-base font-extrabold"
            >
              {create.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Plus data-icon="inline-start" aria-hidden="true" />
              )}
              Add to List
            </Button>
          </form>
        )}

        {kind === "EXAM" && (
          <div className="flex flex-col gap-3">
            {renderPlannerOptions()}
            {renderSearchField("Search exams…", "Search exams to add")}
            {exams.isPending ? (
              <ItemGroup role="status" aria-label="Loading exams">
                {[1, 2, 3].map((idx) => (
                  <Item key={idx} variant="outline" size="sm">
                    <ItemContent>
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/3" />
                    </ItemContent>
                    <ItemActions>
                      <Skeleton className="size-9" />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : exams.isSuccess && !exams.data.exams.length ? (
              <Empty className="py-6">
                <EmptyHeader>
                  <EmptyTitle>No exams found</EmptyTitle>
                  <EmptyDescription>
                    Try searching with a different keyword.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ItemGroup>
                {(exams.data?.exams ?? []).map((exam) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "EXAM", examId: exam.id })
                  )
                  return (
                    <Item key={exam.id} variant="outline" size="sm">
                      <ItemContent>
                        <ItemTitle className="text-sm sm:text-base">
                          {exam.title}
                        </ItemTitle>
                        <ItemDescription className="tabular-nums">
                          {exam.questionCount ?? exam.questionIds.length} Qs ·{" "}
                          {exam.durationMin} min
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        {alreadySaved ? (
                          <Badge variant="success">
                            <Check aria-hidden="true" />
                            Saved
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            variant="outline-primary"
                            size="icon-sm"
                            disabled={create.isPending}
                            onClick={() =>
                              create.mutate({
                                kind: "EXAM",
                                examId: exam.id,
                                ...plannerMeta,
                              })
                            }
                            aria-label={`Add: ${exam.title}`}
                          >
                            <Plus aria-hidden="true" />
                          </Button>
                        )}
                      </ItemActions>
                    </Item>
                  )
                })}
              </ItemGroup>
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
            {renderSearchField(
              "Search past question papers…",
              "Search question bank papers"
            )}
            {papers.isPending ? (
              <ItemGroup role="status" aria-label="Loading question papers">
                {[1, 2, 3].map((idx) => (
                  <Item key={idx} variant="outline" size="sm">
                    <ItemContent>
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/3" />
                    </ItemContent>
                    <ItemActions>
                      <Skeleton className="size-9" />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : papers.isSuccess && !papers.data.papers.length ? (
              <Empty className="py-6">
                <EmptyHeader>
                  <EmptyTitle>No question papers found</EmptyTitle>
                  <EmptyDescription>
                    Try another exam title or year.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ItemGroup>
                {(papers.data?.papers ?? []).map((paper) => {
                  const alreadySaved = Boolean(
                    savedCtx?.isActiveSaved({ kind: "PAPER", paperId: paper.id })
                  )
                  return (
                    <Item key={paper.id} variant="outline" size="sm">
                      <ItemContent>
                        <ItemTitle className="text-sm sm:text-base">
                          {paper.title}
                        </ItemTitle>
                        <ItemDescription className="tabular-nums">
                          {paper.folderName} · {paper.questionCount} Qs ·{" "}
                          {paper.year}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        {alreadySaved ? (
                          <Badge variant="success">
                            <Check aria-hidden="true" />
                            Saved
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            variant="outline-primary"
                            size="icon-sm"
                            disabled={create.isPending}
                            onClick={() =>
                              create.mutate({
                                kind: "PAPER",
                                paperId: paper.id,
                                ...plannerMeta,
                              })
                            }
                            aria-label={`Add: ${paper.title}`}
                          >
                            <Plus aria-hidden="true" />
                          </Button>
                        )}
                      </ItemActions>
                    </Item>
                  )
                })}
              </ItemGroup>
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
              <ItemGroup role="status" aria-label="Loading review decks">
                {[1, 2, 3].map((idx) => (
                  <Item key={idx} variant="outline" size="sm">
                    <ItemContent>
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-1/4" />
                    </ItemContent>
                    <ItemActions>
                      <Skeleton className="size-9" />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : decks.isSuccess && !decks.data.decks.length ? (
              <Empty className="py-6">
                <EmptyHeader>
                  <EmptyTitle>No review decks yet</EmptyTitle>
                  <EmptyDescription>
                    Create a flashcard deck from your saved questions first.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ScrollArea className="max-h-72">
                <ItemGroup>
                  {(decks.data?.decks ?? []).map((deck) => {
                    const alreadySaved = Boolean(
                      savedCtx?.isActiveSaved({
                        kind: "REVIEW",
                        deckId: deck.id,
                      })
                    )
                    return (
                      <Item key={deck.id} variant="outline" size="sm">
                        <ItemContent>
                          <ItemTitle className="text-sm sm:text-base">
                            {deck.name}
                          </ItemTitle>
                          <ItemDescription className="tabular-nums">
                            {deck.totalCards} cards
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          {alreadySaved ? (
                            <Badge variant="success">
                              <Check aria-hidden="true" />
                              Saved
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              variant="outline-primary"
                              size="icon-sm"
                              disabled={create.isPending}
                              onClick={() =>
                                create.mutate({
                                  kind: "REVIEW",
                                  deckId: deck.id,
                                  ...plannerMeta,
                                })
                              }
                              aria-label={`Add: ${deck.name}`}
                            >
                              <Plus aria-hidden="true" />
                            </Button>
                          )}
                        </ItemActions>
                      </Item>
                    )
                  })}
                </ItemGroup>
              </ScrollArea>
            )}
            <Button asChild variant="outline" className="w-full">
              <Link href="/practice">
                Create or Manage Review Decks
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
