"use client"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { PaginationMeta } from "@/lib/pagination"
import { ChevronLeft, ChevronRight } from "lucide-react"

interface PaginationBarProps {
  pagination: PaginationMeta | null | undefined
  onPageChange: (nextPage: number) => void
  loading?: boolean
  className?: string
}

export function PaginationBar({
  pagination,
  onPageChange,
  loading = false,
  className,
}: PaginationBarProps) {
  if (!pagination || pagination.totalPages <= 1) return null

  const { page, pageSize, total, totalPages } = pagination
  const startItem = (page - 1) * pageSize + 1
  const endItem = Math.min(page * pageSize, total)

  const pageNumbers: Array<number | "ellipsis"> = []
  if (totalPages <= 5) {
    for (let p = 1; p <= totalPages; p++) pageNumbers.push(p)
  } else {
    pageNumbers.push(1)
    if (page > 3) pageNumbers.push("ellipsis")
    const from = Math.max(2, page - 1)
    const to = Math.min(totalPages - 1, page + 1)
    for (let p = from; p <= to; p++) pageNumbers.push(p)
    if (page < totalPages - 2) pageNumbers.push("ellipsis")
    pageNumbers.push(totalPages)
  }

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 pt-1",
        className
      )}
    >
      <p className="text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
        Showing{" "}
        <span className="font-extrabold text-foreground">
          {startItem}–{endItem}
        </span>{" "}
        of <span className="font-extrabold text-foreground">{total}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-10 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold hover:border-primary/40 hover:bg-muted/50 disabled:opacity-45 sm:h-8 sm:px-2.5"
        >
          <ChevronLeft data-icon="inline-start" aria-hidden="true" />
          Prev
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {pageNumbers.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`e-${idx}`}
                className="px-2 text-xs font-bold text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === page ? "default" : "outline"}
                size="icon-sm"
                disabled={loading}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
                className={cn(
                  "min-h-10 min-w-10 rounded-md text-xs font-extrabold tabular-nums sm:min-h-0 sm:min-w-0 sm:size-8",
                  item !== page &&
                    "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/50"
                )}
              >
                {item}
              </Button>
            )
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-10 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold hover:border-primary/40 hover:bg-muted/50 disabled:opacity-45 sm:h-8 sm:px-2.5"
        >
          Next
          <ChevronRight data-icon="inline-end" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}
