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
    <Empty className={cn("rounded-3xl bg-card px-6 py-14", className)}>
      <EmptyHeader className="max-w-md">
        {icon && (
          <EmptyMedia
            variant="icon"
            className="mb-2 size-14 rounded-2xl bg-accent text-accent-foreground [&_svg:not([class*='size-'])]:size-6"
          >
            {icon}
          </EmptyMedia>
        )}
        <EmptyTitle className="text-lg font-medium text-foreground">
          {title}
        </EmptyTitle>
        {description && (
          <EmptyDescription className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {action && <EmptyContent className="mt-1">{action}</EmptyContent>}
    </Empty>
  )
}
