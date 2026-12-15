import Link from "next/link"
import { Anek_Bangla } from "next/font/google"
import {
  ArrowRight,
  Atom,
  BookOpen,
  FlaskConical,
  GraduationCap,
  Monitor,
  Search,
  Sprout,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

function BangladeshMapIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M8.8 2.2c.7-.1 1.4.4 1.6 1 .2.5.1 1.1.5 1.4.5.4 1.3.1 1.9.4.6.3.7 1.1 1.2 1.5.6.5 1.5.2 2.2.5.8.3 1.4 1 1.2 1.8-.2.6-.9.9-1.2 1.4-.3.5-.1 1.2.1 1.8.2.7.1 1.5.5 2.1.5.7 1.5.9 1.9 1.7.4.8.2 1.8.1 2.7-.1.9.1 1.9-.4 2.6-.3.4-.9.7-1.3.4-.5-.3-.4-1.1-.6-1.7-.2-.7-.6-1.3-.9-2-.3-.5-.7-1.1-1.3-1.1-.7 0-1.1.8-1.8 1-.7.2-1.4-.3-2.1-.1-.7.2-1 1-1.7 1.1-.8.1-1.4-.6-1.7-1.3-.3-.6-.2-1.4-.5-2-.3-.7-1.1-1.1-1.1-1.9 0-.7.7-1.2.8-1.9.1-.8-.6-1.6-.4-2.4.2-.6.9-.9 1.1-1.5.2-.6-.2-1.3 0-1.9.2-.7 1-1.1 1.2-1.8.2-.7.1-1.7.9-1.9Z" />
    </svg>
  )
}

function OpenBookIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 132 124"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* 3 crisp blue diagonal burst sparks */}
      <path
        d="M68 25L73 8M80 30L94 16M87 38L102 32"
        stroke="#0b4fc7"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Tiny angled bookmark/pencil accent behind left page */}
      <g transform="rotate(-14 38 66)">
        <rect x="26" y="42" width="7" height="36" rx="2.5" fill="#93c5fd" />
        <rect x="26" y="42" width="7" height="8" rx="2" fill="#facc15" />
      </g>
      {/* Tilted open book */}
      <g transform="rotate(24 68 78)">
        {/* Blue outer cover */}
        <path
          d="M14 58C28 52 46 53 60 61C74 53 92 52 106 58L109 102C94 96 76 97 60 105C44 97 26 96 11 102L14 58Z"
          fill="#1565e8"
        />
        {/* Crisp left white page */}
        <path
          d="M19 52C32 47 47 48 60 56V98C47 91 32 90 17 95L19 52Z"
          fill="#ffffff"
          stroke="#dbeafe"
          strokeWidth="1.2"
        />
        {/* Crisp right white page */}
        <path
          d="M101 52C88 47 73 48 60 56V98C73 91 88 90 103 95L101 52Z"
          fill="#f8fbff"
          stroke="#dbeafe"
          strokeWidth="1.2"
        />
        {/* Subtle page lines */}
        <path
          d="M27 62C36 60 44 61 52 65M26 71C36 69 44 70 52 74M25 80C35 78 44 79 52 83"
          stroke="#bfdbfe"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M93 62C84 60 76 61 68 65M94 71C84 69 76 70 68 74M95 80C85 78 76 79 68 83"
          stroke="#bfdbfe"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Center spine crease */}
        <path d="M60 56V102" stroke="#93c5fd" strokeWidth="1.5" />
        {/* Small hanging blue ribbons */}
        <path
          d="M52 100L49 112L54 109L57 113L57 101"
          fill="#1d74f5"
        />
        <path
          d="M62 101L64 114L68 110L72 113L69 100"
          fill="#3b82f6"
        />
      </g>
    </svg>
  )
}

const SUBJECTS = [
  {
    name: "বাংলা",
    detail: "ভাষা ও সাহিত্য",
    query: "বাংলা",
    tone: "bg-[#e1edfb] text-[#0b57d0] dark:bg-blue-500/15 dark:text-blue-400",
    renderIcon: () => (
      <BookOpen className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "English",
    detail: "Grammar & usage",
    query: "English",
    tone: "bg-[#e1edfb] text-[#0b57d0] dark:bg-blue-500/15 dark:text-blue-400",
    renderIcon: () => (
      <span lang="en" className="text-[19px] font-bold tracking-tight">
        Aa
      </span>
    ),
  },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    query: "গাণিতিক",
    tone: "bg-[#fdf3dc] text-[#d97706] dark:bg-amber-500/15 dark:text-amber-400",
    renderIcon: () => (
      <span lang="en" className="text-[19px] font-bold tracking-tight">
        x<sup className="text-[11px]">2</sup>
      </span>
    ),
  },
  {
    name: "তথ্যপ্রযুক্তি",
    detail: "ICT ও কম্পিউটার",
    query: "আইসিটি",
    tone: "bg-[#eae4fe] text-[#6d28d9] dark:bg-violet-500/15 dark:text-violet-400",
    renderIcon: () => (
      <Monitor className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    query: "পদার্থবিজ্ঞান",
    tone: "bg-[#d6f8d9] text-[#15803d] dark:bg-emerald-500/15 dark:text-emerald-400",
    renderIcon: () => (
      <Atom className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    query: "রসায়ন",
    tone: "bg-[#d8f6f6] text-[#0891b2] dark:bg-cyan-500/15 dark:text-cyan-400",
    renderIcon: () => (
      <FlaskConical className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    query: "জীববিজ্ঞান",
    tone: "bg-[#dcfae0] text-[#16a34a] dark:bg-green-500/15 dark:text-green-400",
    renderIcon: () => (
      <Sprout className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    query: "বাংলাদেশ",
    tone: "bg-[#ffeed6] text-[#ea580c] dark:bg-orange-500/15 dark:text-orange-400",
    renderIcon: () => <BangladeshMapIcon className="size-6.5" />,
  },
] as const

export function LandingSubjectDirectory() {
  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-[0.92fr_1.42fr] xl:gap-7">
      {/* Left frosted glass card */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-[28px] bg-linear-to-br from-[#eef7ff] via-[#f5faff] to-[#dfeeff] p-6 shadow-[0_14px_40px_rgba(11,87,208,0.06),0_2px_10px_rgba(15,23,42,0.03)] ring-1 ring-white/95 sm:p-8 lg:p-9 dark:from-card dark:via-card dark:to-primary/[0.06] dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)] dark:ring-border/40">
        {/* Subtle bottom-right inner wave swoosh */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 120"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 bottom-0 h-24 w-[78%] dark:opacity-18"
        >
          <path
            d="M40 120C120 72 230 34 360 8V120H40Z"
            fill="#c7e2ff"
            opacity="0.65"
          />
          <path
            d="M120 120C200 84 285 60 360 44V120H120Z"
            fill="#b3d6ff"
            opacity="0.55"
          />
        </svg>

        {/* Top-right tilted open-book illustration */}
        <OpenBookIllustration className="pointer-events-none absolute top-4 right-3 hidden w-22 min-[420px]:block sm:top-5 sm:right-5 sm:w-26 lg:w-22 xl:w-29 dark:opacity-90" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#d4e8ff] to-[#e4f1ff] px-3.5 py-1.5 text-xs font-semibold text-[#0b57d0] sm:text-[13px] dark:from-primary/20 dark:to-primary/10 dark:text-primary">
            <GraduationCap
              className="size-4 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>বিষয়ভিত্তিক অনুশীলন</span>
          </div>

          <h2
            id="subjects-title"
            style={{ fontVariationSettings: '"wght" 800, "wdth" 96' }}
            className={cn(
              sectionDisplay.className,
              "mt-6 text-[2rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-[#07142b] sm:text-[2.45rem] lg:text-[2.15rem] xl:text-[2.65rem] dark:text-foreground"
            )}
          >
            বিষয় বেছে নিন,
            <br />
            <span className="bg-linear-to-b from-[#1a82ff] via-[#0661ee] to-[#004ad6] bg-clip-text text-transparent dark:from-[#93c5fd] dark:to-[#60a5fa]">
              প্রস্তুতি{" "}
            </span>
            <span className="relative inline-block">
              <span className="bg-linear-to-b from-[#1a82ff] via-[#0661ee] to-[#004ad6] bg-clip-text text-transparent dark:from-[#93c5fd] dark:to-[#60a5fa]">
                শুরু করুন
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 180 12"
                fill="none"
                preserveAspectRatio="none"
                className="pointer-events-none absolute right-0 -bottom-1.5 left-0 h-2.5 w-full"
              >
                <path
                  d="M4 9C52 2.5 124 2 176 7.5"
                  stroke="#0d65ed"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  className="dark:stroke-primary"
                />
              </svg>
            </span>
          </h2>

          <div className="mt-6 flex max-w-md items-stretch gap-3">
            <span
              aria-hidden="true"
              className="my-0.5 w-[3px] shrink-0 rounded-full bg-[#0d65ed] dark:bg-primary"
            />
            <p className="text-[14.5px] leading-[1.72] text-[#334155] sm:text-[15.5px] dark:text-muted-foreground">
              বাংলা থেকে বিজ্ঞান—প্রয়োজনের বিষয়টি খুঁজে প্রশ্ন সমাধান করুন।
              ব্যাখ্যা পড়ে নিজের বোঝাপড়া মিলিয়ে নিন।
            </p>
          </div>

          <form action="/quick-practice" className="mt-6 max-w-md">
            <label
              htmlFor="landing-subject"
              className="mb-2.5 block text-sm font-bold text-[#07142b] dark:text-foreground"
            >
              কোন বিষয় অনুশীলন করবেন?
            </label>
            <div className="flex items-center gap-2.5">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#64748b]"
                  aria-hidden="true"
                />
                <Input
                  id="landing-subject"
                  name="q"
                  placeholder="বিষয়ের নাম লিখুন"
                  required
                  className="h-11.5 w-full rounded-full border-0 bg-card pr-4 pl-10 text-sm shadow-[0_4px_14px_rgba(15,23,42,0.06)] ring-1 ring-white placeholder:text-[#64748b] focus-visible:ring-2 focus-visible:ring-primary/50 dark:ring-border/50"
                />
              </div>
              <Button
                type="submit"
                aria-label="বিষয় খুঁজুন"
                className="h-11.5 shrink-0 gap-1.5 rounded-full border-0 bg-linear-to-b from-[#1a7dff] via-[#065be6] to-[#0041c4] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_-3px_rgba(0,92,232,0.44),inset_0_1px_1px_rgba(255,255,255,0.38)] transition-all hover:-translate-y-0.5 hover:brightness-105 dark:from-primary dark:to-[#6ea0f7] dark:text-[#062e6f]"
              >
                <Search className="size-4" aria-hidden="true" />
                <span>খুঁজুন</span>
              </Button>
            </div>
          </form>
        </div>

        <div className="relative z-10 mt-6">
          <Link
            href="/quick-practice"
            className="group inline-flex items-center gap-1.5 text-sm font-bold text-[#0b57d0] transition-colors hover:text-[#0041c4] dark:text-primary"
          >
            <span>সব বিষয় দেখুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {/* Right 2x4 grid of floating white subject cards */}
      <nav
        aria-label="অনুশীলনের বিষয়"
        className="grid gap-4 sm:grid-cols-2 xl:gap-5"
      >
        {SUBJECTS.map(({ name, detail, query, tone, renderIcon }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className="group flex items-center gap-4 rounded-[22px] bg-card px-5 py-4.5 shadow-[0_10px_28px_rgba(11,87,208,0.06),0_2px_6px_rgba(15,23,42,0.03)] ring-1 ring-white/95 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(11,87,208,0.12)] sm:px-5.5 xl:px-6 dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] dark:ring-border/35"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-12.5 shrink-0 items-center justify-center rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 xl:size-13",
                tone
              )}
            >
              {renderIcon()}
            </span>
            <span
              aria-hidden="true"
              className="h-10 w-px shrink-0 bg-[#e2e8f2] dark:bg-border/60"
            />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[16px] leading-snug font-bold text-[#07142b] lg:text-[15.5px] xl:text-[17.5px] dark:text-foreground">
                {name}
              </h3>
              <p className="mt-0.5 truncate text-[13px] leading-snug text-[#475569] dark:text-muted-foreground">
                {detail}
              </p>
            </div>
            <ArrowRight
              className="size-4.5 shrink-0 text-[#0f172a] transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none dark:text-foreground/80"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </div>
  )
}
