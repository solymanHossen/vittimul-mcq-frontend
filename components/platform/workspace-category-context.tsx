"use client"

import * as React from "react"
import { createContext, useContext, useEffect, useMemo } from "react"
import { useTheme } from "next-themes"
import {
  DEFAULT_BRAND_COLOR,
  applyCategoryBadgeTokensToDocument,
  normalizeHexColor,
} from "@/lib/brand-colors"
import type { ExamCategory } from "@/types/domain"

export interface WorkspaceCategoryContextValue {
  categories: ExamCategory[]
  selectedCode: string
  activeCategory: ExamCategory | null
  setSelectedCode: (code: string) => void
  getCategoryForExam: (input: {
    categoryId?: string | null
    categoryCode?: string | null
    targetTrack?: string | null
  }) => ExamCategory | undefined
  getCategoryBrandColor: (codeOrId?: string | null) => string
}

const WorkspaceCategoryContext =
  createContext<WorkspaceCategoryContextValue | null>(null)

export function WorkspaceCategoryProvider({
  categories,
  selectedCode,
  setSelectedCode,
  isAdminPage,
  children,
}: {
  categories: ExamCategory[]
  selectedCode: string
  setSelectedCode: (code: string) => void
  isAdminPage: boolean
  children: React.ReactNode
}) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"

  const activeCategory = useMemo(() => {
    if (!selectedCode || selectedCode.toUpperCase() === "ALL") return null
    const needle = selectedCode.trim().toLowerCase()
    return (
      categories.find(
        (c) =>
          c.code.toLowerCase() === needle ||
          c.name.toLowerCase() === needle ||
          c.slug.toLowerCase() === needle ||
          c.id === selectedCode
      ) ?? null
    )
  }, [categories, selectedCode])

  // Scope active category brand color strictly to category badges (keep core theme stable)
  useEffect(() => {
    if (isAdminPage || !activeCategory) {
      applyCategoryBadgeTokensToDocument(null, isDark)
    } else {
      applyCategoryBadgeTokensToDocument(activeCategory.brandColor, isDark)
    }
    return () => {
      applyCategoryBadgeTokensToDocument(null, isDark)
    }
  }, [activeCategory, isAdminPage, isDark])

  const value = useMemo<WorkspaceCategoryContextValue>(() => {
    const byId = new Map<string, ExamCategory>()
    const byCode = new Map<string, ExamCategory>()
    for (const c of categories) {
      byId.set(c.id, c)
      byCode.set(c.code.toUpperCase(), c)
    }

    const getCategoryForExam: WorkspaceCategoryContextValue["getCategoryForExam"] =
      ({ categoryId, categoryCode, targetTrack }) => {
        if (categoryId && byId.has(categoryId)) return byId.get(categoryId)
        if (categoryCode) {
          const hit = byCode.get(categoryCode.toUpperCase())
          if (hit) return hit
        }
        if (targetTrack) {
          const hit = byCode.get(targetTrack.toUpperCase())
          if (hit) return hit
        }
        return undefined
      }

    const getCategoryBrandColor = (codeOrId?: string | null) => {
      if (!codeOrId) return DEFAULT_BRAND_COLOR
      const hit =
        byId.get(codeOrId) ?? byCode.get(codeOrId.trim().toUpperCase())
      return normalizeHexColor(hit?.brandColor, DEFAULT_BRAND_COLOR)
    }

    return {
      categories,
      selectedCode: activeCategory ? activeCategory.code : "ALL",
      activeCategory,
      setSelectedCode,
      getCategoryForExam,
      getCategoryBrandColor,
    }
  }, [categories, activeCategory, setSelectedCode])

  return (
    <WorkspaceCategoryContext.Provider value={value}>
      {children}
    </WorkspaceCategoryContext.Provider>
  )
}

export function useWorkspaceCategory(): WorkspaceCategoryContextValue {
  const ctx = useContext(WorkspaceCategoryContext)
  if (!ctx) {
    return {
      categories: [],
      selectedCode: "ALL",
      activeCategory: null,
      setSelectedCode: () => {},
      getCategoryForExam: () => undefined,
      getCategoryBrandColor: () => DEFAULT_BRAND_COLOR,
    }
  }
  return ctx
}
