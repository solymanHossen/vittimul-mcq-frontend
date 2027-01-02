"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { Check, Eye, EyeOff } from "lucide-react"
import logoIcon from "@/public/images/vittimul-logo-icon.png"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

/* Shared Auth design system classes — pure Tailwind v4 + shadcn semantic tokens */
export const AUTH_CARD_CLASS =
  "w-full gap-4 rounded-2xl border border-border bg-surface-elevated px-4 pt-5 pb-6 shadow-md sm:gap-6 sm:rounded-[22px] sm:px-10 sm:pt-10 sm:pb-10 sm:shadow-lg"

export const AUTH_EYEBROW_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-xs font-bold tracking-wide text-accent-text uppercase sm:text-sm"

export const AUTH_TITLE_CLASS =
  "font-display text-[26px] leading-[1.15] font-extrabold tracking-tight text-foreground min-[400px]:text-3xl sm:text-4xl sm:leading-tight"

export const AUTH_TITLE_ACCENT_CLASS = "font-extrabold text-primary"

export const AUTH_DESCRIPTION_CLASS =
  "text-[15px] leading-relaxed font-semibold text-muted-foreground sm:text-base"

export const AUTH_LABEL_CLASS =
  "pl-0.5 text-sm leading-tight font-bold text-foreground sm:text-[15px]"

export const AUTH_INPUT_BASE_CLASS =
  "h-13 w-full rounded-[13px] border-input bg-surface-elevated text-base font-medium text-foreground shadow-none transition-[border-color,box-shadow] duration-150 placeholder:font-normal placeholder:text-muted-foreground/75 hover:border-primary/45 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15 disabled:cursor-not-allowed disabled:opacity-55 sm:h-14 sm:text-base"

export const AUTH_INPUT_CLASS = `${AUTH_INPUT_BASE_CLASS} px-4`
export const AUTH_INPUT_WITH_ICON_CLASS = `${AUTH_INPUT_BASE_CLASS} pl-11 pr-4`
export const AUTH_PASSWORD_INPUT_CLASS = `${AUTH_INPUT_BASE_CLASS} pl-11 pr-24`

export const AUTH_BUTTON_CLASS =
  "h-13 w-full rounded-[13px] border-0 bg-primary px-6 text-base leading-tight font-extrabold tracking-[-0.01em] text-primary-foreground shadow-sm transition-[background-color,box-shadow,transform] duration-150 hover:bg-primary/90 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99] disabled:opacity-55 sm:h-14 sm:text-lg"

export const AUTH_SECONDARY_BUTTON_CLASS =
  "min-h-13 w-full rounded-[13px] border border-input bg-surface-elevated px-6 text-base font-bold text-foreground transition-colors duration-150 hover:border-primary/45 hover:bg-accent hover:text-accent-text sm:min-h-14"

export const AUTH_TAB_LIST_CLASS =
  "grid h-12 w-full grid-cols-2 gap-1 rounded-[13px] bg-muted p-1 sm:h-[54px] sm:gap-1.5 sm:rounded-[14px] sm:p-1.5"

export const AUTH_TAB_TRIGGER_CLASS =
  "group h-full min-w-0 gap-1.5 rounded-[9px] px-2 text-[13.5px] font-semibold whitespace-nowrap text-muted-foreground transition-[background-color,color,box-shadow] duration-150 data-[state=active]:border data-[state=active]:border-border data-[state=active]:bg-surface-elevated data-[state=active]:font-bold data-[state=active]:text-foreground data-[state=active]:shadow-xs sm:gap-2 sm:rounded-[10px] sm:px-3 sm:text-[15px]"

export const AUTH_ICON_BADGE_CLASS =
  "flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-accent text-accent-text sm:size-11"

export const AUTH_INFO_BANNER_CLASS =
  "flex items-start gap-2.5 rounded-xl border border-primary/20 bg-accent px-3 py-2.5 text-[13px] leading-snug font-semibold text-accent-text sm:items-center sm:px-3.5 sm:py-3 sm:text-[13.5px]"

export const AUTH_SUCCESS_BANNER_CLASS =
  "flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-subtle px-3 py-2.5 text-[13px] leading-snug font-bold text-success sm:items-center sm:px-3.5 sm:py-3 sm:text-[13.5px]"

export const AUTH_OTP_GROUP_CLASS = "grid w-full grid-cols-6 gap-1.5 sm:gap-2.5"

export const AUTH_OTP_SLOT_CLASS =
  "h-12 w-full rounded-[10px] border border-input bg-surface-elevated text-lg font-extrabold text-foreground transition-[border-color,background-color,box-shadow] duration-150 first:rounded-l-[10px] first:border-l last:rounded-r-[10px] data-[filled=true]:border-primary/45 data-[filled=true]:bg-accent data-[active=true]:z-10 data-[active=true]:border-[1.75px] data-[active=true]:border-primary data-[active=true]:bg-surface-elevated data-[active=true]:ring-3 data-[active=true]:ring-ring/20 min-[400px]:h-13 min-[400px]:rounded-xl min-[400px]:text-xl min-[400px]:first:rounded-l-xl min-[400px]:last:rounded-r-xl sm:h-15 sm:text-2xl"

export const AUTH_FOOTER_LINK_CLASS =
  "font-extrabold text-accent-text underline-offset-4 hover:underline"

export const AUTH_PHONE_INPUT_CLASS =
  "h-13 rounded-[13px] border border-input bg-surface-elevated hover:border-primary/45 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20 sm:h-14"

export function AuthCardLogoMark() {
  return (
    <Link
      href="/"
      aria-label="Vittimul MCQ Home"
      className="relative hidden size-10 shrink-0 items-center justify-center overflow-hidden rounded-[11px] transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring lg:inline-flex lg:size-[42px]"
    >
      <Image
        src={logoIcon}
        alt="Vittimul MCQ"
        width={84}
        height={84}
        preload
        className="size-full object-contain"
      />
    </Link>
  )
}

export function AuthFieldIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2 items-center text-muted-foreground transition-colors group-focus-within/field:text-primary [&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:stroke-[1.8]"
    >
      {children}
    </span>
  )
}

interface AuthInlineInputProps
  extends React.ComponentPropsWithoutRef<typeof Input> {
  icon?: React.ReactNode
  endAdornment?: React.ReactNode
}

/**
 * Clean Auth text/email/password input built on shadcn Input + semantic tokens.
 */
export function AuthInlineInput({
  icon,
  endAdornment,
  className,
  ...props
}: AuthInlineInputProps) {
  return (
    <div className="group/field relative">
      {icon && <AuthFieldIcon>{icon}</AuthFieldIcon>}
      <Input
        className={cn(
          icon
            ? endAdornment
              ? AUTH_PASSWORD_INPUT_CLASS
              : AUTH_INPUT_WITH_ICON_CLASS
            : AUTH_INPUT_CLASS,
          className
        )}
        {...props}
      />
      {endAdornment}
    </div>
  )
}

interface AuthShowHidePillProps {
  visible: boolean
  onToggle: () => void
  compact?: boolean
  compactFromSm?: boolean
}

export function AuthShowHidePill({
  visible,
  onToggle,
  compact = false,
  compactFromSm = false,
}: AuthShowHidePillProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      className={cn(
        "absolute top-1/2 right-2 inline-flex min-h-9 -translate-y-1/2 items-center justify-center gap-1.5 rounded-lg bg-muted text-[13px] leading-none font-bold text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:right-2.5 sm:min-h-0",
        compact
          ? "p-2"
          : compactFromSm
            ? "px-2.5 py-2 sm:p-2"
            : "px-2.5 py-2"
      )}
    >
      {visible ? (
        <EyeOff
          aria-hidden="true"
          strokeWidth={1.8}
          className="size-4 shrink-0"
        />
      ) : (
        <Eye aria-hidden="true" strokeWidth={1.8} className="size-4 shrink-0" />
      )}
      {!compact && (
        <span className={compactFromSm ? "sm:hidden" : undefined}>
          {visible ? "Hide" : "Show"}
        </span>
      )}
    </button>
  )
}

export function getPasswordCriteria(password: string) {
  return [
    { key: "length", label: "8+ chars", met: password.length >= 8 },
    { key: "upper", label: "Uppercase", met: /[A-Z]/.test(password) },
    { key: "lower", label: "Lowercase", met: /[a-z]/.test(password) },
    { key: "number", label: "Number", met: /\d/.test(password) },
  ] as const
}

export function PasswordPolicyPills({ password }: { password: string }) {
  const criteria = getPasswordCriteria(password)

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Password requirements"
    >
      {criteria.map((rule) => (
        <span
          key={rule.key}
          data-met={rule.met || undefined}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] leading-none font-bold transition-colors duration-150 sm:px-2.5 sm:text-[11.5px]",
            rule.met
              ? "bg-success-subtle text-success"
              : "bg-muted text-muted-foreground"
          )}
        >
          {rule.met && (
            <Check
              aria-hidden="true"
              strokeWidth={2.4}
              className="size-3 shrink-0"
            />
          )}
          <span>{rule.label}</span>
        </span>
      ))}
    </div>
  )
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const metCount = getPasswordCriteria(password).filter((r) => r.met).length
  const label =
    metCount === 0
      ? "Enter a password"
      : metCount === 1
        ? "Weak"
        : metCount === 2
          ? "Fair"
          : metCount === 3
            ? "Good"
            : "Strong password"

  const toneClass =
    metCount >= 3
      ? "bg-success"
      : metCount === 2
        ? "bg-warning"
        : metCount === 1
          ? "bg-destructive"
          : "bg-muted"

  const labelToneClass =
    metCount >= 3
      ? "text-success"
      : metCount === 2
        ? "text-warning"
        : metCount === 1
          ? "text-destructive"
          : "text-muted-foreground"

  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-200",
              idx < metCount ? toneClass : "bg-muted"
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[12.5px] leading-tight">
        <span className="font-semibold text-muted-foreground">
          Password strength
        </span>
        <span className={cn("font-bold", labelToneClass)}>{label}</span>
      </div>
    </div>
  )
}

interface AuthInputProps extends React.ComponentProps<typeof InputGroupInput> {
  icon?: React.ReactNode
  endAdornment?: React.ReactNode
}

/**
 * InputGroup wrapper built purely on semantic shadcn tokens.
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
        "h-13 rounded-[13px] border border-input bg-surface-elevated px-2 shadow-none transition-[border-color,box-shadow] duration-150 hover:border-primary/45 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-3 has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-14",
        className
      )}
    >
      {icon && (
        <InputGroupAddon
          align="inline-start"
          className="pl-2.5 text-muted-foreground transition-colors group-focus-within/input-group:text-primary [&>svg:not([class*='size-'])]:size-[18px]"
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
      className="size-10 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-text sm:size-11"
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
