"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import Link from "next/link"
import { ManualCardDialog } from "@/components/platform/anki-deck-dialogs"
import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { FilterSearchInput } from "@/components/ui/filter-toolbar"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import type {
  BrowseDeckCardItem,
  DeckCardState,
  DeckOverviewPayload,
  StudyDeckSummary,
} from "@/types/study-deck"
import {
  Clock,
  FolderInput,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Settings,
  FilePlus2,
  Trash2,
} from "lucide-react"

export type ZenNavTab = "decks" | "add" | "browse" | "stats" | "saved"

/**
 * Shared floating capsule top navigation for every Spaced Review v4 screen.
 * Guarantees exact geometry, zero double borders, and zero jump when switching
 * between Decks, Study Focus, Add, Browse, Stats, and Saved.
 */
export function ZenTopNav({
  activeTab,
  savedCount = 0,
  pendingCount = 0,
  syncing = false,
  onSelectTab,
  onSync,
  onOpenSettings,
}: {
  activeTab: ZenNavTab
  savedCount?: number
  pendingCount?: number
  syncing?: boolean
  onSelectTab: (tab: ZenNavTab) => void
  onSync: () => void
  onOpenSettings?: () => void
}) {
  const triggerClass =
    "h-8 flex-none rounded-full border-0 px-3.5 text-[13px] font-semibold text-muted-foreground shadow-none after:hidden hover:text-foreground data-[state=active]:bg-accent data-[state=active]:font-bold data-[state=active]:text-accent-text data-[state=active]:shadow-none sm:px-4 sm:text-sm"

  return (
    <div className="flex w-full justify-center">
      <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-surface-elevated p-1 shadow-xs">
        <Tabs
          value={activeTab}
          onValueChange={(next) => onSelectTab(next as ZenNavTab)}
          aria-label="Spaced Review views"
        >
          <TabsList className="min-h-0 gap-0.5 rounded-full border-0 bg-transparent p-0">
            <TabsTrigger value="decks" className={triggerClass}>
              Decks
            </TabsTrigger>
            <TabsTrigger value="add" className={triggerClass}>
              Add
            </TabsTrigger>
            <TabsTrigger value="browse" className={triggerClass}>
              Browse
            </TabsTrigger>
            <TabsTrigger value="stats" className={triggerClass}>
              Stats
            </TabsTrigger>
            <TabsTrigger value="saved" className={triggerClass}>
              {savedCount > 0 ? `Saved (${savedCount})` : "Saved"}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <button
          type="button"
          disabled={syncing}
          onClick={onSync}
          aria-label={
            pendingCount > 0
              ? `Sync ${pendingCount} pending review${pendingCount === 1 ? "" : "s"}`
              : "Sync decks and reviews"
          }
          className={cn(
            "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-60 sm:text-sm",
            pendingCount > 0
              ? "bg-warning-subtle text-foreground hover:bg-warning-subtle/80"
              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          )}
        >
          <RefreshCw
            className={cn("size-3.5", syncing && "animate-spin")}
            aria-hidden="true"
          />
          {pendingCount > 0 ? `Sync (${pendingCount})` : "Sync"}
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Study and sync settings"
            title="Study & Sync Settings"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <Settings className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}

function formatDueLabel(nextReviewAtMs: number): string {
  const diffMs = nextReviewAtMs - Date.now()
  if (diffMs <= 0) return "Today"
  const days = Math.ceil(diffMs / 86_400_000)
  if (days <= 1) return "Tomorrow"
  return `In ${days}d`
}

function formatDeckDisplay(name: string): string {
  return name.replaceAll("::", " / ")
}

const STATE_LABEL: Record<
  DeckCardState,
  { label: string; className: string }
> = {
  NEW: { label: "New", className: "text-primary" },
  RELEARN: { label: "Learn", className: "text-destructive-text" },
  DUE: { label: "Due", className: "text-success" },
  MASTERED: { label: "Mature", className: "text-muted-foreground" },
}

// ─────────────────────────────────────────────────────────────────────────────
// 07d — ADD CARD (Minimal single-column composer)
// ─────────────────────────────────────────────────────────────────────────────
export function ZenAddCardView({
  decks,
  defaultDeckId,
  onClose,
  onCreateDeck,
}: {
  decks: StudyDeckSummary[]
  defaultDeckId?: string
  onClose: () => void
  onCreateDeck: () => void
}) {
  const queryClient = useQueryClient()
  const [deckId, setDeckId] = useState<string>(
    defaultDeckId || decks[0]?.id || ""
  )
  const [front, setFront] = useState("")
  const [back, setBack] = useState("")
  const [note, setNote] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  const resolvedDeckId = decks.some((d) => d.id === deckId)
    ? deckId
    : (decks[0]?.id ?? "")

  const addMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/decks/${encodeURIComponent(resolvedDeckId)}/cards`, {
        mode: "MANUAL",
        front: front.trim(),
        back: back.trim(),
        note: note.trim(),
      })
    },
    onMutate: () => setErrorMsg(""),
    onSuccess: () => {
      setFront("")
      setBack("")
      setNote("")
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success("Card added to deck")
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not save card."
      )
    },
  })

  if (decks.length === 0) {
    return (
      <Empty
        className={cn(
          CARD_SURFACE_CLASS,
          "mx-auto w-full max-w-2xl border-dashed p-10"
        )}
      >
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Layers aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Create a deck first</EmptyTitle>
          <EmptyDescription>
            Choose a deck to organize your flashcards and mnemonics.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            type="button"
            onClick={onCreateDeck}
            className="rounded-full px-6"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Create Deck
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!front.trim() || !back.trim()) {
      setErrorMsg("Both Front and Back are required.")
      return
    }
    if (!resolvedDeckId) {
      setErrorMsg("Please select a deck.")
      return
    }
    addMutation.mutate()
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-2xl flex-col gap-5"
    >
      <div className={cn(CARD_SURFACE_CLASS, "p-6 sm:p-7")}>
        <FieldGroup className="gap-5">
          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel
                htmlFor="zen-card-deck"
                className="text-xs font-bold text-muted-foreground"
              >
                Deck
              </FieldLabel>
              <button
                type="button"
                onClick={onCreateDeck}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                New deck
              </button>
            </div>
            <Select value={resolvedDeckId} onValueChange={setDeckId}>
              <SelectTrigger id="zen-card-deck" className="h-10 rounded-xl">
                <SelectValue placeholder="Select deck" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {decks.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {formatDeckDisplay(d.name)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field data-invalid={Boolean(errorMsg && !front.trim()) || undefined}>
            <FieldLabel
              htmlFor="zen-card-front"
              className="text-xs font-bold text-muted-foreground"
            >
              Front
            </FieldLabel>
            <Textarea
              id="zen-card-front"
              value={front}
              onChange={(e) => {
                setFront(e.target.value)
                if (errorMsg) setErrorMsg("")
              }}
              rows={3}
              placeholder="Write your question or prompt..."
              aria-invalid={Boolean(errorMsg && !front.trim()) || undefined}
              className="rounded-xl text-sm leading-relaxed"
            />
          </Field>

          <Field data-invalid={Boolean(errorMsg && !back.trim()) || undefined}>
            <FieldLabel
              htmlFor="zen-card-back"
              className="text-xs font-bold text-muted-foreground"
            >
              Back (Answer &amp; Mnemonic)
            </FieldLabel>
            <Textarea
              id="zen-card-back"
              value={back}
              onChange={(e) => {
                setBack(e.target.value)
                if (errorMsg) setErrorMsg("")
              }}
              rows={4}
              placeholder="Main answer or memorable shortcut..."
              aria-invalid={Boolean(errorMsg && !back.trim()) || undefined}
              className="rounded-xl text-sm leading-relaxed"
            />
          </Field>

          <Field>
            <FieldLabel
              htmlFor="zen-card-note"
              className="text-xs font-bold text-muted-foreground"
            >
              Extra Note (Optional)
            </FieldLabel>
            <Textarea
              id="zen-card-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Rule, source exam, or example list..."
              className="rounded-xl text-sm leading-relaxed"
            />
          </Field>

          {errorMsg && <FieldError>{errorMsg}</FieldError>}
        </FieldGroup>
      </div>

      <div className="flex items-center justify-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="rounded-full bg-surface-elevated px-6 font-semibold shadow-xs"
        >
          Close
        </Button>
        <Button
          type="submit"
          disabled={addMutation.isPending}
          className="rounded-full px-7 font-bold shadow-xs"
        >
          {addMutation.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Plus data-icon="inline-start" aria-hidden="true" />
          )}
          Add Card
        </Button>
      </div>
    </form>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 07e — BROWSE CARDS (Minimal left filter rail + hairline table)
// ─────────────────────────────────────────────────────────────────────────────
type BrowseFilter = "ALL" | "DUE" | "RELEARN" | "NEW" | "MASTERED"

export function ZenBrowseCardsView({
  decks,
  onOpenDeckStudy,
}: {
  decks: StudyDeckSummary[]
  onOpenDeckStudy: (deckId: string) => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [stateFilter, setStateFilter] = useState<BrowseFilter>("ALL")
  const [deckFilter, setDeckFilter] = useState<string>("ALL")
  const [editingCard, setEditingCard] = useState<BrowseDeckCardItem | null>(
    null
  )

  const deleteCardMutation = useMutation({
    mutationFn: async (card: BrowseDeckCardItem) => {
      await api.delete(
        `/decks/${encodeURIComponent(card.deckId)}/cards/${encodeURIComponent(card.id)}`
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success("Card removed")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not delete card."
      )
    },
  })

  const moveCardMutation = useMutation({
    mutationFn: async ({
      card,
      targetDeckId,
    }: {
      card: BrowseDeckCardItem
      targetDeckId: string
    }) => {
      const res = await api.patch(
        `/decks/${encodeURIComponent(card.deckId)}/cards/${encodeURIComponent(card.id)}`,
        { targetDeckId }
      )
      return res.message
    },
    onSuccess: (msg) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success(msg || "Card moved")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not move card."
      )
    },
  })

  const overviewQuery = useQuery({
    queryKey: queryKeys.decks.overview(true),
    queryFn: async ({ signal }) => {
      const res = await api.get<DeckOverviewPayload>(
        "/decks/overview?includeCards=1",
        { signal }
      )
      return res.data
    },
    staleTime: 30_000,
  })

  const allCards = useMemo(
    () => overviewQuery.data?.cards ?? [],
    [overviewQuery.data?.cards]
  )

  const counts = useMemo(() => {
    const out = { ALL: allCards.length, DUE: 0, RELEARN: 0, NEW: 0, MASTERED: 0 }
    for (const c of allCards) {
      out[c.cardState] += 1
    }
    return out
  }, [allCards])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allCards.filter((c) => {
      if (stateFilter !== "ALL" && c.cardState !== stateFilter) return false
      if (deckFilter !== "ALL" && c.deckId !== deckFilter) return false
      if (!q) return true
      return (
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.deckName.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q)
      )
    })
  }, [allCards, search, stateFilter, deckFilter])

  if (overviewQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <QueryErrorAlert
          title="Could not load card library"
          description="Please try refreshing the browse view."
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 grid-cols-1 gap-4 lg:grid-cols-[224px_minmax(0,1fr)]">
      {/* Left slim filter rail (horizontal scroll strip on mobile) */}
      <aside
        aria-label="Card filters"
        className={cn(
          CARD_SURFACE_CLASS,
          "flex h-fit flex-row gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible lg:p-3"
        )}
      >
        {(
          [
            { key: "ALL", label: "All Cards", count: counts.ALL, icon: Layers, tone: "" },
            { key: "DUE", label: "Due Today", count: counts.DUE, icon: Clock, tone: "text-success" },
            { key: "RELEARN", label: "Learning", count: counts.RELEARN, icon: Clock, tone: "text-destructive-text" },
            { key: "NEW", label: "New", count: counts.NEW, icon: FilePlus2, tone: "text-primary" },
            { key: "MASTERED", label: "Mature", count: counts.MASTERED, icon: Layers, tone: "text-muted-foreground" },
          ] as const
        ).map(({ key, label, count, icon: Icon, tone }) => {
          const active = stateFilter === key && deckFilter === "ALL"
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStateFilter(key)
                setDeckFilter("ALL")
              }}
              className={cn(
                "flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs whitespace-nowrap transition-colors lg:w-full",
                active
                  ? "bg-accent font-bold text-accent-text"
                  : "font-semibold text-foreground hover:bg-muted/70"
              )}
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              <span className={cn("shrink-0 tabular-nums", !active && tone)}>
                {count}
              </span>
            </button>
          )
        })}

        {decks.length > 0 && (
          <div className="hidden flex-col gap-0.5 pt-2 lg:flex">
            <div className="mb-1 border-t border-border/70 px-3 pt-2.5 text-[11px] font-bold text-muted-foreground">
              Decks
            </div>
            <div className="flex max-h-60 flex-col gap-0.5 overflow-y-auto">
              {decks.map((d) => {
                const active = deckFilter === d.id
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDeckFilter(d.id)
                      setStateFilter("ALL")
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs transition-colors",
                      active
                        ? "bg-accent font-bold text-accent-text"
                        : "font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    )}
                  >
                    <span className="truncate">
                      {formatDeckDisplay(d.name)}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {d.totalCards}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </aside>

      {/* Right search + single hairline table card */}
      <div className="flex min-w-0 flex-col gap-3">
        {overviewQuery.data?.activeLiveExam && (
          <Alert className="rounded-2xl border-warning/35 bg-warning-subtle/70">
            <Lock className="text-warning" aria-hidden="true" />
            <AlertTitle className="text-sm font-bold text-foreground">
              MCQ cards paused during live exam
            </AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Only custom flashcards are shown while{" "}
                {overviewQuery.data.activeLiveExam.title} is in progress.
              </span>
              <Button asChild size="xs" variant="outline" className="rounded-full">
                <Link href={`/exams/${overviewQuery.data.activeLiveExam.examId}`}>
                  Resume exam
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <FilterSearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search front, answer, or deck..."
          ariaLabel="Browse cards"
          className="rounded-full"
        />

        {overviewQuery.isPending ? (
          <div
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-2 p-4")}
            role="status"
            aria-label="Loading cards"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Empty
            className={cn(
              CARD_SURFACE_CLASS,
              "border-dashed p-10"
            )}
          >
            <EmptyHeader>
              <EmptyTitle>No cards found</EmptyTitle>
              <EmptyDescription>
                {allCards.length === 0
                  ? "Add a flashcard or import MCQs to populate your library."
                  : "Try clearing your search or selecting another filter."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className={cn(CARD_SURFACE_CLASS, "overflow-hidden")}>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">Front</TableHead>
                    <TableHead className="w-52">Deck</TableHead>
                    <TableHead className="w-24">Due</TableHead>
                    <TableHead className="w-20">Interval</TableHead>
                    <TableHead className="w-20 text-right">State</TableHead>
                    <TableHead className="w-12 pr-4 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((card) => {
                    const st = STATE_LABEL[card.cardState]
                    const otherDecks = decks.filter((d) => d.id !== card.deckId)
                    return (
                      <TableRow
                        key={card.id}
                        className="cursor-pointer transition-colors hover:bg-muted/45"
                        onClick={() => {
                          if (card.kind === "CUSTOM") setEditingCard(card)
                          else onOpenDeckStudy(card.deckId)
                        }}
                      >
                        <TableCell className="max-w-sm truncate py-3.5 pl-5 text-sm font-semibold text-foreground">
                          {card.front}
                        </TableCell>
                        <TableCell className="max-w-52 truncate py-3.5 text-xs font-medium text-muted-foreground">
                          {formatDeckDisplay(card.deckName)}
                        </TableCell>
                        <TableCell className="py-3.5 text-xs font-semibold tabular-nums">
                          {formatDueLabel(card.nextReviewAtMs)}
                        </TableCell>
                        <TableCell className="py-3.5 text-xs font-medium text-muted-foreground tabular-nums">
                          {card.intervalDays > 0
                            ? `${card.intervalDays}d`
                            : "<1d"}
                        </TableCell>
                        <TableCell className="py-3.5 text-right">
                          <span className={cn("text-xs font-bold", st.className)}>
                            {st.label}
                          </span>
                        </TableCell>
                        <TableCell
                          className="py-3.5 pr-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Card actions"
                                className="rounded-full"
                              >
                                <MoreHorizontal aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="w-48 rounded-xl p-1"
                            >
                              <DropdownMenuGroup>
                                <DropdownMenuItem
                                  onClick={() => onOpenDeckStudy(card.deckId)}
                                >
                                  <Play aria-hidden="true" />
                                  Study deck
                                </DropdownMenuItem>
                                {card.kind === "CUSTOM" && (
                                  <DropdownMenuItem
                                    onClick={() => setEditingCard(card)}
                                  >
                                    <Pencil aria-hidden="true" />
                                    Edit card
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuGroup>
                              {otherDecks.length > 0 && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuGroup>
                                    <DropdownMenuLabel className="text-[11px]">
                                      Move to deck
                                    </DropdownMenuLabel>
                                    {otherDecks.slice(0, 6).map((target) => (
                                      <DropdownMenuItem
                                        key={target.id}
                                        disabled={moveCardMutation.isPending}
                                        onClick={() =>
                                          moveCardMutation.mutate({
                                            card,
                                            targetDeckId: target.id,
                                          })
                                        }
                                      >
                                        <FolderInput aria-hidden="true" />
                                        <span className="truncate">
                                          {formatDeckDisplay(target.name)}
                                        </span>
                                      </DropdownMenuItem>
                                    ))}
                                  </DropdownMenuGroup>
                                </>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuGroup>
                                <DropdownMenuItem
                                  variant="destructive"
                                  disabled={deleteCardMutation.isPending}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        "Remove this card from its deck?"
                                      )
                                    ) {
                                      deleteCardMutation.mutate(card)
                                    }
                                  }}
                                >
                                  <Trash2 aria-hidden="true" />
                                  Delete card
                                </DropdownMenuItem>
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <p className="text-center text-xs font-medium text-muted-foreground">
          Showing {filtered.length} of{" "}
          {overviewQuery.data?.cardCounts.totalCards ?? allCards.length} cards —
          click any row to edit or study
        </p>
      </div>

      {editingCard && (
        <ManualCardDialog
          open={Boolean(editingCard)}
          onOpenChange={(open) => {
            if (!open) setEditingCard(null)
          }}
          deckId={editingCard.deckId}
          editingCard={editingCard}
        />
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 07f — STATS (Calm real retention summary)
// ─────────────────────────────────────────────────────────────────────────────
export function ZenStatsView() {
  const overviewQuery = useQuery({
    queryKey: queryKeys.decks.overview(false),
    queryFn: async ({ signal }) => {
      const res = await api.get<DeckOverviewPayload>("/decks/overview", {
        signal,
      })
      return res.data
    },
    staleTime: 30_000,
  })

  if (overviewQuery.isPending) {
    return (
      <div
        className="mx-auto flex w-full max-w-4xl flex-col gap-5"
        role="status"
        aria-label="Loading stats"
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-[20px]" />
          ))}
        </div>
        <Skeleton className="h-32 rounded-[20px]" />
        <Skeleton className="h-60 rounded-[20px]" />
      </div>
    )
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <QueryErrorAlert
          title="Could not load review statistics"
          description="Please try again."
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    )
  }

  const { today, cardCounts, futureDue, retentionPct } = overviewQuery.data
  const studyMinutes = (today.studySec / 60).toFixed(1)
  const total = Math.max(1, cardCounts.totalCards)
  const maxDue = Math.max(1, ...futureDue.map((d) => d.count))
  const avgFutureDue = Math.round(
    futureDue.reduce((s, d) => s + d.count, 0) / Math.max(1, futureDue.length)
  )

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {/* Today 4-metric strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {[
          {
            label: "Reviewed Today",
            value: String(today.reviewedCount),
            sub: "cards",
            tone: "text-foreground",
          },
          {
            label: "Study Time",
            value: studyMinutes,
            sub: "minutes",
            tone: "text-foreground",
          },
          {
            label: "Avg Speed",
            value: today.avgSecPerCard > 0 ? `${today.avgSecPerCard}s` : "—",
            sub: today.avgSecPerCard > 0 ? "per card" : "no sessions",
            tone: "text-foreground",
          },
          {
            label: "Retention",
            value: retentionPct !== null ? `${retentionPct}%` : "—",
            sub: retentionPct !== null ? "last 30d" : "no ratings yet",
            tone:
              retentionPct !== null ? "text-success" : "text-muted-foreground",
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-1 px-5 py-4")}
          >
            <span className="text-xs font-semibold text-muted-foreground">
              {metric.label}
            </span>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span
                className={cn(
                  "font-display text-2xl font-extrabold tracking-tight tabular-nums",
                  metric.tone
                )}
              >
                {metric.value}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                {metric.sub}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Card Counts segmented bar */}
      <section className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-4 p-5 sm:p-6")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-extrabold tracking-tight text-foreground">
            Card Counts
          </h2>
          <Badge variant="outline" className="tabular-nums">
            {cardCounts.totalCards} total
          </Badge>
        </div>

        <div className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted/60">
          {cardCounts.newCount > 0 && (
            <div
              className="h-full rounded-sm bg-primary"
              style={{ width: `${(cardCounts.newCount / total) * 100}%` }}
              title={`New: ${cardCounts.newCount}`}
            />
          )}
          {cardCounts.learningCount > 0 && (
            <div
              className="h-full rounded-sm bg-destructive"
              style={{ width: `${(cardCounts.learningCount / total) * 100}%` }}
              title={`Learning: ${cardCounts.learningCount}`}
            />
          )}
          {cardCounts.youngCount > 0 && (
            <div
              className="h-full rounded-sm bg-warning"
              style={{ width: `${(cardCounts.youngCount / total) * 100}%` }}
              title={`Young: ${cardCounts.youngCount}`}
            />
          )}
          {cardCounts.matureCount > 0 && (
            <div
              className="h-full rounded-sm bg-success"
              style={{ width: `${(cardCounts.matureCount / total) * 100}%` }}
              title={`Mature: ${cardCounts.matureCount}`}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          {[
            { label: "New", count: cardCounts.newCount, dot: "bg-primary" },
            {
              label: "Learning",
              count: cardCounts.learningCount,
              dot: "bg-destructive",
            },
            {
              label: "Young",
              count: cardCounts.youngCount,
              dot: "bg-warning",
            },
            {
              label: "Mature",
              count: cardCounts.matureCount,
              dot: "bg-success",
            },
          ].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-2">
              <span
                className={cn("size-2.5 rounded-full", item.dot)}
                aria-hidden="true"
              />
              <span className="font-medium text-muted-foreground">
                {item.label}
              </span>
              <span className="font-bold text-foreground tabular-nums">
                {item.count}
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Future Due 7-Day Bar Chart (fixed inner flex-1 plot so labels never clip!) */}
      <section className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-5 p-5 sm:p-6")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-extrabold tracking-tight text-foreground">
            Future Due (Next 7 Days)
          </h2>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            Average: {avgFutureDue} cards / day
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:gap-4">
          {futureDue.map((day) => {
            const pct =
              day.count > 0
                ? Math.max(10, Math.round((day.count / maxDue) * 100))
                : 3
            return (
              <div
                key={day.dayLabel}
                className="flex h-44 flex-col items-center gap-2"
              >
                <span
                  className={cn(
                    "text-xs font-bold tabular-nums",
                    day.isToday ? "text-success" : "text-muted-foreground"
                  )}
                >
                  {day.count}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className={cn(
                      "w-full max-w-11 rounded-t-lg transition-all",
                      day.count === 0
                        ? "bg-muted"
                        : day.isToday
                          ? "bg-success"
                          : "bg-primary/75"
                    )}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {day.dayLabel}
                </span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
