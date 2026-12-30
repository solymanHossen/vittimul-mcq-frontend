"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

export const AUTH_EYEBROW_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-xs font-bold tracking-wide text-primary uppercase sm:text-sm"

export const AUTH_TITLE_CLASS =
  "font-display text-[clamp(1.9rem,4.5vw,3rem)] leading-[1.15] font-extrabold tracking-[-0.03em] text-balance text-foreground"

export const AUTH_TITLE_ACCENT_CLASS = "font-extrabold text-primary"

export const AUTH_TITLE_BASE_STYLE = { fontWeight: 800 } as const

export const AUTH_TITLE_ACCENT_STYLE = { fontWeight: 800 } as const

export const AUTH_DESCRIPTION_CLASS =
  "text-[15px] leading-[1.7] text-balance text-foreground/70 sm:text-base xl:text-lg"

export const AUTH_LABEL_CLASS =
  "pl-0.5 text-[15px] font-bold text-foreground sm:text-base"

export const AUTH_BUTTON_CLASS =
  "group min-h-13 w-full rounded-xl border-0 bg-primary px-6 text-base font-bold text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 sm:min-h-14 xl:text-lg"

export const AUTH_SECONDARY_BUTTON_CLASS =
  "min-h-13 w-full rounded-xl border border-border bg-background px-6 text-base font-bold text-foreground transition-colors duration-200 hover:border-primary/40 hover:bg-accent/60 hover:text-foreground sm:min-h-14 xl:text-lg"

interface AuthInputProps extends React.ComponentProps<typeof InputGroupInput> {
  icon?: React.ReactNode
  endAdornment?: React.ReactNode
}

/**
 * Tactile authentication input composed with shadcn InputGroup primitives.
 */
export function AuthInput({
  icon,
  endAdornment,
  className,
  ...props
}: AuthInputProps) {
  return (
    <InputGroup
      className={cn(
        "h-13 rounded-xl border border-input bg-background px-2 shadow-none transition-colors duration-200 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20 hover:border-primary/45 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-3 has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-14",
        className
      )}
    >
      {icon && (
        <InputGroupAddon
          align="inline-start"
          className="pl-2.5 text-muted-foreground transition-colors group-focus-within/input-group:text-primary [&>svg:not([class*='size-'])]:size-[19px]"
        >
          {icon}
        </InputGroupAddon>
      )}
      <InputGroupInput
        className="h-full px-2.5 text-base font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground"
        {...props}
      />
      {endAdornment && (
        <InputGroupAddon align="inline-end" className="pr-0.5 sm:pr-1">
          {endAdornment}
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

interface PasswordVisibilityToggleProps {
  visible: boolean
  onToggle: () => void
}

/**
 * Accessible toggle button composed with shadcn InputGroupButton.
 */
export function PasswordVisibilityToggle({
  visible,
  onToggle,
}: PasswordVisibilityToggleProps) {
  return (
    <InputGroupButton
      type="button"
      size="icon-sm"
      variant="ghost"
      onClick={onToggle}
      className="size-10 rounded-lg text-foreground/65 hover:bg-accent hover:text-foreground sm:size-11"
      aria-label={visible ? "Hide password" : "Show password"}
    >
      {visible ? (
        <EyeOff className="size-[18px]" />
      ) : (
        <Eye className="size-[18px]" />
      )}
    </InputGroupButton>
  )
}
