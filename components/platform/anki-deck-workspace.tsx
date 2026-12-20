"use client"

import { useState } from "react"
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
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
  FolderInput,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"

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

  const deck = detailQuery.data?.deck ?? allDecks.find((d) => d.id === deckId)
  const cards = detailQuery.data?.cards ?? []
  const otherDecks = allDecks.filter((d) => d.id !== deckId)
  const readyCount =
    (deck?.newCount ?? 0) + (deck?.learningCount ?? 0) + (deck?.dueCount ?? 0)
  const color = normalizeHexColor(deck?.accentColor, DEFAULT_BRAND_COLOR)

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-3.5">
      {/* Compact Swiss Deck Header */}
      <header className="flex flex-col gap-3.5 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="All decks"
              onClick={onBack}
              className="mt-0.5 shrink-0 rounded-md border-border text-foreground hover:border-primary/40 hover:bg-muted/50"
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-primary-foreground shadow-2xs"
              style={{ backgroundColor: color }}
            >
              <CategoryBrandIcon
                iconKey={deck?.iconKey ?? "layers"}
                className="size-5.5"
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  {deck?.name ?? "Deck"}
                </h1>
                {deck?.categoryName && (
                  <Badge variant="outline" className="text-xs font-bold">
                    {deck.categoryName}
                  </Badge>
                )}
              </div>
              {deck?.description && (
                <p className="mt-0.5 text-sm font-medium text-muted-foreground">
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
                className="shrink-0 rounded-md border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground"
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

        {/* Classic Anki 4-Counter Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-md border border-primary/20 bg-accent px-3 py-2.5 text-center">
            <p className="text-xl leading-none font-extrabold text-accent-text tabular-nums sm:text-2xl">
              {deck?.newCount ?? 0}
            </p>
            <p className="mt-1 text-xs font-extrabold text-accent-text">New</p>
            <p className="text-xs font-medium text-muted-foreground">
              Not seen yet
            </p>
          </div>
          <div className="rounded-md border border-destructive/20 bg-destructive-subtle px-3 py-2.5 text-center">
            <p className="text-xl leading-none font-extrabold text-destructive-text tabular-nums sm:text-2xl">
              {deck?.learningCount ?? 0}
            </p>
            <p className="mt-1 text-xs font-extrabold text-destructive-text">
              Learning
            </p>
            <p className="text-xs font-medium text-muted-foreground">
              Needs retry
            </p>
          </div>
          <div className="rounded-md border border-success/20 bg-success-subtle px-3 py-2.5 text-center">
            <p className="text-xl leading-none font-extrabold text-success tabular-nums sm:text-2xl">
              {deck?.dueCount ?? 0}
            </p>
            <p className="mt-1 text-xs font-extrabold text-success">
              Due Today
            </p>
            <p className="text-xs font-medium text-muted-foreground">
              Ready to revise
            </p>
          </div>
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5 text-center">
            <p className="text-xl leading-none font-extrabold text-foreground tabular-nums sm:text-2xl">
              {deck?.totalCards ?? 0}
            </p>
            <p className="mt-1 text-xs font-extrabold text-foreground">Total</p>
            <p className="text-xs font-medium text-muted-foreground">
              In this deck
            </p>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={(deck?.totalCards ?? 0) === 0}
            onClick={() => {
              setStudyAll(readyCount === 0)
              setStudying(true)
            }}
            className="h-9 rounded-md px-3.5 text-sm font-extrabold"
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
            className="h-9 rounded-md border-border px-3 text-sm font-bold text-foreground hover:border-primary/40 hover:bg-muted/50"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Add Card
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setImportOpen(true)}
            className="h-9 rounded-md border-border px-3 text-sm font-bold text-foreground hover:border-primary/40 hover:bg-muted/50"
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            Import MCQs
          </Button>
        </div>
      </header>

      {/* Card Search (shown once deck has cards) */}
      {((deck?.totalCards ?? 0) > 0 || debouncedSearch) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <InputGroup className="h-9 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:max-w-md">
            <InputGroupAddon align="inline-start">
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cards in this deck..."
              aria-label="Search cards in this deck"
              className="h-9 text-sm"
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

          {!detailQuery.isPending && (
            <span className="text-xs font-bold text-muted-foreground tabular-nums">
              {cards.length} {cards.length === 1 ? "card" : "cards"}
            </span>
          )}
        </div>
      )}

      {/* Cards List */}
      {detailQuery.isPending && !detailQuery.data ? (
        <div
          className="flex flex-col gap-2.5"
          role="status"
          aria-label="Loading deck cards"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-20 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : cards.length === 0 ? (
        debouncedSearch ? (
          <div className="rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="font-extrabold">
                  No matching cards
                </EmptyTitle>
                <EmptyDescription>
                  Try a different keyword or clear the search.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setSearch("")}
                  className="rounded-md font-bold"
                >
                  Clear Search
                </Button>
              </EmptyContent>
            </Empty>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs sm:p-5">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                Add your first cards
              </h2>
              <p className="text-sm font-medium text-muted-foreground">
                Choose how you want to fill this deck.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="flex cursor-pointer flex-col items-start gap-2.5 rounded-md border border-border bg-muted/35 p-3.5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Download className="size-4.5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-base font-extrabold text-foreground">
                    Import MCQs
                  </span>
                  <span className="text-xs leading-relaxed font-medium text-muted-foreground">
                    Pull ready-made questions from any subject, chapter,
                    mistakes, or favorites in one click.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-accent-text">
                  Choose questions
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="flex cursor-pointer flex-col items-start gap-2.5 rounded-md border border-border bg-muted/35 p-3.5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex size-9 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Plus className="size-4.5" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-base font-extrabold text-foreground">
                    Write a Flashcard
                  </span>
                  <span className="text-xs leading-relaxed font-medium text-muted-foreground">
                    Create your own question on the front and answer on the back
                    — just like Anki.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-foreground">
                  Write manually
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-2.5">
          {cards.map((card, i) => {
            const pill = STATE_PILL[card.cardState]
            return (
              <div
                key={card.id}
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/35 sm:flex-row sm:items-start sm:px-4"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-muted-foreground tabular-nums">
                      #{i + 1}
                    </span>
                    <Badge className={cn("font-bold", pill.className)}>
                      {pill.label}
                    </Badge>
                    <Badge variant="outline" className="font-semibold">
                      {card.kind === "CUSTOM"
                        ? "Custom"
                        : card.question?.subjectName || "MCQ"}
                    </Badge>
                    {card.intervalDays > 0 && (
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {card.intervalDays}d gap
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed font-bold text-foreground wrap-anywhere text-pretty sm:text-base">
                    {card.front}
                  </p>
                  <p className="line-clamp-2 text-sm leading-relaxed font-medium text-muted-foreground wrap-anywhere text-pretty">
                    {card.back}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                  {card.kind === "CUSTOM" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Edit card"
                      onClick={() => {
                        setEditingCard(card)
                        setAddCardOpen(true)
                      }}
                      className="rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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
                          size="icon-xs"
                          aria-label="Move to another deck"
                          className="rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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
                    size="icon-xs"
                    aria-label="Remove card"
                    onClick={() => deleteCardMutation.mutate(card.id)}
                    className="rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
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
