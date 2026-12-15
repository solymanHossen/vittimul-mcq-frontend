import Link from "next/link"
import { Anek_Bangla } from "next/font/google"
import { ArrowUpRight, ChevronRight, Play, RotateCcw } from "lucide-react"
import { SITE_CHANNEL } from "@/lib/site"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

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
  { label: "সঠিক উত্তর", value: "৭৬", dot: "bg-[#22c55e]" },
  { label: "ভুল উত্তর", value: "১৮", dot: "bg-[#ef4444]" },
  {
    label: "উত্তর না দেওয়া",
    value: "৬",
    dot: "bg-[#cbd5e1] dark:bg-muted-foreground/50",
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
const RING_OFFSET = RING_CIRCUMFERENCE * (1 - RING_PROGRESS)

export function LandingContinuation() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.94fr_1.06fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column: eyebrow, dual-weight headline, copy & 2 floating action cards */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
          <ArrowUpRight
            className="size-3.5 shrink-0"
            strokeWidth={2.3}
            aria-hidden="true"
          />
          <span>ফলাফল ও উন্নতির পথ</span>
        </div>

        <h2
          id="continuation-title"
          style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
          className={cn(
            sectionDisplay.className,
            "mt-5 text-[2.3rem] leading-[1.24] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.55rem] xl:text-[3.2rem] dark:text-foreground"
          )}
        >
          <span>ফল থেকে শিখুন,</span>
          <br />
          <span
            style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
            className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
          >
            প্রস্তুতি এগিয়ে নিন
          </span>
        </h2>

        <p className="mt-5 max-w-[31rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] xl:text-[17px] dark:text-muted-foreground">
          নিজের ফলাফল বুঝুন, কোন বিষয়ে আরও চর্চা প্রয়োজন দেখুন এবং শেখার রিসোর্স দিয়ে
          দুর্বলতা কাটিয়ে উঠুন।
        </p>

        <nav
          aria-label="পরের প্রস্তুতির পদক্ষেপ"
          className="mt-7 flex flex-col gap-4"
        >
          {ACTION_CARDS.map(({ icon: Icon, title, text, href }) => (
            <Link
              key={href}
              href={href}
              className="group relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-card px-5 py-4.5 shadow-[0_12px_30px_-8px_rgba(37,99,235,0.1),0_3px_12px_-2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_20px_40px_-10px_rgba(29,110,240,0.18),0_8px_18px_-4px_rgba(15,23,42,0.06)] active:translate-y-0 active:scale-[0.99] sm:px-6 sm:py-5 dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.26)] dark:hover:shadow-[0_22px_44px_-8px_rgba(0,0,0,0.6)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#f3f8ff] via-[#ecf4ff] to-[#e4f0ff]/85 opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 dark:from-[#1b293f] dark:via-[#182438] dark:to-[#152031]"
              />
              <span
                aria-hidden="true"
                className="relative z-10 flex size-13 shrink-0 items-center justify-center rounded-[16px] bg-[#eaf2ff] text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(29,110,240,0.45)] dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground dark:group-hover:shadow-none"
              >
                <Icon
                  className="size-5.5"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              </span>
              <div className="relative z-10 min-w-0 flex-1">
                <h3 className="text-[16.5px] leading-snug font-semibold text-[#0f172a] transition-colors duration-300 group-hover:text-[#155cd4] sm:text-[17.5px] dark:text-foreground dark:group-hover:text-primary">
                  {title}
                </h3>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#64748b] transition-colors duration-300 group-hover:text-[#3f587a] dark:text-muted-foreground dark:group-hover:text-foreground/85">
                  {text}
                </p>
              </div>
              <ChevronRight
                className="relative z-10 size-4.5 shrink-0 text-[#94a3b8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-hover:text-[#1d6ef0] motion-reduce:transform-none dark:text-muted-foreground dark:group-hover:text-primary"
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
        <div className="rounded-[28px] bg-card p-6 shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-8 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-[#0f172a] sm:text-[20px] dark:text-foreground">
              আপনার অগ্রগতি
            </h3>
            <span className="inline-flex items-center rounded-full bg-[#eef5ff] px-3 py-1 text-[12px] font-semibold text-[#1d6ef0] dark:bg-primary/14 dark:text-primary">
              উদাহরণ ডেটা
            </span>
          </div>

          <div className="mt-6 flex flex-col items-center gap-7 sm:flex-row sm:items-center sm:gap-10">
            {/* Crisp SVG Progress Donut */}
            <div className="relative flex size-36 shrink-0 items-center justify-center sm:size-40">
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
                  className="text-[#eaf1fb] dark:text-secondary"
                />
                <circle
                  cx="72"
                  cy="72"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="url(#progress-ring-grad)"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_OFFSET}
                />
                <defs>
                  <linearGradient
                    id="progress-ring-grad"
                    x1="0"
                    y1="0"
                    x2="144"
                    y2="144"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#3b91ff" />
                    <stop offset="1" stopColor="#1d6ef0" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  lang="en"
                  className="text-[28px] leading-none font-bold tracking-[-0.03em] text-[#0f172a] tabular-nums sm:text-[32px] dark:text-foreground"
                >
                  76%
                </span>
                <span className="mt-1.5 text-[12px] font-medium text-[#64748b] dark:text-muted-foreground">
                  নমুনা অগ্রগতি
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
                  <span className="flex items-center gap-3 text-[#334155] dark:text-foreground/90">
                    <span
                      aria-hidden="true"
                      className={cn("size-3 shrink-0 rounded-full", dot)}
                    />
                    <span>{label}</span>
                  </span>
                  <span className="font-semibold text-[#0f172a] tabular-nums dark:text-foreground">
                    {value}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom card: 4 Interactive Learning Resource Tiles */}
        <div className="rounded-[28px] bg-card p-6 shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-7 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]">
          <h3 className="text-[18px] font-semibold tracking-[-0.01em] text-[#0f172a] sm:text-[19.5px] dark:text-foreground">
            শেখার রিসোর্স
          </h3>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {STUDY_RESOURCES.map(({ label, href, external, renderIcon }) => {
              const cardClasses =
                "group flex flex-col items-center gap-3 rounded-[20px] px-2 py-3.5 text-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:bg-[#f3f8ff] active:translate-y-0 dark:hover:bg-[#1a273d]"
              const content = (
                <>
                  <span
                    aria-hidden="true"
                    className="flex size-13 items-center justify-center rounded-[16px] bg-[#eaf2ff] text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(29,110,240,0.45)] dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground dark:group-hover:shadow-none"
                  >
                    {renderIcon()}
                  </span>
                  <span className="text-[13.5px] font-semibold text-[#0f172a] transition-colors duration-300 group-hover:text-[#155cd4] dark:text-foreground dark:group-hover:text-primary">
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
