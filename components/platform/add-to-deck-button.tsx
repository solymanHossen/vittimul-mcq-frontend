"use client"

import { useState } from "react"
import Link from "next/link"
import { useWatch } from "react-hook-form"
import { Check, FolderPlus, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  quickCreateDeckFormSchema,
  type QuickCreateDeckFormValues,
} from "@/lib/validators/forms"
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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"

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
  const form = useZodForm<QuickCreateDeckFormValues>(
    quickCreateDeckFormSchema,
    {
      defaultValues: { name: "" },
    }
  )
  const watchedDeckName = useWatch({ control: form.control, name: "name" }) ?? ""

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

  const handleQuickCreate = async (values: QuickCreateDeckFormValues) => {
    if (isBusy) return
    try {
      await quickCreateAndAdd(
        values.name.trim(),
        questionId,
        activeCategory?.id ?? null
      )
      form.reset({ name: "" })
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
            "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border text-xs font-bold transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            showLabel || inAnyDeck ? "h-8 px-2.5" : "size-8",
            inAnyDeck
              ? "border-primary/30 bg-accent text-accent-text hover:border-primary/50 hover:bg-accent/80"
              : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-muted/70 hover:text-foreground",
            className
          )}
        >
          <FolderPlus className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
          {showLabel ? (
            <span>
              {inAnyDeck ? `${effectiveDeckIds.length} Deck` : "Deck"}
            </span>
          ) : (
            inAnyDeck && (
              <span className="text-xs font-extrabold tabular-nums">
                {effectiveDeckIds.length}
              </span>
            )
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        onClick={(e) => e.stopPropagation()}
        className="w-72 rounded-lg border border-border bg-popover p-3 shadow-md"
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="font-display text-xs font-extrabold tracking-tight text-foreground">
              Save to Anki Deck
            </span>
            <Link
              href="/practice"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-accent-text hover:underline"
            >
              Open Decks
            </Link>
          </div>

          <Separator />

          <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {isLoading && decks.length === 0 ? (
              <p className="px-2 py-2.5 text-xs font-medium text-muted-foreground">
                Loading decks...
              </p>
            ) : decks.length === 0 ? (
              <p className="rounded-md border border-dashed border-border bg-muted/35 px-3 py-2.5 text-xs font-medium text-muted-foreground">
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
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                      checked
                        ? "border-primary/30 bg-accent font-bold text-accent-text"
                        : "border-transparent font-semibold text-foreground hover:border-border hover:bg-muted/50"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="truncate">{deck.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-xs font-bold text-muted-foreground tabular-nums">
                        {deck.totalCards}
                      </span>
                      {checked && (
                        <Check
                          className="size-3.5 text-accent-text"
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <form
            onSubmit={form.handleSubmit(handleQuickCreate)}
            noValidate
            className="flex items-center gap-1.5"
          >
            <Input
              placeholder="New deck name..."
              aria-label="New deck name"
              aria-invalid={Boolean(form.formState.errors.name) || undefined}
              className="h-8 rounded-md px-2.5 text-xs font-semibold"
              {...form.register("name")}
            />
            <Button
              type="submit"
              size="icon-xs"
              disabled={!watchedDeckName.trim() || isBusy || form.formState.isSubmitting}
              aria-label="Create deck and add"
              className="shrink-0 rounded-md"
            >
              {isBusy || form.formState.isSubmitting ? (
                <Spinner />
              ) : (
                <Plus aria-hidden="true" />
              )}
            </Button>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  )
}
