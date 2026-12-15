import Link from "next/link"
import { Anek_Bangla } from "next/font/google"
import { ArrowRight, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

function EyebrowDocIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2"
        width="11"
        height="12"
        rx="2"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.2 5.6H10.8M5.2 8.2H10.8M5.2 10.8H8.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BcsBadgeIcon({ className }: { className?: string }) {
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

function UniversityCrestIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="8.4"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <circle
        cx="8.8"
        cy="13.8"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <circle
        cx="15.2"
        cy="13.8"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <path
        d="M12 15.2V19.2"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MedicalCrossIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <rect x="9.5" y="4" width="5" height="16" rx="1.6" />
      <rect x="4" y="9.5" width="16" height="5" rx="1.6" />
    </svg>
  )
}

function BankLedgerIcon({ className }: { className?: string }) {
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

function DecorativeNotesArtwork({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 96"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Minimal soft-blue lined notepad */}
      <rect
        x="4"
        y="12"
        width="64"
        height="76"
        rx="6"
        stroke="currentColor"
        strokeWidth="4.2"
      />
      <path
        d="M16 30H56M16 44H56M16 58H56M16 72H44"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Minimal angled soft-blue pencil */}
      <g transform="rotate(42 134 46)">
        <rect
          x="122"
          y="10"
          width="24"
          height="54"
          rx="4"
          stroke="currentColor"
          strokeWidth="4.2"
        />
        <path
          d="M122 22H146M134 22V64"
          stroke="currentColor"
          strokeWidth="3.6"
        />
        <path
          d="M122 64L134 82L146 64"
          stroke="currentColor"
          strokeWidth="4.2"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

const QUESTION_BANKS = [
  {
    name: "BCS ও সরকারি চাকরি",
    detail: "সাধারণ জ্ঞান ও বিষয়ভিত্তিক প্রশ্ন",
    query: "BCS",
    label: "চাকরি",
    renderIcon: () => <BcsBadgeIcon className="size-5.5" />,
  },
  {
    name: "বিশ্ববিদ্যালয় ভর্তি",
    detail: "ইউনিট ও পরীক্ষাভিত্তিক প্রশ্নব্যাংক",
    query: "University",
    label: "ভর্তি",
    renderIcon: () => <UniversityCrestIcon className="size-6" />,
  },
  {
    name: "মেডিকেল ও ডেন্টাল",
    detail: "বিজ্ঞানভিত্তিক প্রস্তুতির প্রশ্ন",
    query: "Medical",
    label: "ভর্তি",
    renderIcon: () => <MedicalCrossIcon className="size-5.5" />,
  },
  {
    name: "ব্যাংক ও আর্থিক প্রতিষ্ঠান",
    detail: "ব্যাংক নিয়োগের প্রশ্নব্যাংক",
    query: "Bank",
    label: "চাকরি",
    renderIcon: () => <BankLedgerIcon className="size-5.5" />,
  },
] as const

export function LandingQuestionBank() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.88fr_1.18fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column: eyebrow, dual-weight display headline, copy, solid CTA & soft watermark */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
          <EyebrowDocIcon className="size-4 shrink-0" />
          <span>পরীক্ষাভিত্তিক প্রশ্নব্যাংক</span>
        </div>

        <h2
          id="bank-title"
          style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
          className={cn(
            sectionDisplay.className,
            "mt-5 text-[2.3rem] leading-[1.16] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.55rem] xl:text-[3.2rem] dark:text-foreground"
          )}
        >
          <span>প্রশ্নের ধরন বুঝুন,</span>
          <br />
          <span
            style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
            className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
          >
            প্রস্তুতি গুছিয়ে নিন
          </span>
        </h2>

        <p className="mt-5 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] xl:text-[17px] dark:text-muted-foreground">
          বিষয় শেখার পাশাপাশি পরীক্ষাভিত্তিক প্রশ্নের সঙ্গে পরিচিত হোন। প্রয়োজনের প্রশ্ন
          খুঁজুন এবং ব্যাখ্যা পড়ে সমাধানের যুক্তি বুঝুন।
        </p>

        <div className="mt-7">
          <Link
            href="/question-bank"
            className="group inline-flex h-12.5 items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-7 text-[15px] font-semibold tracking-[-0.01em] whitespace-nowrap text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),0_2px_6px_-1px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(21,92,212,0.5),0_4px_10px_-2px_rgba(15,23,42,0.1)] active:translate-y-0 active:scale-[0.985] xl:h-13.5 xl:px-8 xl:text-[15.5px] dark:bg-primary dark:text-primary-foreground dark:shadow-[0_10px_24px_-8px_rgba(168,199,250,0.28)] dark:hover:bg-[#b8d2fb]"
          >
            <span>পুরো প্রশ্নব্যাংক দেখুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Subtle minimalist notepad & pencil watermark balancing the left column */}
        <DecorativeNotesArtwork className="pointer-events-none mt-9 hidden w-40 text-[#b7d4fa]/85 lg:block xl:mt-11 xl:w-44 dark:text-primary/20" />
      </div>

      {/* Right borderless floating white card containing the 4 exam question banks */}
      <nav
        aria-label="পরীক্ষার প্রশ্নব্যাংক"
        className="rounded-[28px] bg-card p-3 shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-4 lg:p-5 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]"
      >
        <div className="divide-y divide-[#eef3fb] dark:divide-border/45">
          {QUESTION_BANKS.map(({ name, detail, query, label, renderIcon }) => (
            <div key={query} className="py-1.5 first:pt-0 last:pb-0">
              <Link
                href={`/question-bank?q=${encodeURIComponent(query)}`}
                className="group relative flex items-center gap-4 overflow-hidden rounded-[20px] px-3.5 py-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-4.5 sm:px-5 sm:py-5"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[20px] bg-linear-to-r from-[#f3f8ff] via-[#ecf4ff] to-[#e4f0ff]/85 opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 dark:from-[#1b293f] dark:via-[#182438] dark:to-[#152031]"
                />
                <span
                  aria-hidden="true"
                  className="relative z-10 flex size-13 shrink-0 items-center justify-center rounded-[16px] bg-[#eaf2ff] text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(29,110,240,0.45)] xl:size-13.5 dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground dark:group-hover:shadow-none"
                >
                  {renderIcon()}
                </span>
                <div className="relative z-10 min-w-0 flex-1">
                  <h3 className="truncate text-[16.5px] leading-snug font-semibold tracking-[-0.01em] text-[#0f172a] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#155cd4] sm:text-[17.5px] xl:text-[18.5px] dark:text-foreground dark:group-hover:text-primary">
                    {name}
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] leading-snug font-normal text-[#64748b] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#3f587a] sm:text-[13.5px] dark:text-muted-foreground dark:group-hover:text-foreground/85">
                    {detail}
                  </p>
                </div>
                <span className="relative z-10 hidden shrink-0 rounded-full bg-[#eef5ff] px-3.5 py-1 text-[12.5px] font-semibold text-[#1d6ef0] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:bg-[#dcebff] group-hover:text-[#155cd4] sm:inline-flex dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary/22">
                  {label}
                </span>
                <ChevronRight
                  className="relative z-10 size-4.5 shrink-0 text-[#94a3b8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-hover:text-[#1d6ef0] motion-reduce:transform-none dark:text-muted-foreground dark:group-hover:text-primary"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>
            </div>
          ))}
        </div>
      </nav>
    </div>
  )
}
