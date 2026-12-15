import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"

const VALID_MODES = new Set(["TODAY", "DUE", "MISTAKES", "FAVORITES", "NEW"])

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string | string[]
    deck?: string | string[]
    view?: string | string[]
  }>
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
