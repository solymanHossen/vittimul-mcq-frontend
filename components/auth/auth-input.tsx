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
  "inline-flex w-fit items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[11.5px] font-semibold tracking-[0.07em] text-[#1864d4] uppercase shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:text-[12px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none"

export const AUTH_TITLE_CLASS =
  "font-[family-name:var(--font-auth-display),var(--font-sans)] text-[2rem] leading-[1.08] font-semibold tracking-[-0.032em] text-[#0f172a] sm:text-[2.45rem] lg:text-[2.65rem] dark:text-foreground"

export const AUTH_TITLE_ACCENT_CLASS =
  "bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"

export const AUTH_TITLE_BASE_STYLE = {
  fontVariationSettings: '"wght" 600, "opsz" 64, "wdth" 99',
} as const

export const AUTH_TITLE_ACCENT_STYLE = {
  fontVariationSettings: '"wght" 760, "opsz" 64, "wdth" 99',
} as const

export const AUTH_BUTTON_CLASS =
  "group h-13 w-full rounded-full border-0 bg-[#1d6ef0] px-6 text-[15.5px] font-semibold tracking-[-0.01em] text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),0_2px_6px_-1px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(21,92,212,0.5),0_4px_10px_-2px_rgba(15,23,42,0.1)] active:translate-y-0 active:scale-[0.985] sm:h-13.5 sm:text-[16px] dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"

export const AUTH_SECONDARY_BUTTON_CLASS =
  "h-13 w-full rounded-full border-0 bg-[#f4f7fc] px-6 text-[15.5px] font-medium tracking-[-0.01em] text-[#0f172a] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.1)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#eaf2ff] hover:text-[#155cd4] active:translate-y-0 active:scale-[0.985] sm:h-13.5 sm:text-[16px] dark:bg-secondary/75 dark:text-foreground dark:shadow-none dark:hover:bg-secondary"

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
        "h-13 overflow-hidden rounded-2xl border border-transparent bg-[#f4f7fc] px-1.5 shadow-none transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#edf3fb] has-[[data-slot=input-group-control]:focus-visible]:border-[#1d6ef0] has-[[data-slot=input-group-control]:focus-visible]:bg-card has-[[data-slot=input-group-control]:focus-visible]:ring-4 has-[[data-slot=input-group-control]:focus-visible]:ring-[#1d6ef0]/14 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-4 has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-13.5 dark:bg-secondary/55 dark:hover:bg-secondary/75 dark:has-[[data-slot=input-group-control]:focus-visible]:border-primary dark:has-[[data-slot=input-group-control]:focus-visible]:bg-card dark:has-[[data-slot=input-group-control]:focus-visible]:ring-primary/15",
        className
      )}
    >
      {icon && (
        <InputGroupAddon
          align="inline-start"
          className="pl-2.5 text-[#64748b] transition-colors group-focus-within/input-group:text-[#1d6ef0] dark:text-muted-foreground dark:group-focus-within/input-group:text-primary [&>svg:not([class*='size-'])]:size-[18px]"
        >
          {icon}
        </InputGroupAddon>
      )}
      <InputGroupInput
        className="h-full px-2.5 text-[15.5px] text-[#0f172a] placeholder:text-[#94a3b8] sm:text-[16px] dark:text-foreground dark:placeholder:text-muted-foreground/65"
        {...props}
      />
      {endAdornment && (
        <InputGroupAddon align="inline-end" className="pr-1">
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
      className="size-9.5 rounded-xl text-[#64748b] hover:bg-[#e5effc] hover:text-[#0f172a] dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground"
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
