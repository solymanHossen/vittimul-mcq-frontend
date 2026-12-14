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
        "flex flex-wrap items-center justify-between gap-3 pt-2",
        className
      )}
    >
      <p className="text-sm text-muted-foreground tabular-nums">
        Showing <span className="font-semibold text-foreground">{startItem}–{endItem}</span>{" "}
        of <span className="font-semibold text-foreground">{total}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-9 rounded-full bg-card px-3.5 text-sm shadow-xs hover:bg-secondary disabled:opacity-45"
        >
          <ChevronLeft className="size-4" />
          Prev
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {pageNumbers.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`e-${idx}`}
                className="px-2 text-sm text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === page ? "default" : "ghost"}
                size="icon"
                disabled={loading}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
                className={cn(
                  "size-9 rounded-full text-sm font-medium tabular-nums",
                  item === page
                    ? "shadow-xs"
                    : "bg-card text-foreground shadow-xs hover:bg-secondary"
                )}
              >
                {item}
              </Button>
            )
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-9 rounded-full bg-card px-3.5 text-sm shadow-xs hover:bg-secondary disabled:opacity-45"
        >
          Next
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  )
}
