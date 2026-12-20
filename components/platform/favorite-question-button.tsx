"use client"

import { Star } from "lucide-react"
import { cn } from "@/lib/utils"

interface FavoriteQuestionButtonProps {
  saved: boolean
  onToggle: () => void
  disabled?: boolean
  showLabel?: boolean
  className?: string
}

export function FavoriteQuestionButton({
  saved,
  onToggle,
  disabled = false,
  showLabel = false,
  className,
}: FavoriteQuestionButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={saved}
      aria-label={saved ? "Remove from favorites" : "Save to favorites"}
      title={saved ? "Saved to Favorites" : "Save for later review"}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border text-xs font-bold transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50",
        showLabel ? "h-8 px-2.5" : "size-8",
        saved
          ? "border-warning/35 bg-warning-subtle text-warning hover:border-warning/55"
          : "border-border bg-surface-elevated text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground",
        className
      )}
    >
      <Star
        className={cn("size-3.5", saved && "fill-current")}
        strokeWidth={2.2}
        aria-hidden="true"
      />
      {showLabel && <span>{saved ? "Saved" : "Save"}</span>}
    </button>
  )
}
