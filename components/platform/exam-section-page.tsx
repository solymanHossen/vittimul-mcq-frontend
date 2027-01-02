import Link from "next/link"
import { Suspense } from "react"
import { EXAM_SECTIONS, type ExamSectionKey } from "@/lib/exam-sections"
import { ExamSectionSwitcher } from "@/components/platform/exam-section-switcher"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import {
  CentralResultsPanel,
  ExamRoutinePanel,
} from "@/components/platform/routine-and-results-panels"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export { EXAM_SECTIONS }

export function ExamSectionPage({ section }: { section: ExamSectionKey }) {
  const current = EXAM_SECTIONS.find((item) => item.key === section)!
  const isCatalogSection =
    section === "LIVE" || section === "UPCOMING" || section === "ALL"

  return (
    <div className="flex min-w-0 flex-col gap-2.5 md:gap-5">
      <header
        className={cn(
          isCatalogSection
            ? "sr-only md:not-sr-only md:flex md:flex-wrap md:items-center md:justify-between md:gap-4"
            : "flex items-center justify-between gap-2 md:flex-wrap md:gap-4"
        )}
      >
        <h1 className="sr-only font-display text-2xl font-extrabold tracking-tight md:not-sr-only md:text-3xl">
          {current.title}
        </h1>
        {!isCatalogSection && (
          <ExamSectionSwitcher section={section} className="md:hidden" />
        )}
        <nav
          aria-label="Exam pages"
          className="hidden w-fit flex-wrap items-center gap-1 rounded-xl bg-muted/70 p-1 md:flex"
        >
          {EXAM_SECTIONS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.key === section ? "page" : undefined}
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center rounded-lg px-3 text-sm font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                item.key === section
                  ? "bg-surface-elevated text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        {section === "ROUTINE" ? (
          <ExamRoutinePanel />
        ) : section === "RESULTS" ? (
          <CentralResultsPanel />
        ) : (
          <ExamsCatalogClient exams={[]} section={section} />
        )}
      </Suspense>
    </div>
  )
}
