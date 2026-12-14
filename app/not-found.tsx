import Link from "next/link"
import { Compass, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-5 text-foreground">
      <section className="w-full max-w-lg rounded-[2rem] bg-card p-8 text-center sm:p-12">
        <span className="mx-auto mb-6 flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-foreground">
          <Compass className="size-8" />
        </span>
        <p className="mb-3 text-sm font-medium text-primary">
          404 · Page not found
        </p>
        <h1 className="text-3xl font-normal tracking-tight">
          Let’s find your way back.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          This page may have moved. Your next step is still waiting in your
          learning workspace.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/">
              <ArrowLeft data-icon="inline-start" />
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
