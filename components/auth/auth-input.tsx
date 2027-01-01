"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { Check, Eye, EyeOff } from "lucide-react"
import logoIcon from "@/public/images/vittimul-logo-icon.png"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

/* Shared Auth v2 (Pro) design system classes — standard Tailwind v4 utilities */
export const AUTH_CARD_CLASS =
  "w-full gap-4 rounded-2xl border border-[#e2e8f0]/90 bg-white px-4 pt-5 pb-6 shadow-[0_12px_32px_-16px_rgba(11,53,97,0.08),0_1px_4px_rgba(11,53,97,0.03)] sm:gap-6 sm:rounded-[22px] sm:border-[#e2e8f0] sm:px-10 sm:pt-10 sm:pb-10 sm:shadow-[0_22px_48px_-16px_rgba(11,53,97,0.07),0_2px_6px_rgba(11,53,97,0.025)] dark:border-[#243247] dark:bg-[#121b29] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.45)] sm:dark:shadow-[0_22px_48px_-16px_rgba(0,0,0,0.48)]"

export const AUTH_EYEBROW_CLASS =
  "inline-flex w-fit items-center gap-1.5 text-xs font-bold tracking-wide text-[#0067b2] uppercase sm:text-sm dark:text-[#7dc1ff]"

export const AUTH_TITLE_CLASS =
  "font-display text-[26px] leading-[1.15] font-extrabold tracking-tight text-[#0f172a] min-[400px]:text-3xl sm:text-4xl sm:leading-tight dark:text-[#f1f5f9]"

export const AUTH_TITLE_ACCENT_CLASS =
  "font-extrabold text-[#006fbc] dark:text-[#3da3ee]"

export const AUTH_TITLE_BASE_STYLE = { fontWeight: 800 } as const

export const AUTH_TITLE_ACCENT_STYLE = { fontWeight: 800 } as const

export const AUTH_DESCRIPTION_CLASS =
  "text-[15px] leading-relaxed font-semibold text-[#475569] sm:text-base dark:text-[#a8b8cc]"

export const AUTH_LABEL_CLASS =
  "pl-0.5 text-sm leading-tight font-bold text-[#0f172a] sm:text-[15px] dark:text-[#f1f5f9]"

export const AUTH_INPUT_BASE_CLASS =
  "h-13 w-full rounded-[13px] border border-[#cbd5e1] bg-white text-base font-medium text-[#0f172a] outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-normal placeholder:text-[#94a3b8] hover:border-[#94a3b8] focus-visible:border-[#006fbc] focus-visible:ring-[3px] focus-visible:ring-[#006fbc]/12 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15 disabled:cursor-not-allowed disabled:opacity-55 sm:h-14 sm:text-[16px] [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a] dark:border-[#33445c] dark:bg-[#0d1520] dark:text-[#f1f5f9] dark:placeholder:text-[#64748b] dark:hover:border-[#475d7c] dark:focus-visible:border-[#3da3ee] dark:focus-visible:ring-[#3da3ee]/16 dark:[&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#0d1520] dark:[&:-webkit-autofill]:[-webkit-text-fill-color:#f1f5f9]"

export const AUTH_INPUT_CLASS = `${AUTH_INPUT_BASE_CLASS} px-4`
export const AUTH_INPUT_WITH_ICON_CLASS = `${AUTH_INPUT_BASE_CLASS} pl-11 pr-4`
export const AUTH_PASSWORD_INPUT_CLASS = `${AUTH_INPUT_BASE_CLASS} pl-11 pr-24`

export const AUTH_BUTTON_CLASS =
  "h-13 w-full rounded-[13px] border-0 bg-[#006fbc] px-6 text-base leading-tight font-extrabold tracking-[-0.01em] text-white shadow-[0_10px_22px_-8px_rgba(0,111,188,0.25)] transition-[background-color,box-shadow,transform] duration-150 hover:bg-[#005fa3] hover:shadow-[0_14px_26px_-8px_rgba(0,111,188,0.32)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] active:scale-[0.99] disabled:opacity-55 sm:h-14 sm:text-lg dark:bg-[#3da3ee] dark:text-[#061124] dark:shadow-[0_10px_24px_-8px_rgba(61,163,238,0.3)] dark:hover:bg-[#5bb5f4]"

export const AUTH_SECONDARY_BUTTON_CLASS =
  "min-h-13 w-full rounded-[13px] border border-[#cbd5e1] bg-white px-6 text-base font-bold text-[#0f172a] transition-colors duration-150 hover:border-[#006fbc]/45 hover:bg-[#f4f9ff] hover:text-[#0067b2] sm:min-h-14 dark:border-[#33445c] dark:bg-[#0d1520] dark:text-[#f1f5f9] dark:hover:border-[#3da3ee]/45 dark:hover:bg-[#162740]"

export const AUTH_TAB_LIST_CLASS =
  "grid h-12 w-full grid-cols-2 gap-1 rounded-[13px] bg-[#eef2f6] p-1 sm:h-[54px] sm:gap-1.5 sm:rounded-[14px] sm:p-1.5 dark:bg-[#1a2536]"

export const AUTH_TAB_TRIGGER_CLASS =
  "group h-full min-w-0 gap-1.5 rounded-[9px] px-2 text-[13.5px] font-semibold whitespace-nowrap text-[#475569] transition-[background-color,color,box-shadow] duration-150 data-[state=active]:border data-[state=active]:border-[#e2e8f0] data-[state=active]:bg-white data-[state=active]:font-bold data-[state=active]:text-[#0f172a] data-[state=active]:shadow-[0_2px_4px_rgba(15,23,42,0.06)] sm:gap-2 sm:rounded-[10px] sm:px-3 sm:text-[15px] dark:text-[#a8b8cc] dark:data-[state=active]:border-[#243247] dark:data-[state=active]:bg-[#121b29] dark:data-[state=active]:text-[#f1f5f9]"

export const AUTH_ICON_BADGE_CLASS =
  "flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#c9e1fa] bg-[#e3f1ff] text-[#006fbc] sm:size-11 dark:border-[#27466e] dark:bg-[#163052] dark:text-[#7dc1ff]"

export const AUTH_INFO_BANNER_CLASS =
  "flex items-start gap-2.5 rounded-xl border border-[#c9e1fa] bg-[#e3f1ff] px-3 py-2.5 text-[13px] leading-snug font-semibold text-[#0067b2] sm:items-center sm:px-3.5 sm:py-3 sm:text-[13.5px] dark:border-[#27466e] dark:bg-[#163052] dark:text-[#7dc1ff]"

export const AUTH_SUCCESS_BANNER_CLASS =
  "flex items-start gap-2.5 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] px-3 py-2.5 text-[13px] leading-snug font-bold text-[#047857] sm:items-center sm:px-3.5 sm:py-3 sm:text-[13.5px] dark:border-[#047857]/50 dark:bg-[#063626] dark:text-[#34d399]"

export const AUTH_OTP_GROUP_CLASS = "grid w-full grid-cols-6 gap-1.5 sm:gap-2.5"

export const AUTH_OTP_SLOT_CLASS =
  "h-12 w-full rounded-[10px] border border-[#cbd5e1] bg-white text-lg font-extrabold text-[#0f172a] transition-[border-color,background-color,box-shadow] duration-150 first:rounded-l-[10px] first:border-l last:rounded-r-[10px] data-[filled=true]:border-[#8ac1f7] data-[filled=true]:bg-[#e3f1ff] data-[active=true]:z-10 data-[active=true]:border-[1.75px] data-[active=true]:border-[#006fbc] data-[active=true]:bg-white data-[active=true]:ring-[3px] data-[active=true]:ring-[#006fbc]/12 min-[400px]:h-13 min-[400px]:rounded-xl min-[400px]:text-xl min-[400px]:first:rounded-l-xl min-[400px]:last:rounded-r-xl sm:h-15 sm:text-2xl dark:border-[#33445c] dark:bg-[#0d1520] dark:text-[#f1f5f9] dark:data-[filled=true]:border-[#3da3ee]/50 dark:data-[filled=true]:bg-[#163052] dark:data-[active=true]:border-[#3da3ee] dark:data-[active=true]:bg-[#0d1520] dark:data-[active=true]:ring-[#3da3ee]/16"

export const AUTH_DIVIDER_CLASS =
  "h-px w-full bg-[#e2e8f0] dark:bg-[#243247]"

export const AUTH_FOOTER_LINK_CLASS =
  "font-extrabold text-[#0067b2] underline-offset-4 hover:underline dark:text-[#7dc1ff]"

export const AUTH_PHONE_INPUT_CLASS =
  "h-13 rounded-[13px] border border-[#cbd5e1] bg-white hover:border-[#94a3b8] focus-within:border-[#006fbc] focus-within:ring-[3px] focus-within:ring-[#006fbc]/12 sm:h-14 dark:border-[#33445c] dark:bg-[#0d1520] dark:hover:border-[#475d7c] dark:focus-within:border-[#3da3ee] dark:focus-within:ring-[#3da3ee]/16"

export function AuthCardLogoMark() {
  return (
    <Link
      href="/"
      aria-label="Vittimul MCQ Home"
      className="relative hidden size-10 shrink-0 items-center justify-center overflow-hidden rounded-[11px] transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#006fbc] lg:inline-flex lg:size-[42px] dark:bg-white/95 dark:p-0.5"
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
      className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2 items-center text-[#94a3b8] transition-colors group-focus-within/field:text-[#006fbc] dark:text-[#64748b] dark:group-focus-within/field:text-[#3da3ee] [&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:stroke-[1.8]"
    >
      {children}
    </span>
  )
}

interface AuthInlineInputProps
  extends React.ComponentPropsWithoutRef<"input"> {
  icon?: React.ReactNode
  endAdornment?: React.ReactNode
}

/**
 * Clean Auth v2 (Pro) text/email/password input matching the verified /login field geometry.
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
      <input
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
        "absolute top-1/2 right-2 inline-flex min-h-9 -translate-y-1/2 items-center justify-center gap-1.5 rounded-lg bg-[#eef2f6] text-[13px] leading-none font-bold text-[#475569] transition-colors duration-150 hover:bg-[#e3f1ff] hover:text-[#0067b2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] sm:right-2.5 sm:min-h-0 dark:bg-[#1a2536] dark:text-[#a8b8cc] dark:hover:bg-[#163052] dark:hover:text-[#7dc1ff]",
        compact
          ? "p-2"
          : compactFromSm
            ? "px-2.5 py-2 sm:p-2"
            : "px-2.5 py-2"
      )}
    >
      {visible ? (
        <EyeOff aria-hidden="true" strokeWidth={1.8} className="size-4 shrink-0" />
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
              ? "bg-[#ecfdf5] text-[#047857] dark:bg-[#063626] dark:text-[#34d399]"
              : "bg-[#eef2f6] text-[#64748b] dark:bg-[#1a2536] dark:text-[#8899ae]"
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
      ? "bg-[#047857] dark:bg-[#34d399]"
      : metCount === 2
        ? "bg-warning"
        : metCount === 1
          ? "bg-destructive"
          : "bg-[#eef2f6] dark:bg-[#1a2536]"

  const labelToneClass =
    metCount >= 3
      ? "text-[#047857] dark:text-[#34d399]"
      : metCount === 2
        ? "text-warning"
        : metCount === 1
          ? "text-destructive"
          : "text-[#64748b] dark:text-[#8899ae]"

  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-200",
              idx < metCount ? toneClass : "bg-[#eef2f6] dark:bg-[#1a2536]"
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[12.5px] leading-tight">
        <span className="font-semibold text-[#64748b] dark:text-[#8899ae]">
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
 * Legacy InputGroup wrapper retained for compatibility with any shared consumers.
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
        "h-13 rounded-[13px] border border-[#cbd5e1] bg-white px-2 shadow-none transition-[border-color,box-shadow] duration-150 hover:border-[#94a3b8] focus-within:border-[#006fbc] focus-within:ring-[3px] focus-within:ring-[#006fbc]/12 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-[3px] has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-14 dark:border-[#33445c] dark:bg-[#0d1520] dark:focus-within:border-[#3da3ee] dark:focus-within:ring-[#3da3ee]/16",
        className
      )}
    >
      {icon && (
        <InputGroupAddon
          align="inline-start"
          className="pl-2.5 text-[#94a3b8] transition-colors group-focus-within/input-group:text-[#006fbc] dark:text-[#64748b] dark:group-focus-within/input-group:text-[#3da3ee] [&>svg:not([class*='size-'])]:size-[18px]"
        >
          {icon}
        </InputGroupAddon>
      )}
      <InputGroupInput
        className="h-full px-2.5 text-base font-medium text-[#0f172a] placeholder:font-normal placeholder:text-[#94a3b8] dark:text-[#f1f5f9] dark:placeholder:text-[#64748b]"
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
