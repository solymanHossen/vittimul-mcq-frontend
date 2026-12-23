"use client"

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
    const counts = { ALL: cards.length, NEW: 0, RELEARN: 0, DUE: 0, MASTERED: 0 }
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

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {detailQuery.isError && (
        <QueryErrorAlert
          title="Could not load deck cards"
          description="Please retry to load the cards inside this deck."
          onRetry={() => void detailQuery.refetch()}
        />
      )}
      {/* Clean Full-Width Deck Drill-down Header */}
      <header className="flex flex-col gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6">
        <div className="flex w-full items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="All decks"
              onClick={onBack}
              className="mt-0.5 shrink-0 rounded-md border-border text-foreground hover:border-primary/40 hover:bg-muted/50"
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text shadow-2xs">
              <CategoryBrandIcon
                iconKey={deck?.iconKey ?? "layers"}
                className="size-6"
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <h1 className="truncate font-display text-2xl leading-snug font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {deck?.name ?? "Deck"}
                </h1>
                {deck?.categoryName && (
                  <Badge
                    variant="outline"
                    className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                  >
                    {deck.categoryName}
                  </Badge>
                )}
              </div>
              {deck?.description && (
                <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                  {deck.description}
                </p>
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Deck actions"
                className="size-9 shrink-0 rounded-md border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground"
              >
                <MoreHorizontal aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-44 rounded-lg border border-border bg-popover p-1 shadow-md"
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => setEditDeckOpen(true)}
                  className="rounded-md font-semibold"
                >
                  <Pencil aria-hidden="true" />
                  Edit Deck
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => {
                    if (
                      window.confirm(`Delete "${deck?.name}" and its cards?`)
                    ) {
                      deleteDeckMutation.mutate()
                    }
                  }}
                  variant="destructive"
                  className="rounded-md font-semibold"
                >
                  <Trash2 aria-hidden="true" />
                  Delete Deck
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Clean Borderless Anki 4-Counter Strip */}
        <div className="grid grid-cols-2 gap-4 border-t border-border/75 pt-4 sm:grid-cols-4">
          <div className="flex flex-col gap-0.5">
            <p className="font-display text-2xl leading-none font-extrabold text-accent-text tabular-nums sm:text-3xl">
              {deck?.newCount ?? 0}
            </p>
            <p className="mt-1 text-sm font-extrabold text-foreground sm:text-base">
              New
            </p>
            <p className="text-sm font-semibold text-muted-foreground">
              Not seen yet
            </p>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="font-display text-2xl leading-none font-extrabold text-destructive-text tabular-nums sm:text-3xl">
              {deck?.learningCount ?? 0}
            </p>
            <p className="mt-1 text-sm font-extrabold text-foreground sm:text-base">
              Learning
            </p>
            <p className="text-sm font-semibold text-muted-foreground">
              Needs retry
            </p>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="font-display text-2xl leading-none font-extrabold text-success tabular-nums sm:text-3xl">
              {deck?.dueCount ?? 0}
            </p>
            <p className="mt-1 text-sm font-extrabold text-foreground sm:text-base">
              Due Today
            </p>
            <p className="text-sm font-semibold text-muted-foreground">
              Ready to revise
            </p>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="font-display text-2xl leading-none font-extrabold text-foreground tabular-nums sm:text-3xl">
              {deck?.totalCards ?? 0}
            </p>
            <p className="mt-1 text-sm font-extrabold text-foreground sm:text-base">
              Total
            </p>
            <p className="text-sm font-semibold text-muted-foreground">
              In this deck
            </p>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2.5 border-t border-border/75 pt-4">
          <Button
            type="button"
            size="sm"
            disabled={(deck?.totalCards ?? 0) === 0}
            onClick={() => {
              setStudyAll(readyCount === 0)
              setStudying(true)
            }}
            className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            {readyCount > 0 ? `Study Now (${readyCount})` : "Practice All"}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingCard(null)
              setAddCardOpen(true)
            }}
            className="h-11 rounded-md border-border px-4 text-sm font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/50 sm:text-base"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Add Card
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setImportOpen(true)}
            className="h-11 rounded-md border-border px-4 text-sm font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/50 sm:text-base"
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            Import MCQs
          </Button>
        </div>
      </header>

      {/* Unified Card Filter & Search Toolbar (shown once deck has cards) */}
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

          <div className="flex flex-1 xl:max-w-md xl:justify-end">
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search cards in this deck..."
              ariaLabel="Search cards in this deck"
            />
          </div>
        </FilterToolbar>
      )}

      {/* Cards List */}
      {detailQuery.isPending && !detailQuery.data ? (
        <div
          className="flex flex-col gap-4"
          role="status"
          aria-label="Loading deck cards"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-32 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : visibleCards.length === 0 ? (
        debouncedSearch || stateFilter !== "ALL" ? (
          <EmptyState
            icon={<Search aria-hidden="true" />}
            title="No matching cards"
            description="Try switching card status or clearing your search query."
            action={
              <Button
                type="button"
                size="sm"
                onClick={resetCardFilters}
                className="h-10 rounded-md px-4 text-sm font-extrabold"
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset Filters
              </Button>
            }
          />
        ) : (
          <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Add your first cards
              </h2>
              <p className="text-sm font-semibold text-muted-foreground sm:text-base">
                Choose how you want to fill this deck.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="flex cursor-pointer flex-col items-start gap-3.5 rounded-lg border border-border bg-muted/35 p-5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6"
              >
                <span className="flex size-11 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Download className="size-5.5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-display text-xl font-extrabold text-foreground">
                    Import MCQs
                  </span>
                  <span className="text-sm leading-relaxed font-semibold text-muted-foreground sm:text-base">
                    Pull ready-made questions from any subject, chapter,
                    mistakes, or favorites in one click.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-accent-text sm:text-base">
                  Choose questions
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="flex cursor-pointer flex-col items-start gap-3.5 rounded-lg border border-border bg-muted/35 p-5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6"
              >
                <span className="flex size-11 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Plus className="size-5.5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-display text-xl font-extrabold text-foreground">
                    Write a Flashcard
                  </span>
                  <span className="text-sm leading-relaxed font-semibold text-muted-foreground sm:text-base">
                    Create your own question on the front and answer on the back
                    — just like Anki.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-foreground sm:text-base">
                  Write manually
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </button>
            </div>
          </section>
        )
      ) : (
        <div className="flex flex-col gap-4">
          {visibleCards.map((card, i) => {
            const pill = STATE_PILL[card.cardState]
            return (
              <article
                key={card.id}
                className="flex flex-col gap-3.5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-xs sm:p-6"
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
                      #{i + 1}
                    </span>
                    <Badge
                      className={cn(
                        "px-2.5 py-0.5 text-xs font-extrabold sm:text-sm",
                        pill.className
                      )}
                    >
                      {pill.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="px-2.5 py-0.5 text-xs font-bold sm:text-sm"
                    >
                      {card.kind === "CUSTOM"
                        ? "Custom"
                        : card.question?.subjectName || "MCQ"}
                    </Badge>
                    {card.intervalDays > 0 && (
                      <span className="text-sm font-semibold text-muted-foreground tabular-nums">
                        {card.intervalDays}d gap
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {card.kind === "CUSTOM" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Edit card"
                        onClick={() => {
                          setEditingCard(card)
                          setAddCardOpen(true)
                        }}
                        className="size-9 rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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
                            className="size-9 rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                          >
                            <FolderInput aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="w-52 rounded-lg border border-border bg-popover p-1 shadow-md"
                        >
                          <DropdownMenuLabel className="text-xs font-bold text-muted-foreground">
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
                                className="rounded-md font-semibold"
                              >
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor: normalizeHexColor(
                                      target.accentColor,
                                      DEFAULT_BRAND_COLOR
                                    ),
                                  }}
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
                      onClick={() => deleteCardMutation.mutate(card.id)}
                      className="size-9 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <h3 className="font-display text-xl leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                  {card.front}
                </h3>

                <p className="line-clamp-3 border-t border-border/75 pt-3 text-sm leading-relaxed font-semibold text-pretty wrap-anywhere text-muted-foreground sm:text-base">
                  {card.back}
                </p>
              </article>
            )
          })}
        </div>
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
