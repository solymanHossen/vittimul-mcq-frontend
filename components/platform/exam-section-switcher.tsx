"use client"

import Link from "next/link"
import {
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  LayoutGrid,
  Radio,
} from "lucide-react"
import { EXAM_SECTIONS, type ExamSectionKey } from "@/lib/exam-sections"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const SECTION_ICONS: Record<ExamSectionKey, typeof Radio> = {
  LIVE: Radio,
  ROUTINE: CalendarDays,
  UPCOMING: Clock,
  RESULTS: Award,
  ALL: LayoutGrid,
}

export function ExamSectionSwitcher({
  section,
  className,
}: {
  section: ExamSectionKey
  className?: string
}) {
  const current =
    EXAM_SECTIONS.find((item) => item.key === section) ?? EXAM_SECTIONS[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`Exam section: ${current.label}`}
          className={cn(
            "h-10 shrink-0 gap-1 rounded-full border-border/80 bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground shadow-2xs hover:bg-muted/60",
            className
          )}
        >
          {section === "LIVE" && (
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full bg-destructive"
            />
          )}
          <span>{current.shortLabel}</span>
          <ChevronDown
            data-icon="inline-end"
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuGroup>
          {EXAM_SECTIONS.map((item) => {
            const Icon = SECTION_ICONS[item.key]
            const isActive = item.key === section
            return (
              <DropdownMenuItem
                key={item.key}
                asChild
                className={cn(
                  "rounded-lg px-2.5 py-2 font-bold",
                  isActive && "bg-accent text-accent-text"
                )}
              >
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className="flex w-full items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        item.key === "LIVE"
                          ? "text-destructive"
                          : isActive
                            ? "text-accent-text"
                            : "text-muted-foreground"
                      )}
                    />
                    <span>{item.label}</span>
                  </span>
                  {isActive && (
                    <Check
                      aria-hidden="true"
                      className="text-accent-text"
                    />
                  )}
                </Link>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
