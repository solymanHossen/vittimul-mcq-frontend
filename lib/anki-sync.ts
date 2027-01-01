import type { FsrsRating } from "@/types/domain"

export type AnkiSyncMode = "AUTO" | "ON_EXIT" | "BEFORE_STUDY"

export interface AnkiStudyPrefs {
  syncMode: AnkiSyncMode
  syncBeforeStudy: boolean
  autoSyncOnExit: boolean
  dailyNewLimit: number
  dailyReviewLimit: number
  showIntervalPreviews: boolean
  keyboardShortcuts: boolean
}

export interface PendingReviewRating {
  eventKey: string
  deckId: string
  cardId: string
  rating: FsrsRating
  reviewedAtMs: number
}

export interface AnkiSyncBatchResult {
  syncedKeys: string[]
  deduplicatedKeys: string[]
  lockedKeys: string[]
  missingKeys: string[]
  failedKeys: string[]
  serverTimeMs: number
}

export const DEFAULT_ANKI_PREFS: AnkiStudyPrefs = {
  syncMode: "AUTO",
  syncBeforeStudy: true,
  autoSyncOnExit: true,
  dailyNewLimit: 20,
  dailyReviewLimit: 200,
  showIntervalPreviews: true,
  keyboardShortcuts: true,
}

const PREFS_STORAGE_KEY = "vittimul:anki-prefs:v1"
const QUEUE_STORAGE_KEY = "vittimul:anki-queue:v1"
const LAST_SYNC_STORAGE_KEY = "vittimul:anki-last-sync:v1"
const SYNC_EVENT_NAME = "vittimul:anki-sync-state"

export function normalizeAnkiPrefs(raw: unknown): AnkiStudyPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ANKI_PREFS }
  const obj = raw as Record<string, unknown>
  const syncMode: AnkiSyncMode =
    obj.syncMode === "ON_EXIT" || obj.syncMode === "BEFORE_STUDY"
      ? obj.syncMode
      : "AUTO"
  const dailyNew = Number(obj.dailyNewLimit)
  const dailyReview = Number(obj.dailyReviewLimit)
  return {
    syncMode,
    syncBeforeStudy:
      typeof obj.syncBeforeStudy === "boolean"
        ? obj.syncBeforeStudy
        : DEFAULT_ANKI_PREFS.syncBeforeStudy,
    autoSyncOnExit:
      typeof obj.autoSyncOnExit === "boolean"
        ? obj.autoSyncOnExit
        : DEFAULT_ANKI_PREFS.autoSyncOnExit,
    dailyNewLimit:
      Number.isFinite(dailyNew) && dailyNew >= 5 && dailyNew <= 100
        ? Math.round(dailyNew)
        : DEFAULT_ANKI_PREFS.dailyNewLimit,
    dailyReviewLimit:
      Number.isFinite(dailyReview) && dailyReview >= 20 && dailyReview <= 500
        ? Math.round(dailyReview)
        : DEFAULT_ANKI_PREFS.dailyReviewLimit,
    showIntervalPreviews:
      typeof obj.showIntervalPreviews === "boolean"
        ? obj.showIntervalPreviews
        : DEFAULT_ANKI_PREFS.showIntervalPreviews,
    keyboardShortcuts:
      typeof obj.keyboardShortcuts === "boolean"
        ? obj.keyboardShortcuts
        : DEFAULT_ANKI_PREFS.keyboardShortcuts,
  }
}

/**
 * Generates an idempotent event key guaranteed <= 64 chars for MySQL VarChar(64).
 */
export function createReviewEventKey(cardId: string): string {
  const cleanCard = cardId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "card"
  let rand = ""
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(10)
    crypto.getRandomValues(bytes)
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  } else {
    rand = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  }
  return `dk:${cleanCard}:${rand}`.slice(0, 64)
}

function emitSyncEvent() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME))
  }
}

export function subscribeAnkiSync(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === QUEUE_STORAGE_KEY ||
      e.key === PREFS_STORAGE_KEY ||
      e.key === LAST_SYNC_STORAGE_KEY
    ) {
      listener()
    }
  }
  window.addEventListener(SYNC_EVENT_NAME, listener)
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(SYNC_EVENT_NAME, listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function readLocalAnkiPrefs(): AnkiStudyPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_ANKI_PREFS }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_ANKI_PREFS }
    return normalizeAnkiPrefs(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_ANKI_PREFS }
  }
}

export function writeLocalAnkiPrefs(prefs: AnkiStudyPrefs): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify(normalizeAnkiPrefs(prefs))
    )
    emitSyncEvent()
  } catch {
    // Storage quota or private browsing — keep in-memory state working
  }
}

export function readPendingRatings(): PendingReviewRating[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is PendingReviewRating =>
        Boolean(item) &&
        typeof item.eventKey === "string" &&
        typeof item.deckId === "string" &&
        typeof item.cardId === "string" &&
        (item.rating === 1 ||
          item.rating === 2 ||
          item.rating === 3 ||
          item.rating === 4) &&
        typeof item.reviewedAtMs === "number"
    )
  } catch {
    return []
  }
}

function writePendingRatings(items: PendingReviewRating[]): void {
  if (typeof window === "undefined") return
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(QUEUE_STORAGE_KEY)
    } else {
      window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items))
    }
    emitSyncEvent()
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueuePendingRating(item: PendingReviewRating): void {
  const existing = readPendingRatings()
  if (existing.some((x) => x.eventKey === item.eventKey)) return
  writePendingRatings([...existing, item])
}

export function removePendingRatings(keys: Iterable<string>): void {
  const removeSet = new Set(keys)
  if (removeSet.size === 0) return
  const next = readPendingRatings().filter((x) => !removeSet.has(x.eventKey))
  writePendingRatings(next)
}

export function clearPendingRatings(): void {
  writePendingRatings([])
}

export function readLastSyncedAtMs(): number | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(LAST_SYNC_STORAGE_KEY)
    const num = Number(raw)
    return Number.isFinite(num) && num > 0 ? num : null
  } catch {
    return null
  }
}

export function writeLastSyncedAtMs(ts: number): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, String(ts))
    emitSyncEvent()
  } catch {
    // Ignore
  }
}

let inFlightFlush: Promise<{
  syncedCount: number
  lockedCount: number
  failedCount: number
  remainingCount: number
}> | null = null

export async function flushPendingRatings(options?: {
  keepalive?: boolean
}): Promise<{
  syncedCount: number
  lockedCount: number
  failedCount: number
  remainingCount: number
}> {
  if (typeof window === "undefined") {
    return { syncedCount: 0, lockedCount: 0, failedCount: 0, remainingCount: 0 }
  }
  const initial = readPendingRatings()
  if (initial.length === 0) {
    return { syncedCount: 0, lockedCount: 0, failedCount: 0, remainingCount: 0 }
  }
  if (inFlightFlush && !options?.keepalive) {
    return inFlightFlush
  }

  const run = async () => {
    let syncedCount = 0
    let lockedCount = 0
    let failedCount = 0
    const allItems = readPendingRatings()

    // Chunk at 100 items to match server validator
    for (let i = 0; i < allItems.length; i += 100) {
      const chunk = allItems.slice(i, i + 100)
      try {
        const res = await fetch("/api/v1/decks/sync", {
          method: "POST",
          credentials: "same-origin",
          keepalive: Boolean(options?.keepalive),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ratings: chunk }),
        })
        if (!res.ok) {
          failedCount += chunk.length
          break
        }
        const json = (await res.json()) as {
          success?: boolean
          data?: AnkiSyncBatchResult
        }
        if (!json.success || !json.data) {
          failedCount += chunk.length
          break
        }
        const toRemove = [
          ...json.data.syncedKeys,
          ...json.data.deduplicatedKeys,
          ...json.data.missingKeys,
        ]
        removePendingRatings(toRemove)
        syncedCount +=
          json.data.syncedKeys.length + json.data.deduplicatedKeys.length
        lockedCount += json.data.lockedKeys.length
        failedCount += json.data.failedKeys.length
        if (
          json.data.syncedKeys.length > 0 ||
          json.data.deduplicatedKeys.length > 0
        ) {
          writeLastSyncedAtMs(json.data.serverTimeMs || Date.now())
        }
      } catch {
        failedCount += chunk.length
        break
      }
    }

    return {
      syncedCount,
      lockedCount,
      failedCount,
      remainingCount: readPendingRatings().length,
    }
  }

  if (options?.keepalive) {
    return run()
  }

  inFlightFlush = run().finally(() => {
    inFlightFlush = null
  })
  return inFlightFlush
}
