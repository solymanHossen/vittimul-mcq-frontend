import { Google_Sans_Flex } from "next/font/google"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  ChevronRight,
  CirclePlay,
  ClipboardCheck,
  GraduationCap,
  Layers,
  Play,
} from "lucide-react"
import { cn } from "@/lib/utils"
import studentsLearning from "@/public/images/students-learning-premium.webp"

const heroDisplay = Google_Sans_Flex({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

function SpeechMicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="6.5"
        y="4.5"
        width="6.5"
        height="11.5"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M3.5 12.8C3.5 16.3 6.3 19 9.75 19C13.2 19 16 16.3 16 12.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M9.75 19V23M6.75 23H12.75"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M19 11.5V16.5M22 9V19M24.8 12.5V15.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

const BLOB_NORM =
  "M 0.29,0.08 C 0.39,0.00 0.55,0.00 0.71,0.06 C 0.83,0.11 0.94,0.19 0.96,0.39 C 0.97,0.59 0.92,0.80 0.79,0.92 C 0.68,1.00 0.53,0.96 0.38,0.96 C 0.24,0.96 0.14,1.00 0.06,0.96 C 0.00,0.91 0.00,0.80 0.01,0.65 C 0.03,0.49 0.09,0.34 0.18,0.22 C 0.22,0.16 0.25,0.12 0.29,0.08 Z"

const FEATURE_CARDS = [
  {
    key: "courses",
    line1: "Online",
    line2: "Courses",
    subtitle: "Learn at your pace",
    tag: "Structured",
    href: "/study-materials",
    iconTone:
      "bg-accent text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15 dark:text-primary",
    renderIcon: () => (
      <GraduationCap className="size-6.5" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    key: "exams",
    line1: "Mock",
    line2: "Exams",
    subtitle: "Practice to succeed",
    tag: "Live Timer",
    href: "/exams",
    iconTone:
      "bg-sky-100 text-sky-700 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300",
    renderIcon: () => (
      <ClipboardCheck
        className="size-6.5"
        strokeWidth={1.9}
        aria-hidden="true"
      />
    ),
  },
  {
    key: "review",
    line1: "Spaced",
    line2: "Review",
    subtitle: "Remember for longer",
    tag: "FSRS",
    href: "/practice",
    iconTone:
      "bg-success-subtle text-success group-hover:bg-success group-hover:text-white dark:bg-emerald-500/20 dark:text-emerald-300",
    renderIcon: () => (
      <Layers className="size-6.5" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    key: "speech",
    line1: "Speech",
    line2: "Recognition",
    subtitle: "Build speaking skills",
    tag: "AI Tutor",
    href: "/ai-tutor",
    iconTone:
      "bg-warning-subtle text-warning group-hover:bg-amber-600 group-hover:text-white dark:bg-amber-500/20 dark:text-amber-300",
    renderIcon: () => <SpeechMicIcon className="size-6.5" />,
  },
] as const

const PROOF_METRICS = [
  "10,000+ Practice Questions",
  "Live Timed Mock Exams",
  "Instant Answer Explanations",
] as const

export function LandingHero() {
  return (
    <section
      lang="en"
      aria-labelledby="hero-title"
      className="relative isolate -mt-18 overflow-hidden bg-linear-to-b from-card via-card to-background pt-18 xl:-mt-20 xl:pt-20"
    >
      {/* Hidden responsive objectBoundingBox clipPath for the organic student cutout */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none absolute"
      >
        <defs>
          <clipPath id="hero-blob-clip" clipPathUnits="objectBoundingBox">
            <path d={BLOB_NORM} />
          </clipPath>
        </defs>
      </svg>

      {/* Subtle architectural dot-grid & top-right atmospheric glow */}
      <div
        aria-hidden="true"
        className="hero-dot-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[36rem] opacity-70 dark:opacity-45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 -z-10 h-[34rem] w-[42rem] rounded-full bg-radial from-accent/65 via-accent/25 to-transparent blur-2xl dark:from-primary/14 dark:via-primary/4"
      />

      <div className="landing-container pt-8 pb-14 sm:pt-10 sm:pb-16 lg:pt-8 lg:pb-18 xl:pt-12 xl:pb-20">
        {/* Top 2-column hero composition */}
        <div className="grid items-center gap-10 lg:grid-cols-[1.16fr_0.98fr] lg:gap-8 xl:gap-10">
          {/* Left column: eyebrow pill, balanced display headline, subtitle, CTAs & proof */}
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/90 px-4 py-1.5 text-xs font-semibold tracking-tight text-foreground sm:py-2">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-primary"
              />
              <span>Your Smarter Learning Journey</span>
            </div>

            <h1
              id="hero-title"
              style={{
                fontVariationSettings: '"wght" 720, "opsz" 96, "wdth" 98',
              }}
              className={cn(
                heroDisplay.className,
                "mt-6 text-[2.6rem] leading-[1.04] font-bold tracking-[-0.025em] text-balance text-foreground min-[390px]:text-[2.95rem] sm:text-[3.55rem] md:text-[4rem] lg:text-[3.1rem] xl:mt-7 xl:text-[3.85rem] 2xl:text-[4.35rem]"
              )}
            >
              <span className="relative inline-block sm:whitespace-nowrap">
                <span>Learn </span>
                <span className="font-extrabold text-primary">Smarter.</span>
                {/* 3 crisp diagonal accent burst lines */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 36 36"
                  fill="none"
                  className="pointer-events-none absolute -top-4 -right-8 size-7 text-primary/75 sm:-top-5 sm:-right-10 sm:size-8 xl:-top-6 xl:-right-12 xl:size-9"
                >
                  <path
                    d="M10 19L13 4"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18 23L29 12"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21 30L33 26"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <br />
              <span className="sm:whitespace-nowrap">
                <span>Prepare with </span>
                <span className="relative inline-block">
                  <span className="font-extrabold text-primary">
                    Confidence.
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 12"
                    fill="none"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute right-0 -bottom-1.5 left-0 h-2.5 w-full text-primary/80 sm:-bottom-2 xl:h-3"
                  >
                    <path
                      d="M4 9C66 2.5 148 2 216 8.2"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <div className="mt-6 flex max-w-[34rem] items-stretch gap-3.5 xl:mt-7 xl:max-w-[37rem]">
              <span
                aria-hidden="true"
                className="my-1 w-[3px] shrink-0 rounded-full bg-primary"
              />
              <p className="text-base leading-[1.68] font-medium text-pretty text-muted-foreground sm:text-[17.5px] xl:text-[18.5px]">
                Courses, mock exams, spaced review and speech recognition —
                everything you need to prepare with confidence.
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:mt-9 xl:gap-4">
              <Link
                href="/register"
                className="group inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 text-[15px] font-semibold whitespace-nowrap text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 hover:shadow-md active:translate-y-0 sm:w-auto xl:h-13.5 xl:px-8 xl:text-base"
              >
                <Play className="size-3.5 fill-current" aria-hidden="true" />
                <span>Start Learning Free</span>
                <ArrowRight
                  className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="#live-demo"
                className="group inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-card px-7 text-[15px] font-medium whitespace-nowrap text-foreground shadow-xs ring-1 ring-border/70 transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-secondary/70 hover:shadow-sm active:translate-y-0 sm:w-auto xl:h-13.5 xl:px-8 xl:text-base"
              >
                <CirclePlay
                  className="size-4.5 text-primary"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <span>Explore Features</span>
              </Link>
            </div>

            <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground tabular-nums sm:text-[13px]">
              {PROOF_METRICS.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check
                    className="size-3.5 shrink-0 text-primary"
                    strokeWidth={2.4}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right column: borderless organic blob photo with clean layered crescents */}
          <div className="relative min-w-0">
            <div className="relative mx-auto w-full max-w-[42rem] lg:mr-[-2%] lg:ml-auto lg:w-[102%] lg:max-w-none">
              <svg
                aria-hidden="true"
                viewBox="0 0 1000 625"
                fill="none"
                className="pointer-events-none absolute inset-0 -z-10 size-full overflow-visible"
              >
                <defs>
                  <linearGradient
                    id="hero-outer-lobe"
                    x1="15"
                    y1="330"
                    x2="280"
                    y2="30"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="var(--background)" stopOpacity="0.9" />
                    <stop offset="0.52" stopColor="var(--accent)" stopOpacity="0.85" />
                    <stop offset="1" stopColor="var(--primary)" stopOpacity="0.32" />
                  </linearGradient>
                  <linearGradient
                    id="hero-inner-crescent"
                    x1="10"
                    y1="350"
                    x2="205"
                    y2="82"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="var(--accent)" stopOpacity="0.9" />
                    <stop offset="0.5" stopColor="var(--primary)" stopOpacity="0.48" />
                    <stop offset="1" stopColor="var(--primary)" stopOpacity="0.72" />
                  </linearGradient>
                  <linearGradient
                    id="hero-br-crescent"
                    x1="740"
                    y1="595"
                    x2="985"
                    y2="365"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="var(--accent)" stopOpacity="0.85" />
                    <stop offset="0.5" stopColor="var(--primary)" stopOpacity="0.4" />
                    <stop offset="1" stopColor="var(--primary)" stopOpacity="0.68" />
                  </linearGradient>
                </defs>

                <path
                  d="M 10,344 C -10,144 90,12 290,19 C 340,19 350,50 280,100 C 140,194 50,281 10,344 Z"
                  fill="url(#hero-outer-lobe)"
                />
                <path
                  d="M 8,356 C 12,240 82,135 198,82 C 232,68 242,88 208,128 C 125,205 46,286 8,356 Z"
                  fill="url(#hero-inner-crescent)"
                />
                <path
                  d="M 970,350 C 986,472 912,568 796,608 C 756,620 718,616 742,588 C 845,546 930,462 970,350 Z"
                  fill="url(#hero-br-crescent)"
                />
              </svg>

              <div className="drop-shadow-xl">
                <div
                  className="relative aspect-[1.6/1] w-full overflow-hidden bg-muted"
                  style={{ clipPath: "url(#hero-blob-clip)" }}
                >
                  <Image
                    src={studentsLearning}
                    alt="Two students studying together with notebooks, textbooks, and a laptop in a bright room"
                    fill
                    sizes="(min-width: 1536px) 840px, (min-width: 1280px) 740px, (min-width: 1024px) 580px, (min-width: 640px) 620px, calc(100vw - 32px)"
                    preload
                    placeholder="blur"
                    className="object-cover object-[50%_52%]"
                  />
                </div>
              </div>

              {/* Clean non-intrusive status badges anchored at frame edges */}
              <div className="pointer-events-none absolute top-3 right-2 hidden items-center gap-2 rounded-full bg-card/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-md ring-1 ring-border/60 backdrop-blur-md sm:inline-flex">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-emerald-500"
                />
                <span>Live Model Tests</span>
              </div>

              <div className="pointer-events-none absolute bottom-2 left-2 hidden items-center gap-2.5 rounded-2xl bg-card/95 px-3.5 py-2.5 shadow-md ring-1 ring-border/60 backdrop-blur-md sm:flex">
                <span className="flex size-8 items-center justify-center rounded-xl bg-accent/80 text-primary dark:bg-primary/15">
                  <Layers className="size-4" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-foreground">
                    FSRS Spaced Review
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                    Instant explanations
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4 crisp Bento feature cards */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:mt-10 lg:grid-cols-4 xl:mt-14">
          {FEATURE_CARDS.map(
            ({
              key,
              line1,
              line2,
              subtitle,
              tag,
              href,
              iconTone,
              renderIcon,
            }) => (
              <Link
                key={key}
                href={href}
                className="group flex items-center gap-3.5 rounded-3xl border border-border bg-card p-5 shadow-xs transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md active:translate-y-0 xl:p-5.5"
              >
                <span
                  className={cn(
                    "flex size-13 shrink-0 items-center justify-center rounded-2xl transition-colors duration-200 ease-out xl:size-14",
                    iconTone
                  )}
                >
                  {renderIcon()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-secondary-foreground uppercase">
                    {tag}
                  </span>
                  <span
                    className={cn(
                      heroDisplay.className,
                      "mt-1 block text-[17.5px] leading-[1.15] font-bold text-foreground transition-colors duration-200 ease-out group-hover:text-primary xl:text-[18.5px]"
                    )}
                  >
                    {line1} {line2}
                  </span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-pretty text-muted-foreground">
                    {subtitle}
                  </span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </Link>
            )
          )}
        </div>
      </div>
    </section>
  )
}
