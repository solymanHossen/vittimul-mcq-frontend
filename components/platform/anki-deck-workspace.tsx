"use client"

import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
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
import type { ZenNavTab } from "@/components/platform/anki-zen-views"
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
  ChevronDown,
  Download,
  FilterX,
  FolderInput,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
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
  onNavigateTab,
}: {
  deckId: string
  allDecks: StudyDeckSummary[]
  initialStudying?: boolean
  initialStudyAll?: boolean
  onBack: () => void
  onDeleted: () => void
  onNavigateTab?: (tab: ZenNavTab) => void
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
        onNavigateTab={onNavigateTab}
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
      surface: "bg-accent/55 text-accent-text",
    },
    {
      value: "RELEARN",
      label: "Learning",
      count: deck?.learningCount,
      surface: "bg-destructive-subtle/75 text-destructive-text",
    },
    {
      value: "DUE",
      label: "Due today",
      count: deck?.dueCount,
      surface: "bg-success-subtle/75 text-success",
    },
    {
      value: "ALL",
      label: "Total cards",
      count: deck?.totalCards,
      surface: "bg-muted/65 text-foreground",
    },
  ]

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {detailQuery.isError && (
        <QueryErrorAlert
          title="Could not load deck cards"
          description="Try loading this deck again."
          onRetry={() => void detailQuery.refetch()}
        />
      )}

      <header
        className={cn(
          CARD_SURFACE_CLASS,
          "flex min-w-0 flex-col gap-5 p-5 sm:p-6"
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            All decks
          </Button>
          <div className="flex items-center gap-2">
            {deck && <SaveToPreparationButton item={{ kind: "REVIEW", deckId: deck.id }} title={deck.name} />}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh deck"
              disabled={detailQuery.isFetching}
              onClick={() => void detailQuery.refetch()}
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
                  size="icon-sm"
                  aria-label="Deck actions"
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
                    className="min-h-10 rounded-lg"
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
                    className="min-h-10 rounded-lg"
                  >
                    <Trash2 aria-hidden="true" />
                    Delete deck
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
            <CategoryBrandIcon
              iconKey={deck?.iconKey ?? "layers"}
              className="size-5"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 font-display text-2xl leading-tight font-extrabold tracking-tight wrap-anywhere text-foreground sm:text-[26px]">
                {deck?.name ?? "Deck"}
              </h1>
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              {deck?.categoryName && (
                <Badge variant="outline">{deck.categoryName}</Badge>
              )}
            </div>
            {deck?.description && (
              <p className="line-clamp-2 text-sm leading-relaxed font-medium text-muted-foreground">
                {deck.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            size="lg"
            disabled={!deck || deck.totalCards === 0}
            onClick={() => {
              setStudyAll(readyCount === 0)
              setStudying(true)
            }}
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            {readyCount > 0 ? `Study now (${readyCount})` : "Practice all"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="default"
            disabled={!deck}
            onClick={() => {
              setEditingCard(null)
              setAddCardOpen(true)
            }}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Add card
          </Button>
          <Button
            type="button"
            variant="outline"
            size="default"
            disabled={!deck}
            onClick={() => setImportOpen(true)}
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
          className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {deckCounters.map((counter) => (
            <ToggleGroupItem
              key={counter.value}
              value={counter.value}
              aria-label={`Show ${counter.label.toLowerCase()}`}
              className={cn(
                "flex h-auto min-h-20 flex-col items-start gap-1 rounded-xl border border-transparent px-4 py-3 text-left transition-colors data-[state=on]:border-primary/35 data-[state=on]:ring-1 data-[state=on]:ring-primary/25",
                counter.surface
              )}
            >
              <span className="font-display text-2xl leading-tight font-extrabold tracking-tight tabular-nums sm:text-3xl">
                {counter.count ?? "—"}
              </span>
              <span className="text-xs font-bold opacity-85">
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
          />
          <div className="flex min-w-0 flex-1 xl:max-w-md xl:justify-end">
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search cards"
              ariaLabel="Search cards in this deck"
              className="rounded-xl"
            />
          </div>
        </FilterToolbar>
      )}

      {detailQuery.isPending && !detailQuery.data ? (
        <div
          className="flex flex-col gap-3.5"
          role="status"
          aria-label="Loading deck cards"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full rounded-[20px]" />
          ))}
        </div>
      ) : detailQuery.isError &&
        !detailQuery.data ? null : visibleCards.length === 0 ? (
        debouncedSearch || stateFilter !== "ALL" ? (
          <EmptyState
            icon={<Search aria-hidden="true" />}
            title="No matching cards"
            description="Try another status or search."
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={resetCardFilters}
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset filters
              </Button>
            }
          />
        ) : (
          <section
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-4 p-5 sm:p-6")}
          >
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Add your first cards
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className={cn(
                  CARD_INTERACTIVE_CLASS,
                  "flex min-h-24 cursor-pointer items-center gap-3.5 rounded-2xl border border-border bg-surface-elevated p-4 text-left hover:bg-accent/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                  <Download className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-base font-extrabold text-foreground">
                    Import MCQs
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">
                    Choose existing questions
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCard(null)
                  setAddCardOpen(true)
                }}
                className={cn(
                  CARD_INTERACTIVE_CLASS,
                  "flex min-h-24 cursor-pointer items-center gap-3.5 rounded-2xl border border-border bg-surface-elevated p-4 text-left hover:bg-accent/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                  <Plus className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-base font-extrabold text-foreground">
                    Write a card
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">
                    Add a question and answer
                  </span>
                </span>
              </button>
            </div>
          </section>
        )
      ) : (
        <section
          aria-label="Cards in this deck"
          className="flex flex-col gap-3.5"
        >
          {visibleCards.map((card, index) => {
            const pill = STATE_PILL[card.cardState]
            const mutatingCard =
              deleteCardMutation.isPending || moveCardMutation.isPending
            return (
              <article
                key={card.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex min-w-0 flex-col gap-3.5 p-5"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground tabular-nums">
                      #{index + 1}
                    </span>
                    <Badge className={pill.className}>{pill.label}</Badge>
                    <Badge variant="outline" className="max-w-56">
                      <span className="truncate">
                        {card.kind === "CUSTOM"
                          ? "Custom"
                          : card.question?.subjectName || "MCQ"}
                      </span>
                    </Badge>
                    {card.intervalDays > 0 && (
                      <span
                        className="text-xs font-bold text-muted-foreground tabular-nums"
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
                        size="icon-sm"
                        aria-label="Edit card"
                        disabled={mutatingCard}
                        onClick={() => {
                          setEditingCard(card)
                          setAddCardOpen(true)
                        }}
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
                            size="icon-sm"
                            aria-label="Move to another deck"
                            disabled={mutatingCard}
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
                                className="min-h-10 rounded-lg"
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
                      size="icon-sm"
                      aria-label="Remove card"
                      disabled={mutatingCard}
                      onClick={() => deleteCardMutation.mutate(card.id)}
                      className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <h3 className="font-display text-lg leading-snug font-extrabold tracking-tight wrap-anywhere text-foreground">
                  {card.front}
                </h3>
                <details className="group/answer rounded-xl bg-muted/45 px-4">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-xs font-bold text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    Answer
                    <ChevronDown
                      className="size-4 shrink-0 group-open/answer:rotate-180 motion-safe:transition-transform"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pb-3.5 text-sm leading-relaxed font-medium wrap-anywhere text-foreground">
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
