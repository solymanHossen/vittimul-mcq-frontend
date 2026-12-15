import { Suspense } from "react"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"
import { Skeleton } from "@/components/ui/skeleton"

const VALID_MODES = new Set(["TODAY", "DUE", "MISTAKES", "FAVORITES", "NEW"])

type PracticeSearchParams = Promise<{
  mode?: string | string[]
  deck?: string | string[]
  view?: string | string[]
}>

function PracticeShellFallback() {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl flex-col gap-6"
      aria-label="Loading Spaced Review"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-48 rounded-full" />
        <Skeleton className="h-10 w-32 rounded-full" />
      </div>
      <Skeleton className="h-11 w-64 rounded-full" />
      <Skeleton className="h-40 w-full rounded-3xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="h-52 w-full rounded-3xl" />
      </div>
    </div>
  )
}

async function PracticeContent({
  searchParams,
}: {
  searchParams: PracticeSearchParams
}) {
  const params = await searchParams
  const rawMode =
    typeof params.mode === "string" ? params.mode.trim().toUpperCase() : ""
  const initialMode = VALID_MODES.has(rawMode)
    ? (rawMode as "TODAY" | "DUE" | "MISTAKES" | "FAVORITES" | "NEW")
    : undefined
  const initialDeckId =
    typeof params.deck === "string" ? params.deck.trim().slice(0, 64) : undefined
  const initialView =
    initialMode || params.view === "review" ? "review" : "decks"

  return (
    <FsrsDeckClient
      key={`${initialDeckId ?? ""}-${initialMode ?? ""}-${initialView}`}
      initialDeckId={initialDeckId}
      initialMode={initialMode}
      initialView={initialView}
    />
  )
}

export default function PracticePage({
  searchParams,
}: {
  searchParams: PracticeSearchParams
}) {
  return (
    <Suspense fallback={<PracticeShellFallback />}>
      <PracticeContent searchParams={searchParams} />
    </Suspense>
  )
}
