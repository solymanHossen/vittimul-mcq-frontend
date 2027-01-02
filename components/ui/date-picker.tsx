"use client"

import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, Clock, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"

function parseLocalDateIso(iso: string | null | undefined): Date | undefined {
  if (!iso) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined
  }
  return date
}

function formatLocalDateIso(date: Date): string {
  return format(date, "yyyy-MM-dd")
}

function parseLocalDateTimeIso(
  value: string | null | undefined
): { date: Date; hours: string; minutes: string } | undefined {
  if (!value) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim())
  if (!match) return undefined
  const date = parseLocalDateIso(`${match[1]}-${match[2]}-${match[3]}`)
  if (!date) return undefined
  const hours = match[4]!
  const minutes = match[5]!
  date.setHours(Number(hours), Number(minutes), 0, 0)
  return { date, hours, minutes }
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, "0")
)
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
)

export interface DatePickerProps {
  id?: string
  value: string
  onChange: (isoDate: string) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  className?: string
  align?: "start" | "center" | "end"
  "aria-label"?: string
  "aria-invalid"?: boolean
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "তারিখ বাছুন",
  disabled = false,
  clearable = true,
  className,
  align = "start",
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const selectedDate = React.useMemo(() => parseLocalDateIso(value), [value])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          data-empty={!selectedDate}
          data-value={value}
          className={cn(
            "h-10 w-full justify-start gap-2 rounded-md border-input bg-surface-elevated px-3 text-left text-sm font-semibold text-foreground shadow-none hover:border-foreground/40 hover:bg-surface-elevated data-[empty=true]:font-medium data-[empty=true]:text-muted-foreground",
            className
          )}
        >
          <CalendarIcon
            data-icon="inline-start"
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate tabular-nums">
            {selectedDate ? format(selectedDate, "dd MMM yyyy") : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(2020, 0)}
          endMonth={new Date(2035, 11)}
          selected={selectedDate}
          defaultMonth={selectedDate ?? new Date()}
          onSelect={(next) => {
            if (next) {
              onChange(formatLocalDateIso(next))
              setOpen(false)
            } else if (clearable) {
              onChange("")
              setOpen(false)
            }
          }}
        />
        <Separator />
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              onChange(formatLocalDateIso(new Date()))
              setOpen(false)
            }}
          >
            Today
          </Button>
          {clearable && selectedDate && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
            >
              <X data-icon="inline-start" aria-hidden="true" />
              Clear
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export interface DateTimePickerProps {
  id?: string
  value: string
  onChange: (isoDateTime: string) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  className?: string
  align?: "start" | "center" | "end"
  "aria-label"?: string
  "aria-invalid"?: boolean
}

export function DateTimePicker({
  id,
  value,
  onChange,
  placeholder = "Select date & time",
  disabled = false,
  clearable = true,
  className,
  align = "start",
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false)
  const parsed = React.useMemo(() => parseLocalDateTimeIso(value), [value])
  const selectedDate = parsed?.date
  const hours = parsed?.hours ?? "22"
  const minutes = parsed?.minutes ?? "00"

  const emitDateTime = (nextDate: Date, nextHours: string, nextMinutes: string) => {
    onChange(`${formatLocalDateIso(nextDate)}T${nextHours}:${nextMinutes}`)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          data-empty={!selectedDate}
          data-value={value}
          className={cn(
            "h-10 w-full justify-start gap-2 rounded-md border-input bg-surface-elevated px-3 text-left text-sm font-semibold text-foreground shadow-none hover:border-foreground/40 hover:bg-surface-elevated data-[empty=true]:font-medium data-[empty=true]:text-muted-foreground",
            className
          )}
        >
          <CalendarIcon
            data-icon="inline-start"
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate tabular-nums">
            {selectedDate
              ? format(selectedDate, "dd MMM yyyy, hh:mm a")
              : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(2020, 0)}
          endMonth={new Date(2035, 11)}
          selected={selectedDate}
          defaultMonth={selectedDate ?? new Date()}
          onSelect={(next) => {
            if (next) {
              emitDateTime(next, hours, minutes)
            } else if (clearable) {
              onChange("")
            }
          }}
        />
        <Separator />
        <div className="flex flex-col gap-2.5 p-3">
          <div className="flex items-center gap-2">
            <Clock
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="text-xs font-bold text-muted-foreground">
              Time
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <Select
                value={hours}
                onValueChange={(nextHour) => {
                  const base = selectedDate ?? new Date()
                  emitDateTime(base, nextHour, minutes)
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Hour"
                  className="w-17 rounded-md px-2 text-xs font-bold tabular-nums data-[size=sm]:h-8"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectGroup>
                    {HOURS_24.map((h) => (
                      <SelectItem key={h} value={h} className="tabular-nums">
                        {h}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <span className="text-xs font-extrabold text-muted-foreground">
                :
              </span>
              <Select
                value={minutes}
                onValueChange={(nextMin) => {
                  const base = selectedDate ?? new Date()
                  emitDateTime(base, hours, nextMin)
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Minute"
                  className="w-17 rounded-md px-2 text-xs font-bold tabular-nums data-[size=sm]:h-8"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectGroup>
                    {MINUTES_60.map((m) => (
                      <SelectItem key={m} value={m} className="tabular-nums">
                        {m}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  const now = new Date()
                  emitDateTime(
                    now,
                    String(now.getHours()).padStart(2, "0"),
                    String(now.getMinutes()).padStart(2, "0")
                  )
                }}
              >
                Now
              </Button>
              {clearable && selectedDate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    onChange("")
                    setOpen(false)
                  }}
                >
                  <X data-icon="inline-start" aria-hidden="true" />
                  Clear
                </Button>
              )}
            </div>
            <Button
              type="button"
              size="xs"
              onClick={() => setOpen(false)}
            >
              Done
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
