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

export const AUTH_BUTTON_CLASS =
  "h-13 w-full rounded-full px-5 text-[15px] font-medium sm:h-14 sm:px-6 sm:text-base"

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
        "h-13 rounded-2xl border-border/80 bg-secondary/45 px-1.5 shadow-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 hover:bg-secondary/65 has-[[data-slot=input-group-control]:focus-visible]:border-primary has-[[data-slot=input-group-control]:focus-visible]:bg-card has-[[data-slot=input-group-control]:focus-visible]:ring-4 has-[[data-slot=input-group-control]:focus-visible]:ring-primary/15 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-4 has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-14",
        className
      )}
    >
      {icon && (
        <InputGroupAddon
          align="inline-start"
          className="pl-2.5 text-muted-foreground group-focus-within/input-group:text-primary [&>svg:not([class*='size-'])]:size-[18px]"
        >
          {icon}
        </InputGroupAddon>
      )}
      <InputGroupInput
        className="h-full px-2.5 text-[15px] placeholder:text-muted-foreground/65 sm:text-base"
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
      className="size-10 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={visible ? "Hide password" : "Show password"}
    >
      {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </InputGroupButton>
  )
}
