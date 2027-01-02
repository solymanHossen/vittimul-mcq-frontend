"use client"

import { createContext, useCallback, useContext, useMemo } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  buildPreparationConfigKey,
  type PreparationCreateInput,
  type PreparationKeysResponse,
  type PreparationSavedKeyEntry,
} from "@/types/preparation"

interface PreparationSavedContextValue {
  getSavedEntry: (
    item: PreparationCreateInput
  ) => PreparationSavedKeyEntry | null
  isActiveSaved: (item: PreparationCreateInput) => boolean
  markSavedLocally: (item: PreparationCreateInput, id: string) => void
  removeLocally: (item: PreparationCreateInput) => void
}

const PreparationSavedContext =
  createContext<PreparationSavedContextValue | null>(null)

export function PreparationSavedProvider({
  children,
  enabled = true,
}: {
  children: React.ReactNode
  enabled?: boolean
}) {
  const queryClient = useQueryClient()

  const keysQuery = useQuery({
    queryKey: queryKeys.preparation.keys,
    enabled,
    staleTime: 60 * 1000,
    queryFn: async ({ signal }) => {
      const res = await api.get<PreparationKeysResponse>(
        "/preparation?keysOnly=1",
        { signal }
      )
      return res.data
    },
  })

  const keysMap = useMemo(
    () => keysQuery.data?.keys ?? {},
    [keysQuery.data?.keys]
  )

  const getSavedEntry = useCallback(
    (item: PreparationCreateInput): PreparationSavedKeyEntry | null => {
      const key = buildPreparationConfigKey(item)
      return keysMap[key] ?? null
    },
    [keysMap]
  )

  const isActiveSaved = useCallback(
    (item: PreparationCreateInput): boolean => {
      const entry = getSavedEntry(item)
      return Boolean(entry && !entry.completed)
    },
    [getSavedEntry]
  )

  const markSavedLocally = useCallback(
    (item: PreparationCreateInput, id: string) => {
      const key = buildPreparationConfigKey(item)
      queryClient.setQueryData<PreparationKeysResponse>(
        queryKeys.preparation.keys,
        (prev) => {
          const nextKeys = { ...(prev?.keys ?? {}), [key]: { id, completed: false } }
          const activeCount = Object.values(nextKeys).filter(
            (v) => !v.completed
          ).length
          return { keys: nextKeys, activeCount }
        }
      )
    },
    [queryClient]
  )

  const removeLocally = useCallback(
    (item: PreparationCreateInput) => {
      const key = buildPreparationConfigKey(item)
      queryClient.setQueryData<PreparationKeysResponse>(
        queryKeys.preparation.keys,
        (prev) => {
          if (!prev) return prev
          const nextKeys = { ...prev.keys }
          delete nextKeys[key]
          const activeCount = Object.values(nextKeys).filter(
            (v) => !v.completed
          ).length
          return { keys: nextKeys, activeCount }
        }
      )
    },
    [queryClient]
  )

  const value = useMemo<PreparationSavedContextValue>(
    () => ({
      getSavedEntry,
      isActiveSaved,
      markSavedLocally,
      removeLocally,
    }),
    [getSavedEntry, isActiveSaved, markSavedLocally, removeLocally]
  )

  return (
    <PreparationSavedContext.Provider value={value}>
      {children}
    </PreparationSavedContext.Provider>
  )
}

export function usePreparationSaved(): PreparationSavedContextValue | null {
  return useContext(PreparationSavedContext)
}
