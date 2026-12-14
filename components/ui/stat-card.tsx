import * as React from "react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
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
    <Card
      className={cn(
        "min-w-0 gap-4 border-border/50 py-6 shadow-none sm:py-8",
        className
      )}
    >
      <CardHeader className="px-5 sm:px-7">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground sm:text-base">
            {label}
          </p>
          {icon && (
            <span
              className="shrink-0 text-muted-foreground [&_svg]:size-4"
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-5 sm:px-7">
        <p
          className={cn(
            "text-4xl font-medium tracking-tight wrap-anywhere tabular-nums sm:text-5xl",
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
        {hint && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {hint}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
