export const DEFAULT_BRAND_COLOR = "#4736e6"

export interface BrandColorPreset {
  name: string
  hex: string
}

export const BRAND_COLOR_PRESETS: BrandColorPreset[] = [
  { name: "Royal Indigo", hex: "#4736e6" },
  { name: "Emerald Teal", hex: "#0d6e5b" },
  { name: "Sovereign Sapphire", hex: "#1d4ed8" },
  { name: "Clinical Crimson", hex: "#dc2626" },
  { name: "Scholarly Violet", hex: "#7c3aed" },
  { name: "Precision Cyan", hex: "#0284c7" },
  { name: "Saffron Orange", hex: "#ea580c" },
  { name: "Horizon Amber", hex: "#d97706" },
  { name: "Forest Jade", hex: "#15803d" },
  { name: "Deep Teal", hex: "#0f766e" },
  { name: "Berry Rose", hex: "#be185d" },
]

const HEX_6_RE = /^#[0-9a-fA-F]{6}$/
const HEX_3_RE = /^#[0-9a-fA-F]{3}$/

export function normalizeHexColor(
  input?: string | null,
  fallback: string = DEFAULT_BRAND_COLOR
): string {
  if (!input) return fallback
  const trimmed = input.trim()
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`
  if (HEX_6_RE.test(withHash)) return withHash.toLowerCase()
  if (HEX_3_RE.test(withHash)) {
    const [, r, g, b] = withHash
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return fallback
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1)
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min

  if (d === 0) return [0, 0, Math.round(l * 100)]

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0)
  } else if (max === gn) {
    h = (bn - rn) / d + 2
  } else {
    h = (rn - gn) / d + 4
  }
  h *= 60
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)]
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100
  const ln = Math.max(0, Math.min(100, l)) / 100
  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = ln - c / 2

  let rn = 0
  let gn = 0
  let bn = 0
  if (h < 60) {
    rn = c
    gn = x
  } else if (h < 120) {
    rn = x
    gn = c
  } else if (h < 180) {
    gn = c
    bn = x
  } else if (h < 240) {
    gn = x
    bn = c
  } else if (h < 300) {
    rn = x
    bn = c
  } else {
    rn = c
    bn = x
  }

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0")

  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export interface ComputedBrandTokens {
  primary: string
  primaryForeground: string
  accent: string
  accentForeground: string
  ring: string
  sidebarPrimary: string
  sidebarPrimaryForeground: string
  sidebarAccentForeground: string
  sidebarRing: string
}

/**
 * Generates WCAG-safe Light and Dark semantic tokens from a single database
 * hex color so every Admin-configured category renders cleanly in both modes.
 */
export function buildBrandColorTokens(
  hex: string,
  mode: "light" | "dark"
): ComputedBrandTokens {
  const normalized = normalizeHexColor(hex)
  const [r, g, b] = hexToRgb(normalized)
  const [h, s] = rgbToHsl(r, g, b)

  if (mode === "light") {
    const lum = relativeLuminance(r, g, b)
    const primaryForeground = lum > 0.42 ? "#111827" : "#ffffff"
    const accent = hslToHex(h, Math.min(s, 84), 93)
    const accentForeground = hslToHex(h, Math.min(s, 80), 30)
    return {
      primary: normalized,
      primaryForeground,
      accent,
      accentForeground,
      ring: normalized,
      sidebarPrimary: normalized,
      sidebarPrimaryForeground: primaryForeground,
      sidebarAccentForeground: accentForeground,
      sidebarRing: normalized,
    }
  }

  // Dark mode: lift hue into a luminous Material 3 / Linear pastel-jewel tone
  const darkPrimary = hslToHex(h, Math.max(Math.min(s, 92), s > 10 ? 60 : 0), 77)
  const darkPrimaryFg = hslToHex(h, Math.min(s, 72), 14)
  const darkAccent = hslToHex(h, Math.min(s, 62), 24)
  const darkAccentFg = hslToHex(h, Math.min(s, 85), 92)

  return {
    primary: darkPrimary,
    primaryForeground: darkPrimaryFg,
    accent: darkAccent,
    accentForeground: darkAccentFg,
    ring: darkPrimary,
    sidebarPrimary: darkPrimary,
    sidebarPrimaryForeground: darkPrimaryFg,
    sidebarAccentForeground: darkAccentFg,
    sidebarRing: darkPrimary,
  }
}

const CATEGORY_BADGE_CSS_VARS = [
  "--category-badge-bg",
  "--category-badge-fg",
  "--category-badge-subtle",
  "--category-badge-subtle-fg",
] as const

const LEGACY_GLOBAL_CSS_VARS = [
  "--primary",
  "--primary-foreground",
  "--accent",
  "--accent-foreground",
  "--ring",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-accent-foreground",
  "--sidebar-ring",
] as const

/**
 * Applies WCAG-safe scoped category badge tokens to `:root` without mutating
 * global platform theme variables (`--primary`, `--accent`, `--ring`, `--sidebar-*`).
 */
export function applyCategoryBadgeTokensToDocument(
  hex: string | null,
  isDark: boolean
): void {
  if (typeof document === "undefined") return
  const root = document.documentElement

  for (const key of LEGACY_GLOBAL_CSS_VARS) {
    root.style.removeProperty(key)
  }

  if (!hex) {
    for (const key of CATEGORY_BADGE_CSS_VARS) {
      root.style.removeProperty(key)
    }
    return
  }

  const tokens = buildBrandColorTokens(hex, isDark ? "dark" : "light")
  root.style.setProperty("--category-badge-bg", tokens.primary)
  root.style.setProperty("--category-badge-fg", tokens.primaryForeground)
  root.style.setProperty("--category-badge-subtle", tokens.accent)
  root.style.setProperty("--category-badge-subtle-fg", tokens.accentForeground)
}

export const applyBrandColorToDocument = applyCategoryBadgeTokensToDocument
