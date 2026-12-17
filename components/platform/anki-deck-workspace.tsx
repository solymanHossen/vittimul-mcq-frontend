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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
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
    NEW: { label: "New", className: "bg-primary/12 text-primary" },
    RELEARN: {
      label: "Learn",
      className: "bg-destructive-subtle text-destructive",
    },
    DUE: { label: "Due", className: "bg-success-subtle text-success" },
    MASTERED: {
      label: "Mastered",
      className: "bg-secondary text-muted-foreground",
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
      toast.error(err instanceof ApiError ? err.message : "Could not remove card.")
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
      toast.error(err instanceof ApiError ? err.message : "Could not move card.")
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
      toast.error(err instanceof ApiError ? err.message : "Could not delete deck.")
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
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.045] p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="All decks"
              onClick={onBack}
              className="mt-0.5 size-10 shrink-0 rounded-full bg-secondary/70 hover:bg-secondary"
            >
              <ArrowLeft className="size-4.5" />
            </Button>
            <span
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
              style={{ backgroundColor: color }}
            >
              <CategoryBrandIcon
                iconKey={deck?.iconKey ?? "layers"}
                className="size-6"
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
                  {deck?.name ?? "Deck"}
                </h1>
                {deck?.categoryName && (
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    {deck.categoryName}
                  </span>
                )}
              </div>
              {deck?.description && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {deck.description}
                </p>
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Deck actions"
                className="size-9 rounded-full bg-secondary/65 hover:bg-secondary"
              >
                <MoreHorizontal className="size-4.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-44 rounded-2xl border-0 p-1.5 shadow-xl"
            >
              <DropdownMenuItem
                onClick={() => setEditDeckOpen(true)}
                className="rounded-xl"
              >
                <Pencil className="size-4" />
                Edit Deck
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  if (window.confirm(`Delete "${deck?.name}" and its cards?`)) {
                    deleteDeckMutation.mutate()
                  }
                }}
                className="rounded-xl text-destructive focus:text-destructive"
              >
                <Trash2 className="size-4" />
                Delete Deck
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Classic Anki 4-pill counters with plain labels */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-2xl bg-primary/10 px-4 py-3 text-center">
            <p className="text-2xl font-semibold text-primary tabular-nums">
              {deck?.newCount ?? 0}
            </p>
            <p className="text-xs font-semibold text-primary">New</p>
            <p className="text-[11px] text-primary/70">Not seen yet</p>
          </div>
          <div className="rounded-2xl bg-destructive-subtle/80 px-4 py-3 text-center">
            <p className="text-2xl font-semibold text-destructive tabular-nums">
              {deck?.learningCount ?? 0}
            </p>
            <p className="text-xs font-semibold text-destructive">Learning</p>
            <p className="text-[11px] text-destructive/75">Needs retry</p>
          </div>
          <div className="rounded-2xl bg-success-subtle/80 px-4 py-3 text-center">
            <p className="text-2xl font-semibold text-success tabular-nums">
              {deck?.dueCount ?? 0}
            </p>
            <p className="text-xs font-semibold text-success">Due Today</p>
            <p className="text-[11px] text-success/75">Ready to revise</p>
          </div>
          <div className="rounded-2xl bg-secondary/70 px-4 py-3 text-center">
            <p className="text-2xl font-semibold text-foreground tabular-nums">
              {deck?.totalCards ?? 0}
            </p>
            <p className="text-xs font-semibold text-foreground/85">Total</p>
            <p className="text-[11px] text-muted-foreground">In this deck</p>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            size="lg"
            disabled={(deck?.totalCards ?? 0) === 0}
            onClick={() => {
              setStudyAll(readyCount === 0)
              setStudying(true)
            }}
            className="h-11 rounded-full px-6 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md"
          >
            <Play className="size-4 fill-current" />
            {readyCount > 0 ? `Study Now (${readyCount})` : "Practice All"}
            <ArrowRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => {
              setEditingCard(null)
              setAddCardOpen(true)
            }}
            className="h-11 rounded-full px-5"
          >
            <Plus className="size-4" />
            Add Card
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setImportOpen(true)}
            className="h-11 rounded-full px-5"
          >
            <Download className="size-4" />
            Import MCQs
          </Button>
        </div>
      </header>

      {/* Card Search (shown once deck has cards) */}
      {((deck?.totalCards ?? 0) > 0 || debouncedSearch) && (
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cards in this deck..."
            className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Cards List */}
      {detailQuery.isPending && !detailQuery.data ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        debouncedSearch ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-card p-10 text-center shadow-sm">
            <p className="text-lg font-semibold text-foreground">
              No matching cards
            </p>
            <p className="text-sm text-muted-foreground">
              Try a different keyword or clear the search.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-3xl bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Add your first cards
              </h2>
              <p className="text-sm text-muted-foreground">
                Choose how you want to fill this deck.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="group flex cursor-pointer flex-col items-start gap-3 rounded-2xl bg-linear-to-br from-secondary/55 to-primary/[0.08] p-5 text-left transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985]"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xs">
                  <Download className="size-5" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-base font-semibold text-foreground">
                    Import MCQs
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Pull ready-made questions from any subject, chapter,
                    mistakes, or favorites in one click.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  Choose questions
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="group flex cursor-pointer flex-col items-start gap-3 rounded-2xl bg-secondary/55 p-5 text-left transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-secondary/80 hover:shadow-md active:scale-[0.985]"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl bg-card text-foreground shadow-xs">
                  <Plus className="size-5" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-base font-semibold text-foreground">
                    Write a Flashcard
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Create your own question on the front and answer on the back
                    — just like Anki.
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                  Write manually
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-3">
          {cards.map((card, i) => {
            const pill = STATE_PILL[card.cardState]
            return (
              <div
                key={card.id}
                className="flex flex-col justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:flex-row sm:items-start sm:p-5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                      #{i + 1}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        pill.className
                      )}
                    >
                      {pill.label}
                    </span>
                    <span className="rounded-full bg-secondary/75 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {card.kind === "CUSTOM"
                        ? "Custom"
                        : card.question?.subjectName || "MCQ"}
                    </span>
                    {card.intervalDays > 0 && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {card.intervalDays}d gap
                      </span>
                    )}
                  </div>
                  <p className="study-copy text-[15px] leading-relaxed font-medium text-foreground sm:text-base">
                    {card.front}
                  </p>
                  <p className="study-copy line-clamp-2 text-sm text-muted-foreground">
                    {card.back}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                  {card.kind === "CUSTOM" && (
                    <button
                      type="button"
                      aria-label="Edit card"
                      onClick={() => {
                        setEditingCard(card)
                        setAddCardOpen(true)
                      }}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}

                  {otherDecks.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Move to another deck"
                          className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <FolderInput className="size-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-52 rounded-2xl border-0 p-1.5 shadow-xl"
                      >
                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                          Move to deck
                        </DropdownMenuLabel>
                        {otherDecks.map((target) => (
                          <DropdownMenuItem
                            key={target.id}
                            onClick={() =>
                              moveCardMutation.mutate({
                                cardId: card.id,
                                targetDeckId: target.id,
                              })
                            }
                            className="rounded-xl"
                          >
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: target.accentColor }}
                            />
                            <span className="truncate">{target.name}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}

                  <button
                    type="button"
                    aria-label="Remove card"
                    onClick={() => deleteCardMutation.mutate(card.id)}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive-subtle hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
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
