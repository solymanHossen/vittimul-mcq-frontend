import Link from "next/link"
import { ArrowRight, CheckCircle2, ChevronRight } from "lucide-react"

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
        stroke="var(--card)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

const BANK_HIGHLIGHTS = [
  "ব্যাখ্যাসহ সমাধান",
  "বিগত সালের প্রশ্ন",
  "অধ্যায়ভিত্তিক ফিল্টার",
] as const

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
    <div>
      <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary sm:text-sm">
            <EyebrowDocIcon className="size-4 shrink-0" />
            <span>প্রস্তুতির লক্ষ্য</span>
          </div>
          <h2
            id="bank-title"
            className="mt-2 font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-[1.8rem]"
          >
            আপনার লক্ষ্য অনুযায়ী প্রস্তুতি নিন
          </h2>
          <p className="mt-2 max-w-2xl text-sm study-copy text-pretty text-muted-foreground">
            চাকরি, ভর্তি কিংবা ব্যাংক—আপনার পরীক্ষার প্রশ্ন ও ব্যাখ্যা এক জায়গায় অনুশীলন
            করুন।
          </p>
        </div>
        <Link
          href="/question-bank"
          className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
        >
          <span>পুরো প্রশ্নব্যাংক দেখুন</span>
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>

      <nav
        aria-label="পরীক্ষার প্রশ্নব্যাংক"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {QUESTION_BANKS.map(({ name, detail, query, label, renderIcon }) => (
          <Link
            key={query}
            href={`/question-bank?q=${encodeURIComponent(query)}`}
            className="group flex min-h-20 min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-xs transition-[border-color,background-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-sm sm:gap-3.5 sm:p-4"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
              {renderIcon()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-2">
                <span className="text-[11px] font-semibold text-primary">
                  {label}
                </span>
                <span
                  className="size-1 rounded-full bg-border"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-0.5 block text-sm leading-snug font-semibold text-foreground transition-colors group-hover:text-primary">
                {name}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-pretty text-muted-foreground">
                {detail}
              </span>
            </span>
            <ChevronRight
              className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {BANK_HIGHLIGHTS.map((item) => (
          <li
            key={item}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <CheckCircle2
              className="size-3.5 text-primary"
              aria-hidden="true"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
