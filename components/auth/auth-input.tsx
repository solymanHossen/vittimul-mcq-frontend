"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export const AUTH_BUTTON_CLASS =
  "h-13 w-full rounded-full px-5 text-[15px] font-medium sm:h-14 sm:px-6 sm:text-base"

interface AuthInputProps extends React.ComponentProps<typeof Input> {
  icon?: React.ReactNode
  endAdornment?: React.ReactNode
}

/**
 * Larger, tactile input tailored for authentication forms with icon focus
 * highlighting and a soft primary focus ring.
 */
export function AuthInput({
  icon,
  endAdornment,
  className,
  ...props
}: AuthInputProps) {
  return (
    <div className="group relative">
      {icon && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2 items-center text-muted-foreground transition-colors duration-150 group-focus-within:text-primary [&_svg]:size-[18px]"
        >
          {icon}
        </span>
      )}
      <Input
        className={cn(
          "h-13 rounded-2xl border-border/80 bg-secondary/45 px-4 text-[15px] shadow-none transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted-foreground/65 hover:border-foreground/25 hover:bg-secondary/65 focus-visible:border-primary focus-visible:bg-card focus-visible:shadow-none focus-visible:ring-4 focus-visible:ring-primary/15 aria-invalid:border-destructive aria-invalid:shadow-none aria-invalid:ring-4 aria-invalid:ring-destructive/15 sm:h-14 sm:text-base dark:bg-muted/35 dark:hover:bg-muted/50 dark:focus-visible:bg-card",
          icon && "pl-12",
          endAdornment && "pr-13",
          className
        )}
        {...props}
      />
      {endAdornment && (
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center">
          {endAdornment}
        </div>
      )}
    </div>
  )
}

interface PasswordVisibilityToggleProps {
  visible: boolean
  onToggle: () => void
}

/**
 * Accessible toggle button for showing or hiding password input text.
 */
export function PasswordVisibilityToggle({
  visible,
  onToggle,
}: PasswordVisibilityToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
      aria-label={visible ? "Hide password" : "Show password"}
    >
      {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </button>
  )
}
