// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { CategoryBadge } from "@/components/ui/category-badge"
import { buildBrandColorTokens, DEFAULT_BRAND_COLOR } from "@/lib/brand-colors"

afterEach(() => {
  cleanup()
  document.documentElement.style.removeProperty("--category-badge-bg")
})

describe("Category badge palettes", () => {
  it("keeps each category's saved palette independent of the active workspace category", () => {
    document.documentElement.style.setProperty("--category-badge-bg", "#dc2626")
    render(
      <>
        <CategoryBadge brandColor="#0d6e5b">BCS</CategoryBadge>
        <CategoryBadge brandColor="#1d4ed8">Bank</CategoryBadge>
        <CategoryBadge brandColor="#7c3aed">NTRCA</CategoryBadge>
      </>
    )
    for (const [name, color] of [
      ["BCS", "#0d6e5b"],
      ["Bank", "#1d4ed8"],
      ["NTRCA", "#7c3aed"],
    ]) {
      const badge = screen.getByText(name)
      for (const mode of ["light", "dark"] as const) {
        const tokens = buildBrandColorTokens(color, mode)
        expect(badge.style.getPropertyValue(`--category-${mode}-color`)).toBe(
          tokens.primary
        )
        expect(badge.style.getPropertyValue(`--category-${mode}-surface`)).toBe(
          tokens.accent
        )
        expect(badge.style.getPropertyValue(`--category-${mode}-ink`)).toBe(
          tokens.accentForeground
        )
      }
    }
    expect(
      document.documentElement.style.getPropertyValue("--category-badge-bg")
    ).toBe("#dc2626")
  })

  it("uses a safe fallback for a missing or invalid saved color", () => {
    render(
      <CategoryBadge brandColor="invalid-color">Unknown category</CategoryBadge>
    )
    expect(
      screen
        .getByText("Unknown category")
        .style.getPropertyValue("--category-light-color")
    ).toBe(DEFAULT_BRAND_COLOR)
  })
})
