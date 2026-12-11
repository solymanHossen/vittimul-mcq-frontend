import * as React from "react"
import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: string | number
  hint?: string
  icon?: React.ReactNode
  tone?: "default" | "primary" | "success" | "warning" | "destructive"
  className?: string
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-border bg-card p-6 transition-colors hover:bg-muted/40",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p
            className={cn(
              "text-3xl font-semibold tracking-tight",
              {
                default: "text-foreground",
                primary: "text-primary",
                success: "text-success",
                warning: "text-warning",
                destructive: "text-destructive",
              }[tone]
            )}
          >
            {value}
          </p>
        </div>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
            {icon}
          </div>
        )}
      </div>
      {hint && (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
