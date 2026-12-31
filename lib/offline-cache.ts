"use client"

/**
 * Lightweight browser offline snapshot cache (localStorage with safe quota fallback)
 * for saving study papers, exam question sheets, and study notes offline.
 */

const STORAGE_KEY = "vittimul:offline-packs:v1"
const MAX_PACKS = 25

export interface OfflinePackItem {
  id: string
  kind: "PAPER" | "ARCHIVE_EXAM" | "STUDY_RESOURCE"
  title: string
  subtitle?: string
  savedAtMs: number
  questionCount?: number
  payload: unknown
}

function readAllRaw(): OfflinePackItem[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as OfflinePackItem[]) : []
  } catch {
    return []
  }
}

function writeAllRaw(items: OfflinePackItem[]): boolean {
  if (typeof window === "undefined") return false
  let candidate = items.slice(0, MAX_PACKS)
  while (candidate.length > 0) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(candidate))
      window.dispatchEvent(new Event("vittimul:offline-updated"))
      return true
    } catch {
      // Evict the oldest pack and retry on QuotaExceededError
      if (candidate.length <= 1) return false
      candidate = candidate.slice(0, candidate.length - 1)
    }
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, "[]")
    window.dispatchEvent(new Event("vittimul:offline-updated"))
    return true
  } catch {
    return false
  }
}

export function listOfflinePacks(): OfflinePackItem[] {
  return readAllRaw().sort((a, b) => b.savedAtMs - a.savedAtMs)
}

export function getOfflinePack(id: string): OfflinePackItem | null {
  return readAllRaw().find((item) => item.id === id) ?? null
}

export function isSavedOffline(id: string): boolean {
  return readAllRaw().some((item) => item.id === id)
}

export function saveOfflinePack(
  pack: Omit<OfflinePackItem, "savedAtMs">
): boolean {
  const existing = readAllRaw().filter((item) => item.id !== pack.id)
  return writeAllRaw([{ ...pack, savedAtMs: Date.now() }, ...existing])
}

export function removeOfflinePack(id: string): boolean {
  const next = readAllRaw().filter((item) => item.id !== id)
  return writeAllRaw(next)
}
