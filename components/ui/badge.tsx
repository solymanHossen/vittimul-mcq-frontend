import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-accent text-accent-foreground",
        dark: "border-transparent bg-[#202124] text-white dark:bg-[#e8eaed] dark:text-[#202124]",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        success:
          "border-transparent bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
        warning:
          "border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300",
        destructive: "border-transparent bg-destructive/12 text-destructive",
        outline: "border-border bg-background text-muted-foreground",
        live: "border-transparent bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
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
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && (
        <span
          aria-hidden
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            variant === "live" || variant === "success"
              ? "animate-pulse bg-emerald-600 dark:bg-emerald-400"
              : variant === "destructive"
                ? "bg-destructive"
                : variant === "warning"
                  ? "bg-amber-500"
                  : variant === "dark"
                    ? "bg-white dark:bg-[#202124]"
                    : "bg-primary"
          )}
        />
      )}
      {children}
    </span>
  )
}
