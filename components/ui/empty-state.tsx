import * as React from "react"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { cn } from "@/lib/utils"

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Empty
      className={cn(
        "rounded-lg border border-dashed border-border bg-surface-elevated px-5 py-8",
        className
      )}
    >
      <EmptyHeader className="max-w-md">
        {icon && (
          <EmptyMedia
            variant="icon"
            className="mb-1 size-11 rounded-lg bg-accent text-accent-text [&_svg:not([class*='size-'])]:size-5"
          >
            {icon}
          </EmptyMedia>
        )}
        <EmptyTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
          {title}
        </EmptyTitle>
        {description && (
          <EmptyDescription className="text-sm leading-relaxed font-semibold text-muted-foreground">
            {description}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {action && <EmptyContent className="mt-1">{action}</EmptyContent>}
    </Empty>
  )
}
