"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { cn } from "@/lib/utils"
import { useEffect } from "react"
import Link from "next/link"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    console.error("[route-error]", error)
  }, [error])

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5 text-foreground">
      <section
        className={cn(
          CARD_SURFACE_CLASS,
          "w-full max-w-lg p-8 text-center sm:p-10"
        )}
      >
        <span className="mx-auto mb-6 flex size-14 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <RefreshCw className="size-7" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Something needs another try.
        </h1>
        <p className="mt-3 text-sm leading-relaxed font-medium text-muted-foreground sm:text-base">
          We couldn’t load this page. Try again, or return home and continue
          from there.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={() => retry()}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </section>
    </main>
  )
}
