"use client"

import { AlertCircle, RefreshCw } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface QueryErrorAlertProps {
  title?: string
  description?: string
  onRetry?: () => void
  className?: string
}

export function QueryErrorAlert({
  title = "Could not load data",
  description = "A network or server error occurred. Please try again.",
  onRetry,
  className,
}: QueryErrorAlertProps) {
  return (
    <Alert
      variant="destructive"
      role="alert"
      className={cn("rounded-lg", className)}
    >
      <AlertCircle aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{description}</span>
        {onRetry && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="shrink-0"
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Retry
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}
