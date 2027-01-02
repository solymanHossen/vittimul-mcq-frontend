"use client"

import * as React from "react"
import { FilterX, Search, SlidersHorizontal, X } from "lucide-react"
import { useIsMobile } from "@/hooks/use-mobile"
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
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

export interface FilterSegmentOption {
  value: string
  label: string
  shortLabel?: string
  count?: number
  icon?: React.ReactNode
}

export interface ActiveFilterChip {
  key: string
  label: string
  onClear: () => void
}

export interface UnifiedFilterSearchConfig {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  mobilePlaceholder?: string
  ariaLabel?: string
  clearLabel?: string
}

export interface UnifiedFilterSheetConfig {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  activeCount?: number
  title?: string
  mobileTitle?: string
  mobileDescription?: string
  buttonLabel?: string
  clearLabel?: string
  doneLabel?: string
  onClear?: () => void
  content: React.ReactNode
  mobileContent?: React.ReactNode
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
      className={cn("flex min-w-0 flex-col gap-2 md:gap-3", className)}
    >
      <div className="flex min-w-0 flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3 xl:flex-nowrap">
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
  fullWidthMobile = false,
  className,
}: {
  value: string
  onValueChange: (value: string) => void
  options: FilterSegmentOption[]
  ariaLabel: string
  fullWidthMobile?: boolean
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
        "inline-flex h-10 max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border/70 bg-muted/70 p-0.5 [scrollbar-width:none] md:gap-1 md:p-1 [&::-webkit-scrollbar]:hidden",
        fullWidthMobile ? "flex min-w-0 flex-1 md:w-fit md:flex-none" : "w-fit",
        className
      )}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          size="sm"
          aria-label={
            option.shortLabel
              ? typeof option.count === "number"
                ? `${option.label} (${option.count})`
                : option.label
              : undefined
          }
          className={cn(
            "h-full min-h-0! shrink-0 gap-1 rounded-full border border-transparent bg-transparent py-0 text-xs font-extrabold whitespace-nowrap text-foreground/75 tabular-nums shadow-none transition-all hover:bg-transparent hover:text-foreground data-[state=on]:border-primary/25 data-[state=on]:bg-surface-elevated data-[state=on]:text-accent-text data-[state=on]:shadow-xs md:h-8 md:min-h-8! md:text-[13px] md:data-[state=on]:border-transparent md:data-[state=on]:text-foreground",
            fullWidthMobile
              ? "flex-1 px-1.5 sm:px-3 md:flex-none md:px-3.5"
              : "px-2.5 sm:px-3.5"
          )}
        >
          {option.icon}
          {option.shortLabel ? (
            <>
              <span className="sm:hidden">{option.shortLabel}</span>
              <span className="hidden sm:inline">{option.label}</span>
            </>
          ) : (
            <span>{option.label}</span>
          )}
          {typeof option.count === "number" && (
            <span className="text-[11px] opacity-80 md:text-xs">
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
  clearLabel = "Clear search",
  inputRef,
  autoFocus,
  onKeyDown,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  clearLabel?: string
  inputRef?: React.Ref<HTMLInputElement>
  autoFocus?: boolean
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  className?: string
}) {
  return (
    <InputGroup
      className={cn(
        "h-10 min-w-0 flex-1 rounded-full border-border/80 bg-surface-elevated shadow-2xs",
        className
      )}
    >
      <InputGroupAddon align="inline-start" className="pl-3">
        <Search className="text-muted-foreground" aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        onKeyDown={onKeyDown}
        className="h-full text-base font-medium md:text-sm"
      />
      {value && (
        <InputGroupAddon align="inline-end" className="pr-1">
          <InputGroupButton
            type="button"
            size="icon-xs"
            variant="ghost"
            className="size-7 min-h-0! rounded-full"
            aria-label={clearLabel}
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
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  activeCount = 0,
  badgeCount,
  title = "Filters",
  mobileTitle,
  mobileDescription,
  buttonLabel = "Filters",
  clearLabel = "Clear all",
  doneLabel = "Done",
  onClear,
  mobileSearch,
  children,
  mobileChildren,
  className,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  activeCount?: number
  badgeCount?: number
  title?: string
  mobileTitle?: string
  mobileDescription?: string
  buttonLabel?: string
  clearLabel?: string
  doneLabel?: string
  onClear?: () => void
  mobileSearch?: UnifiedFilterSearchConfig
  children: React.ReactNode
  mobileChildren?: React.ReactNode
  className?: string
}) {
  const isMobile = useIsMobile()
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false)
  const isOpen = controlledOpen ?? uncontrolledOpen
  const setOpen = controlledOnOpenChange ?? setUncontrolledOpen
  const effectiveBadgeCount = badgeCount ?? activeCount
  const hasMobileReset =
    effectiveBadgeCount > 0 || Boolean(mobileSearch?.value.trim())

  if (isMobile) {
    return (
      <>
        <Button
          type="button"
          variant={effectiveBadgeCount > 0 ? "outline-primary" : "outline"}
          onClick={() => setOpen(true)}
          className={cn(
            "relative size-10 shrink-0 rounded-full border-border/80 bg-surface-elevated p-0 shadow-2xs",
            className
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span className="sr-only">{buttonLabel}</span>
          {effectiveBadgeCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 flex size-[18px] items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-primary-foreground tabular-nums shadow-xs ring-2 ring-background"
            >
              {effectiveBadgeCount}
            </span>
          )}
        </Button>

        <Sheet open={isOpen} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] gap-4 overflow-y-auto rounded-t-[28px] border-t border-border/80 bg-surface-elevated px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <span
              aria-hidden="true"
              className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border"
            />
            <SheetHeader className="p-0 pr-8">
              <SheetTitle className="font-display text-base font-extrabold">
                {mobileTitle ?? title}
              </SheetTitle>
              <SheetDescription
                className={mobileDescription ? "text-xs" : "sr-only"}
              >
                {mobileDescription ?? "Adjust search and filter options."}
              </SheetDescription>
            </SheetHeader>

            {mobileSearch && (
              <FilterSearchInput
                value={mobileSearch.value}
                onChange={mobileSearch.onChange}
                placeholder={
                  mobileSearch.mobilePlaceholder ?? mobileSearch.placeholder
                }
                ariaLabel={mobileSearch.ariaLabel}
                clearLabel={mobileSearch.clearLabel}
                className="h-11 flex-none"
              />
            )}

            <div className="flex flex-col gap-3.5">
              {mobileChildren ?? children}
            </div>

            <Separator />

            <div className="flex items-center gap-2">
              {hasMobileReset && (onClear || mobileSearch) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onClear?.()
                    mobileSearch?.onChange("")
                  }}
                  className="h-10 rounded-full px-4 text-xs font-extrabold"
                >
                  {clearLabel}
                </Button>
              )}
              <Button
                type="button"
                onClick={() => setOpen(false)}
                className="h-10 flex-1 rounded-full text-sm font-extrabold"
              >
                {doneLabel}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </>
    )
  }

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={activeCount > 0 ? "outline-primary" : "outline"}
          size="sm"
          className={cn(
            "h-10 shrink-0 gap-1.5 rounded-full border-border/80 bg-surface-elevated px-3.5 text-sm font-bold shadow-2xs",
            className
          )}
        >
          <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
          <span>{buttonLabel}</span>
          {activeCount > 0 && (
            <Badge className="rounded-full bg-primary px-1.5 py-0 text-[11px] font-extrabold text-primary-foreground tabular-nums">
              {activeCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-84 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 shadow-lg sm:w-96"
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
              className="h-7 rounded-full px-2.5 text-xs font-extrabold text-accent-text"
              onClick={onClear}
            >
              {clearLabel}
            </Button>
          )}
        </div>
        <Separator className="mb-3" />
        <div className="flex flex-col gap-3">{children}</div>
      </PopoverContent>
    </Popover>
  )
}

export function UnifiedFilterBar({
  leading,
  segments,
  afterSegments,
  search,
  foldSearchOnMobile,
  desktopExtra,
  filters,
  actions,
  chips,
  onResetAll,
  resetLabel = "Reset all",
  className,
  "aria-label": ariaLabel = "Filter controls",
}: {
  leading?: React.ReactNode
  segments?: {
    value: string
    onValueChange: (value: string) => void
    options: FilterSegmentOption[]
    ariaLabel: string
    fullWidthMobile?: boolean
    className?: string
  }
  afterSegments?: React.ReactNode
  search?: UnifiedFilterSearchConfig
  foldSearchOnMobile?: boolean
  desktopExtra?: React.ReactNode
  filters?: UnifiedFilterSheetConfig
  actions?: React.ReactNode
  chips?: ActiveFilterChip[]
  onResetAll?: () => void
  resetLabel?: string
  className?: string
  "aria-label"?: string
}) {
  const isMobile = useIsMobile()
  const [mobileSearchExpanded, setMobileSearchExpanded] = React.useState(false)

  const hasSegments = Boolean(segments && segments.options.length > 0)
  const shouldFoldSearch = foldSearchOnMobile ?? hasSegments
  const searchFoldsIntoSheet = Boolean(
    isMobile && shouldFoldSearch && search && filters
  )
  const searchUsesInlineExpand = Boolean(
    isMobile && shouldFoldSearch && search && !filters
  )
  const mobileBadgeCount =
    (filters?.activeCount ?? 0) +
    (searchFoldsIntoSheet && search?.value.trim() ? 1 : 0)

  const showMobileInlineSearch =
    isMobile &&
    search &&
    (!shouldFoldSearch || (searchUsesInlineExpand && mobileSearchExpanded))
  const hasMobileRightControls = Boolean(
    filters || actions || (searchUsesInlineExpand && !mobileSearchExpanded)
  )

  return (
    <section
      data-slot="unified-filter-bar"
      aria-label={ariaLabel}
      className={cn("flex min-w-0 flex-col gap-2 md:gap-3", className)}
    >
      <div className="flex items-center gap-1.5 md:flex-wrap md:justify-between md:gap-3 xl:flex-nowrap">
        {showMobileInlineSearch ? (
          <>
            {!searchUsesInlineExpand && leading}
            <FilterSearchInput
              value={search.value}
              onChange={search.onChange}
              placeholder={search.mobilePlaceholder ?? search.placeholder}
              ariaLabel={search.ariaLabel}
              clearLabel={search.clearLabel}
              autoFocus={searchUsesInlineExpand}
              onKeyDown={
                searchUsesInlineExpand
                  ? (e) => {
                      if (e.key === "Escape") {
                        setMobileSearchExpanded(false)
                      }
                    }
                  : undefined
              }
            />
            {searchUsesInlineExpand && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Close search"
                onClick={() => setMobileSearchExpanded(false)}
                className="size-10 shrink-0 rounded-full border-border/80 bg-surface-elevated p-0 shadow-2xs"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            )}
          </>
        ) : (
          <>
            {leading}
            {hasSegments && segments && (
              <FilterSegmentGroup
                value={segments.value}
                onValueChange={segments.onValueChange}
                options={segments.options}
                ariaLabel={segments.ariaLabel}
                fullWidthMobile={
                  segments.fullWidthMobile ?? segments.options.length <= 3
                }
                className={segments.className}
              />
            )}
            {afterSegments}
          </>
        )}

        <div
          className={cn(
            hasMobileRightControls ? "flex" : "hidden md:flex",
            "shrink-0 items-center gap-1.5 md:flex-1 md:justify-end md:gap-2",
            hasSegments && "xl:max-w-2xl"
          )}
        >
          {search && !isMobile && (
            <div className="hidden min-w-0 flex-1 md:flex">
              <FilterSearchInput
                value={search.value}
                onChange={search.onChange}
                placeholder={search.placeholder}
                ariaLabel={search.ariaLabel}
                clearLabel={search.clearLabel}
              />
            </div>
          )}

          {searchUsesInlineExpand && !mobileSearchExpanded && (
            <Button
              type="button"
              variant={search?.value.trim() ? "outline-primary" : "outline"}
              size="icon"
              aria-label={search?.ariaLabel ?? "Search"}
              onClick={() => setMobileSearchExpanded(true)}
              className="relative size-10 shrink-0 rounded-full border-border/80 bg-surface-elevated p-0 shadow-2xs md:hidden"
            >
              <Search className="size-4" aria-hidden="true" />
              {search?.value.trim() && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background"
                />
              )}
            </Button>
          )}

          {desktopExtra && (
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              {desktopExtra}
            </div>
          )}

          {filters && (
            <FilterPopover
              open={filters.open}
              onOpenChange={filters.onOpenChange}
              activeCount={filters.activeCount}
              badgeCount={mobileBadgeCount}
              title={filters.title}
              mobileTitle={filters.mobileTitle}
              mobileDescription={filters.mobileDescription}
              buttonLabel={filters.buttonLabel}
              clearLabel={filters.clearLabel}
              doneLabel={filters.doneLabel}
              onClear={filters.onClear}
              mobileSearch={searchFoldsIntoSheet ? search : undefined}
              mobileChildren={filters.mobileContent}
            >
              {filters.content}
            </FilterPopover>
          )}

          {actions}
        </div>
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
    <div className={cn("flex flex-wrap items-center gap-1.5 md:gap-2", className)}>
      {chips.map((chip) => (
        <Badge
          key={chip.key}
          variant="accent"
          className="h-7 gap-1 rounded-full pr-1 pl-2.5 text-xs font-extrabold"
        >
          <span>{chip.label}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove ${chip.label}`}
            onClick={chip.onClear}
            className="size-5 min-h-0! rounded-full"
          >
            <X aria-hidden="true" />
          </Button>
        </Badge>
      ))}
      {onResetAll && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-7 min-h-0! rounded-full px-2.5 text-xs font-extrabold text-accent-text"
          onClick={onResetAll}
        >
          <FilterX data-icon="inline-start" aria-hidden="true" />
          {resetLabel}
        </Button>
      )}
    </div>
  )
}
