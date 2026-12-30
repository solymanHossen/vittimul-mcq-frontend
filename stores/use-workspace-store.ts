"use client"

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

const LEGACY_TRACK_STORAGE_KEY = "vittimul:selectedTrack"
const STORE_STORAGE_KEY = "vittimul:workspace-store"

interface WorkspaceStoreState {
  selectedCategoryCode: string
  remindedExamIds: string[]
  hideReviewGuide: boolean
  hasHydrated: boolean
  setSelectedCategoryCode: (code: string) => void
  toggleExamReminder: (examId: string) => boolean
  dismissReviewGuide: () => void
  setHasHydrated: (value: boolean) => void
  reset: () => void
}

function readLegacyTrackCode(): string | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(LEGACY_TRACK_STORAGE_KEY)
    return raw && raw.trim().length > 0 ? raw.trim() : null
  } catch {
    return null
  }
}

export const useWorkspaceStore = create<WorkspaceStoreState>()(
  persist(
    (set, get) => ({
      selectedCategoryCode: "ALL",
      remindedExamIds: [],
      hideReviewGuide: false,
      hasHydrated: false,

      setSelectedCategoryCode: (code: string) => {
        const normalized = code.trim() || "ALL"
        set({ selectedCategoryCode: normalized })
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(LEGACY_TRACK_STORAGE_KEY, normalized)
          } catch {
            // ignore storage errors
          }
        }
      },

      toggleExamReminder: (examId: string) => {
        const current = get().remindedExamIds
        const exists = current.includes(examId)
        const next = exists
          ? current.filter((id) => id !== examId)
          : [...current, examId]
        set({ remindedExamIds: next })
        return !exists
      },

      dismissReviewGuide: () => set({ hideReviewGuide: true }),

      setHasHydrated: (value: boolean) => set({ hasHydrated: value }),

      reset: () => {
        set({
          selectedCategoryCode: "ALL",
          remindedExamIds: [],
          hideReviewGuide: false,
        })
        if (typeof window !== "undefined") {
          try {
            window.localStorage.removeItem(LEGACY_TRACK_STORAGE_KEY)
            window.localStorage.removeItem(STORE_STORAGE_KEY)
          } catch {
            // ignore storage errors
          }
        }
      },
    }),
    {
      name: STORE_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        selectedCategoryCode: state.selectedCategoryCode,
        remindedExamIds: state.remindedExamIds,
        hideReviewGuide: state.hideReviewGuide,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return
        if (state.selectedCategoryCode === "ALL") {
          const legacy = readLegacyTrackCode()
          if (legacy && legacy !== "ALL") {
            state.setSelectedCategoryCode(legacy)
          }
        }
        state.setHasHydrated(true)
      },
    }
  )
)
