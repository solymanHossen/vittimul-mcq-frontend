import Link from "next/link"
import { ArrowUpRight, ChevronRight, Play, RotateCcw } from "lucide-react"
import { SITE_CHANNEL } from "@/lib/site"
import { cn } from "@/lib/utils"

function NotesResourceIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4.5"
        y="3.5"
        width="15"
        height="17"
        rx="2.6"
        fill="currentColor"
      />
      <path
        d="M8 8H16M8 11.2H16M8 14.4H16M8 17.3H12.8"
        stroke="var(--card)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ModelTestResourceIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="3.2"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="7.5" y="7.5" width="9" height="9" rx="1.6" fill="currentColor" />
    </svg>
  )
}

function RevisionResourceIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M6.5 5.5V18.5M10.2 5.5V18.5M13.8 5.5V18.5M17.5 5.5V18.5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

const ACTION_CARDS = [
  {
    icon: ArrowUpRight,
    title: "অগ্রগতির বিশ্লেষণ",
    text: "কোন বিষয়ে আরও চর্চা প্রয়োজন তা বুঝুন",
    href: "/analytics",
  },
  {
    icon: RotateCcw,
    title: "রিভিশন ও পুনরায় অনুশীলন",
    text: "ভুল প্রশ্নগুলো থেকে আবার শিখুন",
    href: "/practice",
  },
] as const

const PROGRESS_STATS = [
  { label: "সঠিক উত্তর", value: "৭৬%", dot: "bg-primary" },
  { label: "ভুল উত্তর", value: "১৮%", dot: "bg-destructive" },
  {
    label: "উত্তর না দেওয়া",
    value: "৬%",
    dot: "bg-muted-foreground/45",
  },
] as const

const STUDY_RESOURCES = [
  {
    label: "নোট ও গাইড",
    href: "/study-materials",
    external: false,
    renderIcon: () => <NotesResourceIcon className="size-5.5" />,
  },
  {
    label: "ভিডিও ক্লাস",
    href: SITE_CHANNEL.href,
    external: true,
    renderIcon: () => (
      <Play className="size-5.5 fill-current" aria-hidden="true" />
    ),
  },
  {
    label: "মডেল টেস্ট",
    href: "/exams",
    external: false,
    renderIcon: () => <ModelTestResourceIcon className="size-5.5" />,
  },
  {
    label: "রিভিশন",
    href: "/practice",
    external: false,
    renderIcon: () => <RevisionResourceIcon className="size-5.5" />,
  },
] as const

const RING_RADIUS = 56
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const RING_PROGRESS = 0.76
const RING_INCORRECT = 0.18
const RING_INCORRECT_LEN = RING_CIRCUMFERENCE * RING_INCORRECT
const RING_INCORRECT_OFFSET = -RING_CIRCUMFERENCE * RING_PROGRESS
const RING_OFFSET = RING_CIRCUMFERENCE * (1 - RING_PROGRESS)

export function LandingProgress() {
  return (
    <div className="rounded-3xl border border-border bg-surface-elevated shadow-sm p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl leading-snug font-extrabold text-foreground sm:text-3xl">
          আপনার অগ্রগতি
        </h2>
        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">
          উদাহরণ ডেটা
        </span>
      </div>

      <div className="mt-6 flex flex-col items-center gap-5 sm:flex-row">
        <div
          role="img"
          aria-label="নমুনা ফলাফল: ৭৬% সঠিক উত্তর, ১৮% ভুল উত্তর, ৬% উত্তর না দেওয়া"
          className="relative flex size-32 shrink-0 items-center justify-center"
        >
          <svg
            viewBox="0 0 144 144"
            className="size-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="72"
              cy="72"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              className="text-muted"
            />
            <circle
              cx="72"
              cy="72"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={`${RING_INCORRECT_LEN} ${RING_CIRCUMFERENCE}`}
              strokeDashoffset={RING_INCORRECT_OFFSET}
              className="text-destructive"
            />
            <circle
              cx="72"
              cy="72"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_OFFSET}
              className="text-primary"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[32px] leading-none font-extrabold text-foreground tabular-nums">
              ৭৬%
            </span>
            <span className="mt-1.5 text-sm font-semibold text-foreground/65">
              সঠিকতার হার
            </span>
          </div>
        </div>

        <ul className="flex w-full flex-1 flex-col gap-3">
          {PROGRESS_STATS.map(({ label, value, dot }) => (
            <li
              key={label}
              className="flex items-center justify-between gap-3 text-base"
            >
              <span className="flex items-center gap-2.5 text-foreground/85">
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 shrink-0 rounded-full", dot)}
                />
                <span>{label}</span>
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                {value}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <nav aria-label="অগ্রগতি ও রিভিশন" className="mt-7 grid gap-3 pt-5">
        {ACTION_CARDS.map(({ icon: Icon, title, href }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-11 items-center gap-2 rounded-xl bg-accent/50 px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1">{title}</span>
            <ChevronRight
              className="size-3.5 shrink-0 transition-colors duration-150 ease-out"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </div>
  )
}

export function LandingResources() {
  return (
    <div className="rounded-3xl border border-border bg-surface-elevated shadow-sm p-5 sm:p-6">
      <h2
        id="resources-title"
        className="text-2xl leading-snug font-extrabold text-foreground sm:text-3xl"
      >
        প্রস্তুতির উপকরণ
      </h2>
      <p className="mt-3 text-lg leading-relaxed text-foreground/65">
        শেখা, অনুশীলন ও রিভিশনের প্রয়োজনীয় রিসোর্স।
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {STUDY_RESOURCES.map(({ label, href, external, renderIcon }) => {
          const cardClasses =
            "transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-md group flex min-h-22 flex-col items-start justify-center gap-2 rounded-2xl border border-foreground/10 bg-background px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring hover:bg-background/85"
          const content = (
            <>
              <span className="flex w-full items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
                  {renderIcon()}
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-4 text-foreground/45 transition-colors group-hover:text-primary"
                />
              </span>
              <span className="text-xl font-extrabold text-foreground transition-colors group-hover:text-foreground">
                {label}
              </span>
            </>
          )

          return external ? (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={cardClasses}
            >
              {content}
            </a>
          ) : (
            <Link key={label} href={href} className={cardClasses}>
              {content}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
