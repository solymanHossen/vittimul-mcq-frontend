import type { Metadata } from "next"
import { Suspense } from "react"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Spaced Review" }

const VALID_MODES = new Set(["TODAY", "DUE", "MISTAKES", "FAVORITES", "NEW"])

type PracticeSearchParams = Promise<{
  mode?: string | string[]
  deck?: string | string[]
  view?: string | string[]
}>

function PracticeShellFallback() {
  return (
    <div
      className="flex w-full min-w-0 flex-col gap-5 sm:gap-6"
      role="status"
      aria-label="Loading Spaced Review"
      aria-busy="true"
    >
      <span className="sr-only">Loading Spaced Review…</span>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-11 w-56 rounded-xl" />
        <Skeleton className="h-12 w-32 rounded-xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl sm:max-w-md" />
      <Skeleton className="h-40 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-10 w-40 rounded-xl" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-72 rounded-3xl" />
        ))}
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
    typeof params.deck === "string"
      ? params.deck.trim().slice(0, 64)
      : undefined
  const rawView =
    typeof params.view === "string" ? params.view.trim().toLowerCase() : ""
  const initialView: "decks" | "review" | "saved" | "wrong" =
    initialMode || rawView === "review"
      ? "review"
      : rawView === "wrong" || rawView === "mistakes"
        ? "wrong"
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
