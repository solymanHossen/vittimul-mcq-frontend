"use client"

import * as React from "react"
import { FilterX, Search, SlidersHorizontal, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

export interface FilterSegmentOption {
  value: string
  label: string
  count?: number
  icon?: React.ReactNode
}

export interface ActiveFilterChip {
  key: string
  label: string
  onClear: () => void
}

export function FilterToolbar({
  children,
  chips,
  onResetAll,
  resetLabel = "Reset all",
  className,
  "aria-label": ariaLabel = "Filter controls",
}: {
  children: React.ReactNode
  chips?: ActiveFilterChip[]
  onResetAll?: () => void
  resetLabel?: string
  className?: string
  "aria-label"?: string
}) {
  return (
    <section
      data-slot="filter-toolbar"
      aria-label={ariaLabel}
      className={cn("flex min-w-0 flex-col gap-3", className)}
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {children}
      </div>
      {chips && chips.length > 0 && (
        <FilterChipsRow
          chips={chips}
          onResetAll={onResetAll}
          resetLabel={resetLabel}
        />
      )}
    </section>
  )
}

export function FilterSegmentGroup({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: {
  value: string
  onValueChange: (value: string) => void
  options: FilterSegmentOption[]
  ariaLabel: string
  className?: string
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next)
      }}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-[14px] border border-border/70 bg-muted/75 p-1 sm:rounded-full",
        className
      )}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          size="sm"
          className="h-8 gap-1.5 rounded-full px-3.5 text-[13px] font-bold text-muted-foreground hover:text-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-xs"
        >
          {option.icon}
          <span>{option.label}</span>
          {typeof option.count === "number" && (
            <span className="text-xs font-bold opacity-75 tabular-nums">
              {option.count}
            </span>
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function FilterSearchInput({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel = "Search",
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  className?: string
}) {
  return (
    <InputGroup
      className={cn(
        "h-10 flex-1 rounded-md border-border bg-surface-elevated shadow-2xs",
        className
      )}
    >
      <InputGroupAddon align="inline-start" className="pl-3">
        <Search className="text-muted-foreground" aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-full text-sm font-medium"
      />
      {value && (
        <InputGroupAddon align="inline-end" className="pr-1">
          <InputGroupButton
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="Clear search"
            onClick={() => onChange("")}
          >
            <X aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

export function FilterPopover({
  open,
  onOpenChange,
  activeCount = 0,
  title = "Filters",
  buttonLabel = "Filters",
  clearLabel = "Clear all",
  onClear,
  children,
  className,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  activeCount?: number
  title?: string
  buttonLabel?: string
  clearLabel?: string
  onClear?: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={activeCount > 0 ? "outline-primary" : "outline"}
          size="sm"
          className={cn(
            "h-10 shrink-0 gap-2 rounded-md border-border bg-surface-elevated px-3 text-sm font-bold shadow-2xs",
            className
          )}
        >
          <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
          <span>{buttonLabel}</span>
          {activeCount > 0 && (
            <Badge className="rounded-sm bg-primary px-1.5 py-0 text-xs font-extrabold text-primary-foreground tabular-nums">
              {activeCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-84 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-4 shadow-lg sm:w-96"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="font-display text-base font-extrabold text-foreground">
            {title}
          </span>
          {activeCount > 0 && onClear && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-7 rounded-md px-2 text-xs font-extrabold text-accent-text"
              onClick={onClear}
            >
              {clearLabel}
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </PopoverContent>
    </Popover>
  )
}

export function FilterField({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {children}
    </div>
  )
}

export function FilterChipsRow({
  chips,
  onResetAll,
  resetLabel = "Reset all",
  className,
}: {
  chips: ActiveFilterChip[]
  onResetAll?: () => void
  resetLabel?: string
  className?: string
}) {
  if (chips.length === 0) return null

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {chips.map((chip) => (
        <Badge
          key={chip.key}
          className="gap-1.5 rounded-sm border border-primary/20 bg-accent py-1 pr-1.5 pl-2.5 text-xs font-extrabold text-accent-text sm:text-sm"
        >
          <span>{chip.label}</span>
          <button
            type="button"
            onClick={chip.onClear}
            aria-label={`Remove ${chip.label}`}
            className="rounded-sm p-0.5 transition-colors hover:bg-background/70"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </Badge>
      ))}
      {onResetAll && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-8 rounded-md px-2.5 text-xs font-extrabold text-accent-text sm:text-sm"
          onClick={onResetAll}
        >
          <FilterX data-icon="inline-start" aria-hidden="true" />
          {resetLabel}
        </Button>
      )}
    </div>
  )
}
