"use client"

import { useState } from "react"
import Link from "next/link"
import { Check, FolderPlus, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useDeckMemberships } from "@/hooks/use-deck-memberships"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

interface AddToDeckButtonProps {
  questionId: string
  initialDeckIds?: string[]
  showLabel?: boolean
  className?: string
}

export function AddToDeckButton({
  questionId,
  initialDeckIds,
  showLabel = false,
  className,
}: AddToDeckButtonProps) {
  const { activeCategory } = useWorkspaceCategory()
  const [open, setOpen] = useState(false)
  const [newDeckName, setNewDeckName] = useState("")

  const {
    decks,
    isLoading,
    getDeckIdsForQuestion,
    toggleQuestionInDeck,
    quickCreateAndAdd,
    isBusy,
  } = useDeckMemberships({ enabled: open || (initialDeckIds?.length ?? 0) > 0 })

  const liveDeckIds = getDeckIdsForQuestion(questionId)
  const effectiveDeckIds =
    liveDeckIds.length > 0 || open ? liveDeckIds : (initialDeckIds ?? [])
  const inAnyDeck = effectiveDeckIds.length > 0

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newDeckName.trim()
    if (!trimmed || isBusy) return
    try {
      await quickCreateAndAdd(trimmed, questionId, activeCategory?.id ?? null)
      setNewDeckName("")
    } catch {
      // toast shown by hook
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={inAnyDeck ? "Manage Anki decks" : "Add to Anki deck"}
          title={inAnyDeck ? "Saved in Anki deck" : "Add to Anki deck"}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-out",
            showLabel || inAnyDeck ? "h-8 px-2.5" : "size-8",
            inAnyDeck
              ? "bg-primary/12 text-primary hover:bg-primary/18"
              : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground",
            className
          )}
        >
          <FolderPlus className="size-3.5" strokeWidth={2} aria-hidden="true" />
          {showLabel ? (
            <span>
              {inAnyDeck ? `${effectiveDeckIds.length} Deck` : "Deck"}
            </span>
          ) : (
            inAnyDeck && (
              <span className="text-[11px] font-semibold tabular-nums">
                {effectiveDeckIds.length}
              </span>
            )
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        onClick={(e) => e.stopPropagation()}
        className="w-72 rounded-2xl border-0 bg-card p-3.5 shadow-xl"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold tracking-wide text-foreground">
              Save to Anki Deck
            </span>
            <Link
              href="/practice"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              Open Decks
            </Link>
          </div>

          <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {isLoading && decks.length === 0 ? (
              <p className="px-2 py-3 text-xs text-muted-foreground">
                Loading decks...
              </p>
            ) : decks.length === 0 ? (
              <p className="rounded-xl bg-secondary/50 px-3 py-3 text-xs text-muted-foreground">
                No decks yet. Create your first one below.
              </p>
            ) : (
              decks.map((deck) => {
                const checked = effectiveDeckIds.includes(deck.id)
                const dotColor = normalizeHexColor(
                  deck.accentColor,
                  DEFAULT_BRAND_COLOR
                )
                return (
                  <button
                    key={deck.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      toggleQuestionInDeck(deck.id, questionId, checked)
                    }
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                      checked
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-foreground hover:bg-secondary/70"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="truncate">{deck.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {deck.totalCards}
                      </span>
                      {checked && (
                        <Check className="size-3.5 text-primary" strokeWidth={2.5} />
                      )}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <form onSubmit={(e) => void handleQuickCreate(e)} className="flex gap-1.5">
            <Input
              value={newDeckName}
              onChange={(e) => setNewDeckName(e.target.value)}
              placeholder="New deck name..."
              aria-label="New deck name"
              className="h-9 rounded-full border-0 bg-secondary/70 px-3.5 text-xs focus-visible:ring-1"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!newDeckName.trim() || isBusy}
              aria-label="Create deck and add"
              className="size-9 shrink-0 rounded-full"
            >
              <Plus className="size-4" />
            </Button>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  )
}
