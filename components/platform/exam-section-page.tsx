import Link from "next/link"
import { Suspense } from "react"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { CentralResultsPanel, ExamRoutinePanel } from "@/components/platform/routine-and-results-panels"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export const EXAM_SECTIONS = [
  { key: "LIVE", label: "Live", href: "/exams", title: "Live exams" },
  { key: "ROUTINE", label: "Routine", href: "/exams/routine", title: "Exam routine" },
  { key: "UPCOMING", label: "Upcoming", href: "/exams/upcoming", title: "Upcoming exams" },
  { key: "RESULTS", label: "My Results", href: "/exams/results", title: "My results" },
  { key: "ALL", label: "All", href: "/exams/all", title: "All exams" },
] as const

type Section = (typeof EXAM_SECTIONS)[number]["key"]
export function ExamSectionPage({ section }: { section: Section }) {
  const current = EXAM_SECTIONS.find(item => item.key === section)!
  return (
    <div className="flex min-w-0 flex-col gap-2.5 md:gap-5">
      <header className="flex flex-wrap items-center justify-between gap-2 md:gap-4">
        <h1 className="sr-only font-display text-2xl font-extrabold tracking-tight md:not-sr-only md:text-3xl">
          {current.title}
        </h1>
        <nav
          aria-label="Exam pages"
          className="flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border/70 bg-muted/70 p-1 [scrollbar-width:none] md:w-fit md:flex-wrap md:rounded-xl md:border-0 [&::-webkit-scrollbar]:hidden"
        >
          {EXAM_SECTIONS.map(item => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.key === section ? "page" : undefined}
              className={cn(
                "inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3 text-xs font-extrabold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring md:h-10 md:rounded-lg md:px-3 md:text-sm md:font-bold",
                item.key === section
                  ? "bg-surface-elevated text-accent-text shadow-xs md:text-foreground"
                  : "text-foreground/75 hover:text-foreground md:text-muted-foreground"
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        {section === "ROUTINE" ? <ExamRoutinePanel /> : section === "RESULTS" ? <CentralResultsPanel /> : <ExamsCatalogClient exams={[]} section={section} />}
      </Suspense>
    </div>
  )
}
