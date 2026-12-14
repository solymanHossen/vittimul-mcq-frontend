"use client"

import { useEffect, useMemo, useState } from "react"
import debounce from "debounce"

/**
 * Returns a debounced copy of `value` powered by the `debounce` package.
 * Automatically clears any pending timer when the component unmounts or delay changes.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState<T>(value)

  const updateDebounced = useMemo(
    () =>
      debounce((next: T) => {
        setDebounced(next)
      }, delayMs),
    [delayMs]
  )

  useEffect(() => {
    updateDebounced(value)
  }, [value, updateDebounced])

  useEffect(() => {
    return () => {
      updateDebounced.clear()
    }
  }, [updateDebounced])

  return debounced
}
