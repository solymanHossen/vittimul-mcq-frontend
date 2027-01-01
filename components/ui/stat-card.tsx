import * as React from "react"
import { cn } from "@/lib/utils"
import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"

interface StatCardProps {
  label: string
  value: string | number
  unit?: string
  hint?: string
  icon?: React.ReactNode
  tone?: "default" | "primary" | "success" | "warning" | "destructive"
  className?: string
}

const TONE_STYLES = {
  default: {
    icon: "bg-muted text-foreground",
    value: "text-foreground",
  },
  primary: {
    icon: "bg-accent text-accent-text",
    value: "text-accent-text",
  },
  success: {
    icon: "bg-success-subtle text-success",
    value: "text-success",
  },
  warning: {
    icon: "bg-warning-subtle text-warning",
    value: "text-warning",
  },
  destructive: {
    icon: "bg-destructive-subtle text-destructive-text",
    value: "text-destructive-text",
  },
} as const

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon,
  tone = "default",
  className,
}: StatCardProps) {
  const styles = TONE_STYLES[tone]

  return (
    <div
      data-slot="stat-card"
      className={cn(
        CARD_SURFACE_CLASS,
        "flex min-w-0 items-center gap-3 px-3.5 py-2.5",
        className
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md [&_svg]:size-4.5",
            styles.icon
          )}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-extrabold text-muted-foreground">
          {label}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-1">
          <p
            className={cn(
              "text-xl leading-none font-extrabold tracking-tight wrap-anywhere tabular-nums sm:text-2xl",
              styles.value
            )}
          >
            {value}
          </p>
          {unit && (
            <span className="text-xs font-extrabold text-muted-foreground">
              {unit}
            </span>
          )}
        </div>
        {hint && (
          <p className="mt-1 truncate text-xs font-bold text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
    </div>
  )
}
