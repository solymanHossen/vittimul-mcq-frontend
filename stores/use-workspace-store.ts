"use client"

import { create } from "zustand"
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware"

import type {
  OptionLabelStyle,
  ReadingFontScale,
  ReadingTheme,
} from "@/lib/bangla"

const LEGACY_TRACK_STORAGE_KEY = "vittimul:selectedTrack"
const STORE_STORAGE_KEY = "vittimul:workspace-store"

const safeBrowserStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === "undefined") return null
    try {
      return window.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return
    try {
      window.localStorage.setItem(name, value)
    } catch {
      // Ignore QuotaExceededError / SecurityError in private mode so state & logout never crash
    }
  },
  removeItem: (name) => {
    if (typeof window === "undefined") return
    try {
      window.localStorage.removeItem(name)
    } catch {
      // Ignore storage errors
    }
  },
}

interface WorkspaceStoreState {
  selectedCategoryCode: string
  remindedExamIds: string[]
  hideReviewGuide: boolean
  optionLabelStyle: OptionLabelStyle
  readingTheme: ReadingTheme
  readingFontScale: ReadingFontScale
  hasHydrated: boolean
  setSelectedCategoryCode: (code: string) => void
  toggleExamReminder: (examId: string) => boolean
  dismissReviewGuide: () => void
  setOptionLabelStyle: (style: OptionLabelStyle) => void
  setReadingTheme: (theme: ReadingTheme) => void
  setReadingFontScale: (scale: ReadingFontScale) => void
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
      optionLabelStyle: "AUTO",
      readingTheme: "DEFAULT",
      readingFontScale: "MD",
      hasHydrated: false,

      setSelectedCategoryCode: (code: string) => {
        const normalized = code.trim() || "ALL"
        set({ selectedCategoryCode: normalized })
        safeBrowserStorage.setItem(LEGACY_TRACK_STORAGE_KEY, normalized)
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

      setOptionLabelStyle: (style) => set({ optionLabelStyle: style }),

      setReadingTheme: (theme) => set({ readingTheme: theme }),

      setReadingFontScale: (scale) => set({ readingFontScale: scale }),

      setHasHydrated: (value: boolean) => set({ hasHydrated: value }),

      reset: () => {
        safeBrowserStorage.removeItem(LEGACY_TRACK_STORAGE_KEY)
        safeBrowserStorage.removeItem(STORE_STORAGE_KEY)
        set({
          selectedCategoryCode: "ALL",
          remindedExamIds: [],
          hideReviewGuide: false,
        })
      },
    }),
    {
      name: STORE_STORAGE_KEY,
      storage: createJSONStorage(() => safeBrowserStorage),
      partialize: (state) => ({
        selectedCategoryCode: state.selectedCategoryCode,
        remindedExamIds: state.remindedExamIds,
        hideReviewGuide: state.hideReviewGuide,
        optionLabelStyle: state.optionLabelStyle,
        readingTheme: state.readingTheme,
        readingFontScale: state.readingFontScale,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) {
          useWorkspaceStore.setState({ hasHydrated: true })
          return
        }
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
