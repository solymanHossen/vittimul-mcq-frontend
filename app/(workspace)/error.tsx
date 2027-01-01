"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { cn } from "@/lib/utils"
import { useEffect } from "react"
import Link from "next/link"
import { RefreshCw, Home } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function WorkspaceError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    console.error("[workspace-error]", error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <section
        className={cn(CARD_SURFACE_CLASS, "w-full max-w-lg p-8 text-center")}
      >
        <span className="mx-auto mb-5 flex size-12 items-center justify-center rounded-md bg-destructive-subtle text-destructive-text">
          <RefreshCw className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
          This section could not load
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed font-medium text-muted-foreground">
          A temporary issue interrupted this view. Retry to reload your latest
          progress, or return to your dashboard.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button type="button" onClick={() => retry()}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">
              <Home data-icon="inline-start" aria-hidden="true" />
              Dashboard
            </Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
