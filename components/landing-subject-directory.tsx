import Link from "next/link"
import {
  ArrowRight,
  Atom,
  ChevronRight,
  Command,
  Search,
  Star,
} from "lucide-react"
import { cn } from "@/lib/utils"

function SparkleStarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 1.2L9.55 6.45L14.8 8L9.55 9.55L8 14.8L6.45 9.55L1.2 8L6.45 6.45L8 1.2Z" />
    </svg>
  )
}

function ChemistryGlyphIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5.5 11.2C6.8 8.1 9.5 6.8 12.6 6.8C15.5 6.8 17.8 8.3 18.6 10.6C19.1 11.9 18.1 12.8 16.9 12.4C15.6 11.9 14.4 10.9 12.5 10.9C10.5 10.9 8.7 12.1 7.6 13.7C6.6 15.1 4.6 13.4 5.5 11.2Z"
        fill="currentColor"
      />
      <path
        d="M10.4 13.8V17.4M13.5 13.2V17.4M16.4 14.2V17.4"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BotanicalFlowerIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="7.3"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="16.5"
        cy="10.6"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="14.8"
        cy="15.8"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="9.2"
        cy="15.8"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="7.5"
        cy="10.6"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" />
    </svg>
  )
}

const SUBJECTS = [
  {
    name: "বাংলা",
    detail: "ভাষা ও সাহিত্য",
    query: "বাংলা",
    tone: "bg-accent/70 text-primary group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15",
    renderIcon: () => (
      <span lang="bn" className="text-[21px] leading-none font-bold">
        ব
      </span>
    ),
  },
  {
    name: "English",
    detail: "Grammar & Usage",
    query: "English",
    tone: "bg-sky-100 text-sky-700 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300",
    renderIcon: () => (
      <span lang="en" className="text-[19px] leading-none font-bold">
        Aa
      </span>
    ),
  },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    query: "গাণিতিক",
    tone: "bg-success-subtle/75 text-success group-hover:bg-success group-hover:text-success-subtle dark:bg-emerald-500/15 dark:text-emerald-400",
    renderIcon: () => (
      <span lang="en" className="text-[22px] leading-none font-bold">
        Σ
      </span>
    ),
  },
  {
    name: "তথ্যপ্রযুক্তি",
    detail: "ICT ও কম্পিউটার",
    query: "আইসিটি",
    tone: "bg-warning-subtle/80 text-warning group-hover:bg-amber-600 group-hover:text-white dark:bg-amber-500/15 dark:text-amber-400",
    renderIcon: () => (
      <Command className="size-5.5" strokeWidth={2.1} aria-hidden="true" />
    ),
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    query: "পদার্থবিজ্ঞান",
    tone: "bg-accent/70 text-primary group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15",
    renderIcon: () => (
      <Atom className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    query: "রসায়ন",
    tone: "bg-sky-100 text-sky-700 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300",
    renderIcon: () => <ChemistryGlyphIcon className="size-6" />,
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    query: "জীববিজ্ঞান",
    tone: "bg-success-subtle/75 text-success group-hover:bg-success group-hover:text-success-subtle dark:bg-emerald-500/15 dark:text-emerald-400",
    renderIcon: () => <BotanicalFlowerIcon className="size-6" />,
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    query: "বাংলাদেশ",
    tone: "bg-warning-subtle/80 text-warning group-hover:bg-amber-600 group-hover:text-white dark:bg-amber-500/15 dark:text-amber-400",
    renderIcon: () => (
      <Star
        className="size-5.5 fill-current"
        strokeWidth={1.6}
        aria-hidden="true"
      />
    ),
  },
] as const

const QUICK_CHIPS = [
  { label: "বাংলা", query: "বাংলা" },
  { label: "English", query: "English" },
  { label: "গণিত", query: "গাণিতিক" },
  { label: "ICT", query: "আইসিটি" },
] as const

export function LandingSubjectDirectory() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.88fr_1.18fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground sm:py-2 sm:text-[13px]">
          <SparkleStarIcon className="size-3.5 shrink-0 text-primary" />
          <span>বিষয়ভিত্তিক অনুশীলন</span>
        </div>

        <h2
          id="subjects-title"
          className="font-display mt-5 text-[2.25rem] leading-[1.16] font-bold tracking-tight text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.15rem]"
        >
          <span>বিষয় বেছে নিন,</span>
          <br />
          <span className="font-extrabold text-primary">অনুশীলন শুরু করুন</span>
        </h2>

        <p className="mt-4 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base xl:text-[17px]">
          বাংলা থেকে বিজ্ঞান—আপনার প্রয়োজনের বিষয়টি খুঁজে প্রশ্ন সমাধান করুন এবং
          ব্যাখ্যা পড়ে নিজের প্রস্তুতি আরও শক্তিশালী করুন।
        </p>

        <form action="/quick-practice" className="mt-7 max-w-[29rem]">
          <label htmlFor="landing-subject" className="sr-only">
            কোন বিষয় অনুশীলন করবেন?
          </label>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 pl-4.5 shadow-sm transition-[border-color,box-shadow] duration-200 ease-out focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30 sm:p-2 sm:pl-5">
            <Search
              className="size-4.5 shrink-0 text-muted-foreground"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <input
              id="landing-subject"
              name="q"
              type="search"
              placeholder="বিষয়ের নাম লিখুন..."
              required
              className="h-11 min-w-0 flex-1 bg-transparent pr-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              aria-label="বিষয় খুঁজুন"
              className="group inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-xs transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 active:translate-y-0"
            >
              <span>খুঁজুন</span>
              <ArrowRight
                className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            দ্রুত শুরু:
          </span>
          {QUICK_CHIPS.map((chip) => (
            <Link
              key={chip.query}
              href={`/quick-practice?q=${encodeURIComponent(chip.query)}`}
              className="inline-flex min-h-8.5 items-center rounded-full bg-card px-3 py-1 text-xs font-medium text-foreground/85 ring-1 ring-border/60 transition-colors duration-200 ease-out hover:bg-accent hover:text-accent-foreground hover:ring-primary/30"
            >
              {chip.label}
            </Link>
          ))}
        </div>

        <div className="mt-5">
          <Link
            href="/quick-practice"
            className="group inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary transition-colors duration-200 ease-out hover:text-primary/80"
          >
            <span>সব বিষয় দেখুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {/* Right 2x4 grid of crisp floating subject cards */}
      <nav
        aria-label="অনুশীলনের বিষয়"
        className="grid gap-4 sm:grid-cols-2 xl:gap-5"
      >
        {SUBJECTS.map(({ name, detail, query, tone, renderIcon }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className="group flex min-h-19 items-center gap-4 rounded-2xl border border-border bg-card p-4.5 shadow-xs transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/45 hover:bg-card hover:shadow-md active:translate-y-0 sm:px-5 xl:px-5.5 xl:py-5"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-12.5 shrink-0 items-center justify-center rounded-2xl transition-colors duration-200 ease-out xl:size-13",
                tone
              )}
            >
              {renderIcon()}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-base leading-snug font-semibold text-balance text-foreground transition-colors duration-200 ease-out group-hover:text-primary xl:text-[17px]">
                {name}
              </h3>
              <p className="mt-0.5 truncate text-[13px] leading-snug text-pretty text-muted-foreground">
                {detail}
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
  )
}
