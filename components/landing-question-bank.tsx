import Link from "next/link"
import { ArrowRight, ChevronRight } from "lucide-react"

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
        <div className="inline-flex items-center gap-2 rounded-full bg-accent/70 px-4 py-1.5 text-xs font-semibold text-accent-foreground sm:py-2 sm:text-[13px] dark:bg-primary/15 dark:text-primary">
          <EyebrowDocIcon className="size-4 shrink-0" />
          <span>পরীক্ষাভিত্তিক প্রশ্নব্যাংক</span>
        </div>

        <h2
          id="bank-title"
          className="font-display mt-5 text-[2.25rem] leading-[1.2] font-semibold text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.1rem]"
        >
          <span>প্রশ্নের ধরন বুঝুন,</span>
          <br />
          <span className="font-bold text-primary">প্রস্তুতি গুছিয়ে নিন</span>
        </h2>

        <p className="mt-4 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base xl:text-[17px]">
          বিষয় শেখার পাশাপাশি পরীক্ষাভিত্তিক প্রশ্নের সঙ্গে পরিচিত হোন। প্রয়োজনের
          প্রশ্ন খুঁজুন এবং ব্যাখ্যা পড়ে সমাধানের যুক্তি বুঝুন।
        </p>

        <div className="mt-7">
          <Link
            href="/question-bank"
            className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-[15px] font-semibold whitespace-nowrap text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 hover:shadow-md active:translate-y-0 xl:h-13 xl:px-8"
          >
            <span>পুরো প্রশ্নব্যাংক দেখুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Subtle minimalist notepad & pencil watermark balancing the left column */}
        <DecorativeNotesArtwork className="pointer-events-none mt-9 hidden w-40 text-primary/20 lg:block xl:mt-11 xl:w-44" />
      </div>

      {/* Right floating white card containing the 4 exam question banks */}
      <nav
        aria-label="পরীক্ষার প্রশ্নব্যাংক"
        className="rounded-3xl bg-card p-3 shadow-sm ring-1 ring-border/50 sm:p-4 lg:p-5"
      >
        <div className="divide-y divide-border/50">
          {QUESTION_BANKS.map(({ name, detail, query, label, renderIcon }) => (
            <div key={query} className="py-1.5 first:pt-0 last:pb-0">
              <Link
                href={`/question-bank?q=${encodeURIComponent(query)}`}
                className="group flex items-center gap-4 rounded-2xl px-3.5 py-4 transition-colors duration-200 ease-out hover:bg-secondary/45 sm:gap-4.5 sm:px-5 sm:py-4.5"
              >
                <span
                  aria-hidden="true"
                  className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-accent/65 text-primary transition-colors duration-200 ease-out group-hover:bg-primary group-hover:text-primary-foreground xl:size-13.5 dark:bg-primary/15"
                >
                  {renderIcon()}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[16.5px] leading-snug font-semibold text-balance text-foreground transition-colors duration-200 ease-out group-hover:text-primary sm:text-[17.5px] xl:text-[18px]">
                    {name}
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] leading-snug text-pretty text-muted-foreground sm:text-[13.5px]">
                    {detail}
                  </p>
                </div>
                <span className="hidden shrink-0 rounded-full bg-accent/70 px-3.5 py-1 text-xs font-semibold text-accent-foreground sm:inline-flex dark:bg-primary/15 dark:text-primary">
                  {label}
                </span>
                <ChevronRight
                  className="size-4.5 shrink-0 text-muted-foreground/70 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transform-none"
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
