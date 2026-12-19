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
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-out disabled:pointer-events-none disabled:opacity-50",
        showLabel ? "h-8 px-3" : "size-8",
        saved
          ? "bg-warning-subtle text-warning shadow-2xs hover:bg-warning-subtle/90"
          : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground",
        className
      )}
    >
      <Star
        className={cn("size-3.5 transition-transform", saved && "scale-110 fill-current")}
        strokeWidth={2}
        aria-hidden="true"
      />
      {showLabel && <span>{saved ? "Saved" : "Save"}</span>}
    </button>
  )
}
