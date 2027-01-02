import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-tight transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        dark: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border bg-muted text-foreground",
        accent: "border-primary/20 bg-accent text-accent-text",
        category:
          "border-category-badge-bg/20 bg-category-badge-subtle font-medium text-category-badge-subtle-fg",
        success: "border-success/30 bg-success-subtle text-success",
        warning: "border-warning/30 bg-warning-subtle text-warning",
        destructive:
          "border-destructive/25 bg-destructive-subtle text-destructive-text",
        outline: "border-border bg-surface-elevated text-muted-foreground",
        live: "border-transparent bg-primary text-primary-foreground",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
)

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean
}

export function Badge({
  className,
  variant,
  dot,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {dot && (
        <span
          aria-hidden
          className={cn(
            "size-1.5 rounded-full",
            variant === "destructive"
              ? "bg-destructive"
              : variant === "default" ||
                  variant === "dark" ||
                  variant === "live"
                ? "bg-primary-foreground"
                : "bg-current"
          )}
        />
      )}
      {children}
    </span>
  )
}
