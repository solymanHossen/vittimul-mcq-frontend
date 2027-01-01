"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import {
  DeckFormDialog,
  ImportQuestionsDialog,
  ManualCardDialog,
} from "@/components/platform/anki-deck-dialogs"
import { AnkiDeckStudy } from "@/components/platform/anki-deck-study"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type {
  DeckCardState,
  StudyDeckCardItem,
  StudyDeckSummary,
} from "@/types/study-deck"
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FilterX,
  FolderInput,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  RefreshCw,
  ChevronDown,
  Trash2,
} from "lucide-react"

type CardStateFilter = "ALL" | DeckCardState

const STATE_PILL: Record<DeckCardState, { label: string; className: string }> =
  {
    NEW: {
      label: "New",
      className: "border border-primary/25 bg-accent text-accent-text",
    },
    RELEARN: {
      label: "Learn",
      className:
        "border border-destructive/25 bg-destructive-subtle text-destructive-text",
    },
    DUE: {
      label: "Due",
      className: "border border-success/25 bg-success-subtle text-success",
    },
    MASTERED: {
      label: "Mastered",
      className: "border border-border bg-muted text-muted-foreground",
    },
  }

export function AnkiDeckWorkspace({
  deckId,
  allDecks,
  initialStudying = false,
  initialStudyAll = false,
  onBack,
  onDeleted,
}: {
  deckId: string
  allDecks: StudyDeckSummary[]
  initialStudying?: boolean
  initialStudyAll?: boolean
  onBack: () => void
  onDeleted: () => void
}) {
  const queryClient = useQueryClient()
  const [studying, setStudying] = useState(initialStudying)
  const [studyAll, setStudyAll] = useState(initialStudyAll)
  const [search, setSearch] = useState("")
  const [stateFilter, setStateFilter] = useState<CardStateFilter>("ALL")
  const debouncedSearch = useDebouncedValue(search.trim(), 250)

  const [addCardOpen, setAddCardOpen] = useState(false)
  const [editingCard, setEditingCard] = useState<StudyDeckCardItem | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [editDeckOpen, setEditDeckOpen] = useState(false)

  const detailQuery = useQuery({
    queryKey: queryKeys.decks.detail(deckId, {
      view: "cards",
      q: debouncedSearch,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ view: "cards" })
      if (debouncedSearch) params.set("q", debouncedSearch)
      const res = await api.get<{
        deck: StudyDeckSummary
        cards: StudyDeckCardItem[]
      }>(`/decks/${encodeURIComponent(deckId)}?${params.toString()}`, {
        signal,
      })
      return res.data
    },
    enabled: !studying,
    staleTime: 30_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  })

  const deleteCardMutation = useMutation({
    mutationFn: async (cardId: string) => {
      await api.delete(
        `/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(cardId)}`
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success("Card removed")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not remove card."
      )
    },
  })

  const moveCardMutation = useMutation({
    mutationFn: async (payload: { cardId: string; targetDeckId: string }) => {
      const res = await api.patch(
        `/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(payload.cardId)}`,
        { targetDeckId: payload.targetDeckId }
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

  const deleteDeckMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/decks/${encodeURIComponent(deckId)}`)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success("Deck deleted")
      onDeleted()
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not delete deck."
      )
    },
  })

  const deck = detailQuery.data?.deck ?? allDecks.find((d) => d.id === deckId)
  const cards = useMemo(
    () => detailQuery.data?.cards ?? [],
    [detailQuery.data?.cards]
  )

  const stateCounts = useMemo(() => {
    const counts = {
      ALL: cards.length,
      NEW: 0,
      RELEARN: 0,
      DUE: 0,
      MASTERED: 0,
    }
    for (const c of cards) {
      counts[c.cardState] += 1
    }
    return counts
  }, [cards])

  const visibleCards = useMemo(() => {
    if (stateFilter === "ALL") return cards
    return cards.filter((c) => c.cardState === stateFilter)
  }, [cards, stateFilter])

  const stateSegmentOptions: FilterSegmentOption[] = useMemo(
    () => [
      { value: "ALL", label: "All", count: stateCounts.ALL },
      { value: "NEW", label: "New", count: stateCounts.NEW },
      { value: "RELEARN", label: "Learn", count: stateCounts.RELEARN },
      { value: "DUE", label: "Due", count: stateCounts.DUE },
      { value: "MASTERED", label: "Mastered", count: stateCounts.MASTERED },
    ],
    [stateCounts]
  )

  if (studying) {
    return (
      <AnkiDeckStudy
        deckId={deckId}
        initialStudyAll={studyAll}
        onBack={() => {
          setStudying(false)
          setStudyAll(false)
          void queryClient.invalidateQueries({
            queryKey: ["decks", "detail", deckId],
          })
        }}
      />
    )
  }

  const otherDecks = allDecks.filter((d) => d.id !== deckId)
  const readyCount =
    (deck?.newCount ?? 0) + (deck?.learningCount ?? 0) + (deck?.dueCount ?? 0)
  const color = normalizeHexColor(deck?.accentColor, DEFAULT_BRAND_COLOR)

  const activeChips: ActiveFilterChip[] = []
  if (stateFilter !== "ALL") {
    activeChips.push({
      key: "state",
      label: `Status: ${STATE_PILL[stateFilter].label}`,
      onClear: () => setStateFilter("ALL"),
    })
  }
  if (debouncedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetCardFilters = () => {
    setSearch("")
    setStateFilter("ALL")
  }

  const deckCounters = [
    {
      value: "NEW",
      label: "New",
      count: deck?.newCount,
      tone: "text-accent-text",
    },
    {
      value: "RELEARN",
      label: "Learning",
      count: deck?.learningCount,
      tone: "text-destructive-text",
    },
    {
      value: "DUE",
      label: "Due today",
      count: deck?.dueCount,
      tone: "text-success",
    },
    {
      value: "ALL",
      label: "Total cards",
      count: deck?.totalCards,
      tone: "text-foreground",
    },
  ]

  return (
    <div className="flex w-full min-w-0 flex-col gap-5 sm:gap-6">
      {detailQuery.isError && (
        <QueryErrorAlert
          title="Could not load deck cards"
          description="Try loading this deck again."
          onRetry={() => void detailQuery.refetch()}
        />
      )}
      <header className="flex min-w-0 flex-col gap-5 rounded-3xl border border-border bg-surface-elevated p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={onBack}
            className="h-11 rounded-xl px-3"
          >
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            All decks
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              aria-label="Refresh deck"
              disabled={detailQuery.isFetching}
              onClick={() => void detailQuery.refetch()}
              className="rounded-xl"
            >
              {detailQuery.isFetching ? (
                <Spinner />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Deck actions"
                  className="rounded-xl"
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-48 rounded-xl p-1.5"
              >
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => setEditDeckOpen(true)}
                    disabled={!deck}
                    className="min-h-11 rounded-lg"
                  >
                    <Pencil aria-hidden="true" />
                    Edit deck
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => {
                      if (
                        window.confirm(`Delete "${deck?.name}" and its cards?`)
                      )
                        deleteDeckMutation.mutate()
                    }}
                    disabled={!deck || deleteDeckMutation.isPending}
                    variant="destructive"
                    className="min-h-11 rounded-lg"
                  >
                    <Trash2 aria-hidden="true" />
                    Delete deck
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-text">
            <CategoryBrandIcon
              iconKey={deck?.iconKey ?? "layers"}
              className="size-6"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 text-3xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-4xl">
                {deck?.name ?? "Deck"}
              </h1>
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              {deck?.categoryName && (
                <Badge
                  variant="outline"
                  className="rounded-full px-2.5 py-1 text-xs"
                >
                  {deck.categoryName}
                </Badge>
              )}
            </div>
            {deck?.description && (
              <p className="line-clamp-2 text-base leading-relaxed text-muted-foreground">
                {deck.description}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:flex-wrap">
          <Button
            type="button"
            size="lg"
            disabled={!deck || deck.totalCards === 0}
            onClick={() => {
              setStudyAll(readyCount === 0)
              setStudying(true)
            }}
            className="h-14 rounded-2xl px-6 sm:col-span-2 md:mr-auto"
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            {readyCount > 0 ? `Study now (${readyCount})` : "Practice all"}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!deck}
            onClick={() => {
              setEditingCard(null)
              setAddCardOpen(true)
            }}
            className="h-12 rounded-xl px-4"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Add card
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!deck}
            onClick={() => setImportOpen(true)}
            className="h-12 rounded-xl px-4"
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            Import MCQs
          </Button>
        </div>
        <Separator />
        <ToggleGroup
          type="single"
          value={stateFilter}
          onValueChange={(value) => {
            if (value) setStateFilter(value as CardStateFilter)
          }}
          aria-label="Deck card counts and filters"
          className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {deckCounters.map((counter) => (
            <ToggleGroupItem
              key={counter.value}
              value={counter.value}
              aria-label={`Show ${counter.label.toLowerCase()}`}
              className="flex h-auto min-h-24 flex-col items-start gap-1 rounded-2xl border border-transparent px-4 py-3 text-left data-[state=on]:border-primary/20 data-[state=on]:bg-accent/40"
            >
              <span
                className={cn(
                  "text-3xl leading-tight font-bold tracking-tight tabular-nums sm:text-4xl",
                  counter.tone
                )}
              >
                {counter.count ?? "—"}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {counter.label}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </header>

      {((deck?.totalCards ?? 0) > 0 || debouncedSearch) && (
        <FilterToolbar
          aria-label="Filter cards in this deck"
          chips={activeChips}
          onResetAll={resetCardFilters}
        >
          <FilterSegmentGroup
            value={stateFilter}
            onValueChange={(value) => setStateFilter(value as CardStateFilter)}
            options={stateSegmentOptions}
            ariaLabel="Filter cards by status"
            className="rounded-xl [&_[data-slot=toggle-group-item]]:h-11 [&_[data-slot=toggle-group-item]]:rounded-lg"
          />
          <div className="flex min-w-0 flex-1 xl:max-w-md xl:justify-end">
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search cards"
              ariaLabel="Search cards in this deck"
              className="h-12 rounded-xl [&_[data-slot=input-group-button]]:size-11"
            />
          </div>
        </FilterToolbar>
      )}

      {detailQuery.isPending && !detailQuery.data ? (
        <div
          className="flex flex-col gap-4"
          role="status"
          aria-label="Loading deck cards"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-36 w-full rounded-3xl" />
          ))}
        </div>
      ) : detailQuery.isError &&
        !detailQuery.data ? null : visibleCards.length === 0 ? (
        debouncedSearch || stateFilter !== "ALL" ? (
          <EmptyState
            icon={<Search aria-hidden="true" />}
            title="No matching cards"
            description="Try another status or search."
            className="rounded-3xl"
            action={
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={resetCardFilters}
                className="rounded-xl"
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset filters
              </Button>
            }
          />
        ) : (
          <section
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-5 p-4 sm:p-5")}
          >
            <h2 className="text-2xl font-extrabold tracking-tight">
              Add your first cards
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="group flex min-h-28 items-center gap-4 rounded-2xl border border-border p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-text">
                  <Download className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-semibold">
                    Import MCQs
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Choose existing questions
                  </span>
                </span>
                <ArrowRight
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCard(null)
                  setAddCardOpen(true)
                }}
                className="group flex min-h-28 items-center gap-4 rounded-2xl border border-border p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-text">
                  <Plus className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-semibold">
                    Write a card
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Add a question and answer
                  </span>
                </span>
                <ArrowRight
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>
        )
      ) : (
        <section
          aria-label="Cards in this deck"
          className="flex flex-col gap-4"
        >
          {visibleCards.map((card, index) => {
            const pill = STATE_PILL[card.cardState]
            const mutatingCard =
              deleteCardMutation.isPending || moveCardMutation.isPending
            return (
              <article
                key={card.id}
                className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="text-sm text-muted-foreground tabular-nums">
                      #{index + 1}
                    </span>
                    <Badge
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium",
                        pill.className
                      )}
                    >
                      {pill.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="max-w-56 rounded-full px-2.5 py-1 text-xs font-medium"
                    >
                      <span className="truncate">
                        {card.kind === "CUSTOM"
                          ? "Custom"
                          : card.question?.subjectName || "MCQ"}
                      </span>
                    </Badge>
                    {card.intervalDays > 0 && (
                      <span
                        className="text-sm text-muted-foreground tabular-nums"
                        title="Review interval"
                      >
                        {card.intervalDays}d
                      </span>
                    )}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    {card.kind === "CUSTOM" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        aria-label="Edit card"
                        disabled={mutatingCard}
                        onClick={() => {
                          setEditingCard(card)
                          setAddCardOpen(true)
                        }}
                        className="rounded-xl"
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                    )}
                    {otherDecks.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-lg"
                            aria-label="Move to another deck"
                            disabled={mutatingCard}
                            className="rounded-xl"
                          >
                            <FolderInput aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="w-56 max-w-[calc(100vw-2rem)] rounded-xl p-1.5"
                        >
                          <DropdownMenuLabel className="text-xs text-muted-foreground">
                            Move to deck
                          </DropdownMenuLabel>
                          <DropdownMenuGroup>
                            {otherDecks.map((target) => (
                              <DropdownMenuItem
                                key={target.id}
                                onClick={() =>
                                  moveCardMutation.mutate({
                                    cardId: card.id,
                                    targetDeckId: target.id,
                                  })
                                }
                                className="min-h-11 rounded-lg"
                              >
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor: normalizeHexColor(
                                      target.accentColor,
                                      DEFAULT_BRAND_COLOR
                                    ),
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{target.name}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-lg"
                      aria-label="Remove card"
                      disabled={mutatingCard}
                      onClick={() => deleteCardMutation.mutate(card.id)}
                      className="rounded-xl text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <h3 className="text-xl leading-snug font-extrabold tracking-tight wrap-anywhere sm:text-2xl">
                  {card.front}
                </h3>
                <details className="group/answer rounded-2xl bg-muted/35 px-4">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    Answer
                    <ChevronDown
                      className="size-4 shrink-0 group-open/answer:rotate-180 motion-safe:transition-transform"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pb-4 text-base leading-relaxed wrap-anywhere text-foreground">
                    {card.back}
                  </p>
                </details>
              </article>
            )
          })}
        </section>
      )}

      <DeckFormDialog
        open={editDeckOpen}
        onOpenChange={setEditDeckOpen}
        editingDeck={deck ?? null}
      />
      <ManualCardDialog
        open={addCardOpen}
        onOpenChange={(open) => {
          setAddCardOpen(open)
          if (!open) setEditingCard(null)
        }}
        deckId={deckId}
        editingCard={editingCard}
      />
      <ImportQuestionsDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        deckId={deckId}
        defaultCategoryId={deck?.categoryCode ?? "ALL"}
      />
    </div>
  )
}
