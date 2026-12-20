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
      className="flex w-full min-w-0 flex-col gap-3"
      role="status"
      aria-label="Loading Spaced Review"
      aria-busy="true"
    >
      <span className="sr-only">Loading Spaced Review…</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-44 rounded-sm" />
            <Skeleton className="h-4 w-60 rounded-sm" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-md" />
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>
      <Skeleton className="h-9 w-60 rounded-md" />
      <Skeleton className="h-20 w-full rounded-lg bg-surface-elevated shadow-2xs" />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
      </div>
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
        <Skeleton className="h-18 w-full rounded-lg bg-surface-elevated shadow-2xs" />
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
  const rawView =
    typeof params.view === "string" ? params.view.trim().toLowerCase() : ""
  const initialView: "decks" | "review" | "saved" =
    initialMode || rawView === "review"
      ? "review"
      : rawView === "saved" || rawView === "favorites"
        ? "saved"
        : "decks"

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
