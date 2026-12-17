import Link from "next/link"
import { ArrowRight, Atom, Command, Star } from "lucide-react"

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
    renderIcon: () => (
      <Command className="size-5.5" strokeWidth={2.1} aria-hidden="true" />
    ),
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    query: "পদার্থবিজ্ঞান",
    renderIcon: () => (
      <Atom className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    query: "রসায়ন",
    renderIcon: () => <ChemistryGlyphIcon className="size-6" />,
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    query: "জীববিজ্ঞান",
    renderIcon: () => <BotanicalFlowerIcon className="size-6" />,
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    query: "বাংলাদেশ",
    renderIcon: () => (
      <Star
        className="size-5.5 fill-current"
        strokeWidth={1.6}
        aria-hidden="true"
      />
    ),
  },
] as const

export function LandingSubjectDirectory() {
  return (
    <div>
      <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary sm:text-sm">
            <SparkleStarIcon className="size-3.5 shrink-0" />
            <span>বিষয়ভিত্তিক অনুশীলন</span>
          </div>
          <h2
            id="subjects-title"
            className="mt-2 font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-[1.8rem]"
          >
            বিষয় বেছে নিন, অনুশীলন শুরু করুন
          </h2>
        </div>
        <Link
          href="/quick-practice"
          className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
        >
          <span>সব বিষয় দেখুন</span>
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>

      <nav
        aria-label="অনুশীলনের বিষয়"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 xl:grid-cols-8"
      >
        {SUBJECTS.map(({ name, detail, query, renderIcon }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className="group flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card px-2.5 py-3 text-center shadow-xs transition-[border-color,background-color,box-shadow] duration-200 hover:border-primary/40 hover:bg-card hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-32 sm:gap-2.5 sm:px-3"
          >
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground sm:size-11"
            >
              {renderIcon()}
            </span>
            <span className="min-w-0">
              <span
                lang={name === "English" ? "en" : "bn"}
                className="block text-sm leading-tight font-semibold text-foreground group-hover:text-primary sm:text-[15px]"
              >
                {name}
              </span>
              <span className="mt-1 block text-[11px] leading-snug text-muted-foreground sm:text-xs">
                {detail}
              </span>
            </span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
