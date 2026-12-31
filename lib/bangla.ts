/**
 * Bangla / English formatting helpers for competitive exam options, numerals,
 * and automatic script detection.
 */

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"] as const
const BANGLA_SCRIPT_RE = /[\u0980-\u09FF]/

export type OptionLabelStyle = "AUTO" | "BANGLA" | "ENGLISH"
export type ReadingTheme = "DEFAULT" | "SEPIA" | "CONTRAST"
export type ReadingFontScale = "SM" | "MD" | "LG"

const BANGLA_OPTION_MAP: Record<string, string> = {
  A: "ক",
  B: "খ",
  C: "গ",
  D: "ঘ",
}

export function hasBanglaText(value: string | null | undefined): boolean {
  if (!value) return false
  return BANGLA_SCRIPT_RE.test(value)
}

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d)
}

export function formatOptionKeyLabel(
  optionKey: string,
  style: OptionLabelStyle,
  statementHint?: string
): string {
  const upper = optionKey.trim().toUpperCase()
  const useBangla =
    style === "BANGLA" || (style === "AUTO" && hasBanglaText(statementHint))
  if (useBangla && upper in BANGLA_OPTION_MAP) {
    return BANGLA_OPTION_MAP[upper]
  }
  return upper
}

export function formatQuestionNumber(
  num: number,
  style: OptionLabelStyle,
  statementHint?: string
): string {
  const useBangla =
    style === "BANGLA" || (style === "AUTO" && hasBanglaText(statementHint))
  return useBangla ? `${toBanglaDigits(num)})` : `${String(num).padStart(2, "0")}.`
}

export function readingSurfaceClass(theme: ReadingTheme): string {
  switch (theme) {
    case "SEPIA":
      return "bg-[#f8f2e4] text-[#2c2419] dark:bg-[#262017] dark:text-[#ece3d2]"
    case "CONTRAST":
      return "bg-card text-foreground ring-1 ring-border"
    default:
      return ""
  }
}

export function readingFontClass(scale: ReadingFontScale): string {
  switch (scale) {
    case "SM":
      return "text-sm leading-relaxed"
    case "LG":
      return "text-base sm:text-lg leading-loose"
    default:
      return "text-sm sm:text-base leading-relaxed"
  }
}

export function buildShortStudentCode(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  const num = 1000 + (hash % 9000)
  return `VM-${num}`
}
