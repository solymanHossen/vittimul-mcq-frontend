import type { CSSProperties } from "react"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { buildBrandColorTokens, normalizeHexColor } from "@/lib/brand-colors"
import { cn } from "@/lib/utils"

/** Each badge owns its palette, including when several categories share a page. */
export function CategoryBadge({
  brandColor,
  className,
  style,
  ...props
}: Omit<BadgeProps, "variant"> & { brandColor?: string | null }) {
  const color = normalizeHexColor(brandColor)
  const light = buildBrandColorTokens(color, "light")
  const dark = buildBrandColorTokens(color, "dark")
  return (
    <Badge
      {...props}
      variant="category"
      className={cn("category-brand-badge", className)}
      style={
        {
          "--category-light-color": light.primary,
          "--category-light-surface": light.accent,
          "--category-light-ink": light.accentForeground,
          "--category-dark-color": dark.primary,
          "--category-dark-surface": dark.accent,
          "--category-dark-ink": dark.accentForeground,
          ...style,
        } as CSSProperties
      }
    />
  )
}
