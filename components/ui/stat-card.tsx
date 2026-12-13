import * as React from "react"
import { Card, CardContent } from "@/components/ui/card"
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
    <Card className={cn("min-w-0 rounded-3xl border-0 shadow-none", className)}>
      <CardContent className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <p
              className={cn(
                "text-3xl font-normal tracking-tight wrap-anywhere tabular-nums sm:text-4xl",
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
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              {icon}
            </div>
          )}
        </div>
        {hint && (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {hint}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
