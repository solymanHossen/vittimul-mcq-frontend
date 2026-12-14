import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PageHeaderProps {
  title: string
  actions?: ReactNode
  children?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  actions,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="min-w-0 text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {actions}
          </div>
        )}
      </div>
      {children}
    </header>
  )
}
