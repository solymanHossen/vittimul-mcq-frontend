import Link from "next/link"
import { Anek_Bangla } from "next/font/google"
import {
  ArrowRight,
  Atom,
  ChevronRight,
  Command,
  Search,
  Star,
} from "lucide-react"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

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
    tone: "bg-[#eaf2ff] text-[#1d6ef0] group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(29,110,240,0.45)] dark:bg-blue-500/15 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f3f8ff] via-[#ecf4ff] to-[#e2eeff] dark:from-[#1a273d] dark:via-[#172336] dark:to-[#152031]",
    renderIcon: () => (
      <span
        lang="bn"
        className="text-[21px] leading-none font-bold tracking-normal"
      >
        ব
      </span>
    ),
  },
  {
    name: "English",
    detail: "Grammar & Usage",
    query: "English",
    tone: "bg-[#f1ebff] text-[#7c3aed] group-hover:bg-[#7c3aed] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(124,58,237,0.42)] dark:bg-violet-500/15 dark:text-violet-400 dark:group-hover:bg-violet-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f8f5ff] via-[#f3eeff] to-[#ebe2ff] dark:from-[#261d3b] dark:via-[#211934] dark:to-[#1c162c]",
    renderIcon: () => (
      <span
        lang="en"
        className="text-[19px] leading-none font-bold tracking-tight"
      >
        Aa
      </span>
    ),
  },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    query: "গাণিতিক",
    tone: "bg-[#e6f9f1] text-[#059669] group-hover:bg-[#059669] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(5,150,105,0.42)] dark:bg-emerald-500/15 dark:text-emerald-400 dark:group-hover:bg-emerald-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f2fcf7] via-[#e9f9f1] to-[#ddf5e9] dark:from-[#152d26] dark:via-[#132822] dark:to-[#11221d]",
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
    tone: "bg-[#fef4e3] text-[#d97706] group-hover:bg-[#d97706] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(217,119,6,0.42)] dark:bg-amber-500/15 dark:text-amber-400 dark:group-hover:bg-amber-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#fffaf1] via-[#fef5e6] to-[#fdedd4] dark:from-[#302414] dark:via-[#291f12] dark:to-[#241b10]",
    renderIcon: () => (
      <Command className="size-5.5" strokeWidth={2.1} aria-hidden="true" />
    ),
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    query: "পদার্থবিজ্ঞান",
    tone: "bg-[#eaf2ff] text-[#2563eb] group-hover:bg-[#2563eb] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(37,99,235,0.42)] dark:bg-blue-500/15 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f3f8ff] via-[#ecf4ff] to-[#e2eeff] dark:from-[#1a273d] dark:via-[#172336] dark:to-[#152031]",
    renderIcon: () => (
      <Atom className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    query: "রসায়ন",
    tone: "bg-[#f1ebff] text-[#7c3aed] group-hover:bg-[#7c3aed] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(124,58,237,0.42)] dark:bg-violet-500/15 dark:text-violet-400 dark:group-hover:bg-violet-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f8f5ff] via-[#f3eeff] to-[#ebe2ff] dark:from-[#261d3b] dark:via-[#211934] dark:to-[#1c162c]",
    renderIcon: () => <ChemistryGlyphIcon className="size-6" />,
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    query: "জীববিজ্ঞান",
    tone: "bg-[#e6f9f1] text-[#059669] group-hover:bg-[#059669] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(5,150,105,0.42)] dark:bg-emerald-500/15 dark:text-emerald-400 dark:group-hover:bg-emerald-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#f2fcf7] via-[#e9f9f1] to-[#ddf5e9] dark:from-[#152d26] dark:via-[#132822] dark:to-[#11221d]",
    renderIcon: () => <BotanicalFlowerIcon className="size-6" />,
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    query: "বাংলাদেশ",
    tone: "bg-[#fef4e3] text-[#d97706] group-hover:bg-[#d97706] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(217,119,6,0.42)] dark:bg-amber-500/15 dark:text-amber-400 dark:group-hover:bg-amber-500 dark:group-hover:text-white",
    hoverTint:
      "from-[#fffaf1] via-[#fef5e6] to-[#fdedd4] dark:from-[#302414] dark:via-[#291f12] dark:to-[#241b10]",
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
    <div className="grid items-center gap-10 lg:grid-cols-[0.88fr_1.18fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column: eyebrow, dual-weight display headline, copy & floating pill search */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
          <SparkleStarIcon className="size-3.5 shrink-0" />
          <span>বিষয়ভিত্তিক অনুশীলন</span>
        </div>

        <h2
          id="subjects-title"
          style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
          className={cn(
            sectionDisplay.className,
            "mt-5 text-[2.3rem] leading-[1.16] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.55rem] xl:text-[3.2rem] dark:text-foreground"
          )}
        >
          <span>বিষয় বেছে নিন,</span>
          <br />
          <span
            style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
            className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
          >
            অনুশীলন শুরু করুন
          </span>
        </h2>

        <p className="mt-5 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] xl:text-[17px] dark:text-muted-foreground">
          বাংলা থেকে বিজ্ঞান—আপনার প্রয়োজনের বিষয়টি খুঁজে প্রশ্ন সমাধান করুন এবং ব্যাখ্যা
          পড়ে নিজের প্রস্তুতি আরও শক্তিশালী করুন।
        </p>

        {/* Integrated borderless floating pill search bar */}
        <form action="/quick-practice" className="mt-7 max-w-[29rem]">
          <label htmlFor="landing-subject" className="sr-only">
            কোন বিষয় অনুশীলন করবেন?
          </label>
          <div className="flex items-center gap-2 rounded-full bg-card p-1.5 pl-4.5 shadow-[0_14px_34px_-8px_rgba(37,99,235,0.12),0_4px_14px_-2px_rgba(15,23,42,0.05)] transition-shadow duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:shadow-[0_18px_40px_-8px_rgba(29,110,240,0.2),0_4px_14px_-2px_rgba(29,110,240,0.08)] sm:p-2 sm:pl-5 dark:shadow-[0_16px_38px_-6px_rgba(0,0,0,0.48),0_4px_12px_rgba(0,0,0,0.28)]">
            <Search
              className="size-4.5 shrink-0 text-[#64748b] dark:text-muted-foreground"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <input
              id="landing-subject"
              name="q"
              type="search"
              placeholder="বিষয়ের নাম লিখুন..."
              required
              className="h-10.5 min-w-0 flex-1 bg-transparent pr-2 text-[14.5px] text-[#0f172a] outline-none placeholder:text-[#64748b] sm:h-11 sm:text-[15px] dark:text-foreground dark:placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              aria-label="বিষয় খুঁজুন"
              className="group inline-flex h-10.5 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1d6ef0] px-5.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(29,110,240,0.44),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_12px_26px_-6px_rgba(21,92,212,0.5)] active:translate-y-0 active:scale-[0.985] sm:h-11 sm:px-6 sm:text-[14.5px] dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"
            >
              <span>খুঁজুন</span>
              <ArrowRight
                className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </form>

        <div className="mt-6">
          <Link
            href="/quick-practice"
            className="group inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[#1d6ef0] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#155cd4] dark:text-primary"
          >
            <span>সব বিষয় দেখুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {/* Right 2x4 grid of borderless floating subject cards */}
      <nav
        aria-label="অনুশীলনের বিষয়"
        className="grid gap-4 sm:grid-cols-2 xl:gap-5"
      >
        {SUBJECTS.map(
          ({ name, detail, query, tone, hoverTint, renderIcon }) => (
            <Link
              key={query}
              href={`/quick-practice?q=${encodeURIComponent(query)}`}
              className="group relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-card px-5 py-4.5 shadow-[0_12px_30px_-8px_rgba(37,99,235,0.1),0_3px_12px_-2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_22px_42px_-10px_rgba(29,110,240,0.18),0_8px_18px_-4px_rgba(15,23,42,0.06)] active:translate-y-0 active:scale-[0.99] sm:px-5.5 xl:px-6 xl:py-5 dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.26)] dark:hover:shadow-[0_22px_44px_-8px_rgba(0,0,0,0.6)]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 bg-linear-to-br opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100",
                  hoverTint
                )}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 flex size-13 shrink-0 items-center justify-center rounded-[16px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 xl:size-13.5",
                  tone
                )}
              >
                {renderIcon()}
              </span>
              <div className="relative z-10 min-w-0 flex-1">
                <h3 className="truncate text-[16.5px] leading-snug font-semibold tracking-[-0.01em] text-[#0f172a] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#155cd4] xl:text-[17.5px] dark:text-foreground dark:group-hover:text-primary">
                  {name}
                </h3>
                <p className="mt-0.5 truncate text-[13px] leading-snug font-normal text-[#64748b] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#3f587a] xl:text-[13.5px] dark:text-muted-foreground dark:group-hover:text-foreground/85">
                  {detail}
                </p>
              </div>
              <ChevronRight
                className="relative z-10 size-4.5 shrink-0 text-[#94a3b8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-hover:text-[#1d6ef0] motion-reduce:transform-none dark:text-muted-foreground dark:group-hover:text-primary"
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          )
        )}
      </nav>
    </div>
  )
}
