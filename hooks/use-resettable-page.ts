"use client"

import { useState } from "react"

type PageUpdater = number | ((prev: number) => number)

/**
 * Tracks a 1-based page number that automatically resets to 1 whenever
 * `resetKey` changes, without calling setState inside an effect.
 */
export function useResettablePage(
  resetKey: string
): [number, (nextPage: PageUpdater) => void] {
  const [state, setState] = useState<{ key: string; page: number }>({
    key: resetKey,
    page: 1,
  })

  const page = state.key === resetKey ? state.page : 1

  const setPage = (nextPage: PageUpdater) => {
    setState((prev) => {
      const current = prev.key === resetKey ? prev.page : 1
      const resolved =
        typeof nextPage === "function" ? nextPage(current) : nextPage
      return { key: resetKey, page: Math.max(1, resolved) }
    })
  }

  return [page, setPage]
}
