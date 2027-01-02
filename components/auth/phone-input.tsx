"use client"

import * as React from "react"
import { COUNTRY_DIAL_CODES, normalizePhoneNumber } from "@/lib/phone"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

interface PhoneInputProps
  extends Omit<
    React.ComponentProps<typeof InputGroupInput>,
    "type" | "value" | "onChange"
  > {
  value: string
  onValueChange: (nextRaw: string, normalizedE164: string) => void
  dialCode: string
  onDialCodeChange: (dialCode: string) => void
}

/**
 * Accessible international/BD mobile number input using shadcn Select + InputGroup,
 * Bengali numeral normalization support, and semantic shadcn tokens.
 */
export function PhoneInput({
  value,
  onValueChange,
  dialCode,
  onDialCodeChange,
  className,
  disabled,
  id,
  placeholder,
  ...props
}: PhoneInputProps) {
  const activeCountry =
    COUNTRY_DIAL_CODES.find((c) => c.dialCode === dialCode) ??
    COUNTRY_DIAL_CODES[0]!

  return (
    <InputGroup
      className={cn(
        "h-13 rounded-xl border border-input bg-surface-elevated px-2 shadow-none transition-colors duration-200 hover:border-primary/45 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-3 has-[[data-slot][aria-invalid=true]]:ring-destructive/15 sm:h-14",
        className
      )}
    >
      <InputGroupAddon align="inline-start" className="gap-1.5 pl-1">
        {dialCode === "+880" && (
          <span
            aria-hidden="true"
            className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-[3px] bg-brand-flag-green"
          >
            <span className="size-2 rounded-full bg-brand-flag-red" />
          </span>
        )}
        <Select
          value={dialCode}
          disabled={disabled}
          onValueChange={(nextDial) => {
            onDialCodeChange(nextDial)
            onValueChange(value, normalizePhoneNumber(value, nextDial))
          }}
        >
          <SelectTrigger
            aria-label="Country dial code"
            className="h-9 w-auto gap-1 border-0 bg-transparent px-1.5 text-sm font-bold text-foreground shadow-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <SelectValue>
              {activeCountry.code} {activeCountry.dialCode}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            <SelectGroup>
              {COUNTRY_DIAL_CODES.map((country) => (
                <SelectItem
                  key={`${country.code}-${country.dialCode}`}
                  value={country.dialCode}
                >
                  {country.code} {country.dialCode}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <span aria-hidden="true" className="h-6 w-px bg-border" />
      </InputGroupAddon>
      <InputGroupInput
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        disabled={disabled}
        value={value}
        placeholder={placeholder ?? activeCountry.placeholder}
        onChange={(e) => {
          const raw = e.target.value
          onValueChange(raw, normalizePhoneNumber(raw, dialCode))
        }}
        className="h-full px-2.5 text-base font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground"
        {...props}
      />
    </InputGroup>
  )
}
