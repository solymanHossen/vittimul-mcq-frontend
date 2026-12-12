"use client"
import Link from "next/link"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5 text-foreground">
      <section className="w-full max-w-lg rounded-[2rem] bg-card p-8 text-center sm:p-12">
        <span className="mx-auto mb-6 flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-foreground">
          <RefreshCw className="size-8" />
        </span>
        <h1 className="text-3xl font-normal tracking-tight">
          Something needs another try.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          We couldn’t load this page. Try again, or return home and continue
          from there.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={retry}>
            <RefreshCw data-icon="inline-start" />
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
