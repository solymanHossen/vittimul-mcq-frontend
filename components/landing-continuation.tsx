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
        stroke="white"
        strokeWidth="1.7"
        strokeLinecap="round"
        className="dark:stroke-[#131314]"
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
  { label: "ভুল উত্তর", value: "১৮%", dot: "bg-rose-500" },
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

export function LandingContinuation() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.94fr_1.06fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column: eyebrow, dual-weight headline, copy & 2 floating action cards */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground sm:py-2 sm:text-[13px]">
          <ArrowUpRight
            className="size-3.5 shrink-0 text-primary"
            strokeWidth={2.3}
            aria-hidden="true"
          />
          <span>ফলাফল ও উন্নতির পথ</span>
        </div>

        <h2
          id="continuation-title"
          className="font-display mt-5 text-[2.25rem] leading-[1.18] font-bold tracking-tight text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.15rem]"
        >
          <span>ফল থেকে শিখুন,</span>
          <br />
          <span className="font-extrabold text-primary">প্রস্তুতি এগিয়ে নিন</span>
        </h2>

        <p className="mt-4 max-w-[31rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base xl:text-[17px]">
          নিজের ফলাফল বুঝুন, কোন বিষয়ে আরও চর্চা প্রয়োজন দেখুন এবং শেখার
          রিসোর্স দিয়ে দুর্বলতা কাটিয়ে উঠুন।
        </p>

        <nav
          aria-label="পরের প্রস্তুতির পদক্ষেপ"
          className="mt-7 flex flex-col gap-3.5"
        >
          {ACTION_CARDS.map(({ icon: Icon, title, text, href }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-4 rounded-2xl border border-border bg-card px-5 py-4.5 shadow-xs transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md sm:px-6 sm:py-5"
            >
              <span
                aria-hidden="true"
                className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-accent/65 text-primary transition-colors duration-200 ease-out group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15"
              >
                <Icon
                  className="size-5.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[16.5px] leading-snug font-semibold text-balance text-foreground transition-colors duration-200 ease-out group-hover:text-primary sm:text-[17.5px]">
                  {title}
                </h3>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-pretty text-muted-foreground">
                  {text}
                </p>
              </div>
              <ChevronRight
                className="size-4.5 shrink-0 text-muted-foreground/70 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transform-none"
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          ))}
        </nav>
      </div>

      {/* Right column: Progress Donut Preview Card + Learning Resources Card */}
      <div className="flex min-w-0 flex-col gap-5">
        {/* Top card: Sample Progress Donut + Breakdown */}
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-[18px] font-semibold text-balance text-foreground sm:text-[20px]">
              আপনার অগ্রগতি
            </h3>
            <span className="inline-flex items-center rounded-full bg-accent/70 px-3 py-1 text-xs font-semibold text-accent-foreground dark:bg-primary/15 dark:text-primary">
              উদাহরণ ডেটা
            </span>
          </div>

          <div className="mt-6 flex flex-col items-center gap-7 sm:flex-row sm:items-center sm:gap-10">
            {/* Crisp SVG Progress Donut with screen-reader summary */}
            <div
              role="img"
              aria-label="নমুনা ফলাফল: ৭৬% সঠিক উত্তর, ১৮% ভুল উত্তর, ৬% উত্তর না দেওয়া"
              className="relative flex size-36 shrink-0 items-center justify-center sm:size-40"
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
                  className="text-secondary"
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
                  className="text-rose-500/85"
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
                <span
                  lang="en"
                  className="text-[28px] leading-none font-bold text-foreground tabular-nums sm:text-[32px]"
                >
                  76%
                </span>
                <span className="mt-1.5 text-xs font-medium text-muted-foreground">
                  সঠিকতার হার
                </span>
              </div>
            </div>

            {/* 3 Stat Legend Rows */}
            <ul className="flex w-full flex-1 flex-col gap-4">
              {PROGRESS_STATS.map(({ label, value, dot }) => (
                <li
                  key={label}
                  className="flex items-center justify-between gap-4 text-[15px]"
                >
                  <span className="flex items-center gap-3 text-foreground/85">
                    <span
                      aria-hidden="true"
                      className={cn("size-3 shrink-0 rounded-full", dot)}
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
        </div>

        {/* Bottom card: 4 Interactive Learning Resource Tiles */}
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-7">
          <h3 className="text-[18px] font-semibold text-balance text-foreground sm:text-[19.5px]">
            শেখার রিসোর্স
          </h3>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {STUDY_RESOURCES.map(({ label, href, external, renderIcon }) => {
              const cardClasses =
                "group flex min-h-24 flex-col items-center justify-center gap-3 rounded-2xl px-2 py-3.5 text-center ring-1 ring-border/40 transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-secondary/50 hover:ring-primary/30 active:translate-y-0"
              const content = (
                <>
                  <span
                    aria-hidden="true"
                    className="flex size-13 items-center justify-center rounded-2xl bg-accent/65 text-primary transition-colors duration-200 ease-out group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15"
                  >
                    {renderIcon()}
                  </span>
                  <span className="text-[13.5px] font-semibold text-foreground transition-colors duration-200 ease-out group-hover:text-primary">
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
      </div>
    </div>
  )
}
