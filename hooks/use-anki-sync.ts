"use client"

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  DEFAULT_ANKI_PREFS,
  flushPendingRatings,
  normalizeAnkiPrefs,
  readLastSyncedAtMs,
  readLocalAnkiPrefs,
  readPendingRatings,
  subscribeAnkiSync,
  writeLocalAnkiPrefs,
  type AnkiStudyPrefs,
} from "@/lib/anki-sync"

const SERVER_SNAPSHOT = JSON.stringify({
  prefs: DEFAULT_ANKI_PREFS,
  pendingCount: 0,
  lastSyncedAtMs: null as number | null,
})

function getClientSnapshot(): string {
  return JSON.stringify({
    prefs: readLocalAnkiPrefs(),
    pendingCount: readPendingRatings().length,
    lastSyncedAtMs: readLastSyncedAtMs(),
  })
}

export function useAnkiSync(options?: { fetchPrefs?: boolean }) {
  const queryClient = useQueryClient()
  const fetchPrefs = options?.fetchPrefs ?? true

  const rawSnapshot = useSyncExternalStore(
    subscribeAnkiSync,
    getClientSnapshot,
    () => SERVER_SNAPSHOT
  )

  const localState = useMemo(() => {
    try {
      const parsed = JSON.parse(rawSnapshot) as {
        prefs: AnkiStudyPrefs
        pendingCount: number
        lastSyncedAtMs: number | null
      }
      return {
        prefs: normalizeAnkiPrefs(parsed.prefs),
        pendingCount: parsed.pendingCount ?? 0,
        lastSyncedAtMs: parsed.lastSyncedAtMs ?? null,
      }
    } catch {
      return {
        prefs: DEFAULT_ANKI_PREFS,
        pendingCount: 0,
        lastSyncedAtMs: null,
      }
    }
  }, [rawSnapshot])

  const prefsQuery = useQuery({
    queryKey: ["decks", "sync-prefs"],
    queryFn: async ({ signal }) => {
      const res = await api.get<{ prefs: AnkiStudyPrefs; serverTimeMs: number }>(
        "/decks/sync",
        { signal }
      )
      const normalized = normalizeAnkiPrefs(res.data.prefs)
      writeLocalAnkiPrefs(normalized)
      return normalized
    },
    enabled: fetchPrefs,
    staleTime: 2 * 60_000,
    retry: 1,
  })

  const savePrefsMutation = useMutation({
    mutationFn: async (next: AnkiStudyPrefs) => {
      const normalized = normalizeAnkiPrefs(next)
      writeLocalAnkiPrefs(normalized)
      const res = await api.put<{ prefs: AnkiStudyPrefs; serverTimeMs: number }>(
        "/decks/sync",
        normalized
      )
      return normalizeAnkiPrefs(res.data.prefs)
    },
    onSuccess: (saved) => {
      writeLocalAnkiPrefs(saved)
      queryClient.setQueryData(["decks", "sync-prefs"], saved)
      toast.success("Sync settings saved to database")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Saved locally, but could not update database settings."
      )
    },
  })

  const flushAndRefresh = useCallback(
    async (opts?: { silent?: boolean }) => {
      const result = await flushPendingRatings()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.decks.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        }),
      ])
      if (!opts?.silent) {
        if (result.syncedCount > 0 && result.lockedCount > 0) {
          toast.success(
            `Synced ${result.syncedCount} review${result.syncedCount === 1 ? "" : "s"}. ${result.lockedCount} paused until live exam ends.`
          )
        } else if (result.syncedCount > 0) {
          toast.success(
            `Synced ${result.syncedCount} review${result.syncedCount === 1 ? "" : "s"} to database`
          )
        } else if (result.lockedCount > 0) {
          toast.info(
            `${result.lockedCount} MCQ review${result.lockedCount === 1 ? "" : "s"} kept safely queued until your live exam finishes.`
          )
        } else if (result.failedCount > 0) {
          toast.error(
            `Could not sync ${result.failedCount} review${result.failedCount === 1 ? "" : "s"}. They remain safely queued.`
          )
        } else {
          toast.success("Synced")
        }
      }
      return result
    },
    [queryClient]
  )

  const prefs = prefsQuery.data ?? localState.prefs

  // Auto-flush queued ratings when browser comes back online
  useEffect(() => {
    const onOnline = () => {
      if (readPendingRatings().length > 0 && (prefs.syncMode === "AUTO" || prefs.autoSyncOnExit)) {
        void flushAndRefresh({ silent: true })
      }
    }
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [prefs.syncMode, prefs.autoSyncOnExit, flushAndRefresh])

  return {
    prefs,
    pendingCount: localState.pendingCount,
    lastSyncedAtMs: localState.lastSyncedAtMs,
    isSavingPrefs: savePrefsMutation.isPending,
    savePrefs: savePrefsMutation.mutate,
    savePrefsAsync: savePrefsMutation.mutateAsync,
    flushAndRefresh,
  }
}
