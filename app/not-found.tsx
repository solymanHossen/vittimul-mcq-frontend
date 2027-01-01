import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { cn } from "@/lib/utils"

import type { Metadata } from "next"
import Link from "next/link"
import { Compass, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5 text-foreground">
      <section
        className={cn(
          CARD_SURFACE_CLASS,
          "w-full max-w-lg p-8 text-center sm:p-10"
        )}
      >
        <span className="mx-auto mb-6 flex size-14 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Compass className="size-7" aria-hidden="true" />
        </span>
        <p className="mb-2 text-sm font-bold text-primary">
          404 · Page not found
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Let’s find your way back.
        </h1>
        <p className="mt-3 text-sm leading-relaxed font-medium text-muted-foreground sm:text-base">
          This page may have moved. Your next step is still waiting in your
          learning workspace.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/">
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back to home
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Your workspace</Link>
          </Button>
        </div>
      </section>
    </main>
  )
}
