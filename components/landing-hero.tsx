import { Google_Sans_Flex } from "next/font/google"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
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
    href: "/study-materials",
    renderIcon: () => (
      <GraduationCap className="size-7" strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  {
    key: "exams",
    line1: "Mock",
    line2: "Exams",
    subtitle: "Practice to succeed",
    href: "/exams",
    renderIcon: () => (
      <ClipboardCheck
        className="size-7"
        strokeWidth={1.85}
        aria-hidden="true"
      />
    ),
  },
  {
    key: "review",
    line1: "Spaced",
    line2: "Review",
    subtitle: "Remember for longer",
    href: "/practice",
    renderIcon: () => (
      <Layers className="size-7" strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  {
    key: "speech",
    line1: "Speech",
    line2: "Recognition",
    subtitle: "Build speaking skills",
    href: "/ai-tutor",
    renderIcon: () => <SpeechMicIcon className="size-7" />,
  },
] as const

export function LandingHero() {
  return (
    <section
      lang="en"
      aria-labelledby="hero-title"
      className="relative isolate -mt-18 overflow-hidden bg-linear-to-b from-[#fcfdff] via-[#ffffff] to-[#f6faff] pt-18 xl:-mt-20 xl:pt-20 dark:from-[#0f131a] dark:via-[#13161d] dark:to-[#111827]"
    >
      {/* Hidden responsive objectBoundingBox clipPath for the white-framed organic blob */}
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

      {/* Soft pastel-blue arch sweeping down the left edge */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 720"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-[10%] left-0 -z-10 h-[90%] w-[44%] dark:opacity-12"
      >
        <defs>
          <linearGradient
            id="hero-left-arch"
            x1="0"
            y1="260"
            x2="520"
            y2="340"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#edf5ff" stopOpacity="0.68" />
            <stop offset="0.48" stopColor="#f5f9ff" stopOpacity="0.4" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 32C140 -14 300 12 405 130C500 232 545 460 510 720H0V32Z"
          fill="url(#hero-left-arch)"
        />
      </svg>

      {/* Soft luminous ice-blue wash behind top-right & photo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 -z-10 h-[36rem] w-[44rem] rounded-full bg-radial from-[#dcedff]/60 via-[#eef5ff]/35 to-transparent blur-2xl dark:from-primary/14 dark:via-primary/5"
      />

      {/* Bottom ambient mist + continuous sweeping sky-blue wave ribbon */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 240"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 left-0 -z-10 h-44 w-full sm:h-52 lg:h-68 xl:h-72 dark:opacity-22"
      >
        <defs>
          <linearGradient
            id="hero-wave-mist"
            x1="0"
            y1="140"
            x2="1440"
            y2="140"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#edf5ff" stopOpacity="0.72" />
            <stop offset="0.5" stopColor="#f6faff" stopOpacity="0.48" />
            <stop offset="1" stopColor="#e3f0ff" stopOpacity="0.76" />
          </linearGradient>
          <linearGradient
            id="hero-wave-soft-ribbon"
            x1="0"
            y1="200"
            x2="1440"
            y2="170"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#d4e9ff" stopOpacity="0.65" />
            <stop offset="0.32" stopColor="#e5f2ff" stopOpacity="0.52" />
            <stop offset="0.68" stopColor="#d8ebff" stopOpacity="0.6" />
            <stop offset="1" stopColor="#b5d8ff" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient
            id="hero-wave-vivid-ribbon"
            x1="0"
            y1="230"
            x2="1440"
            y2="205"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#b9dcff" stopOpacity="0.58" />
            <stop offset="0.45" stopColor="#d0e7ff" stopOpacity="0.48" />
            <stop offset="0.8" stopColor="#a3cfff" stopOpacity="0.66" />
            <stop offset="1" stopColor="#82beff" stopOpacity="0.78" />
          </linearGradient>
        </defs>

        <path
          d="M0 116C230 194 490 216 740 202C1020 186 1255 110 1440 22V240H0V116Z"
          fill="url(#hero-wave-mist)"
        />
        <path
          d="M0 168C130 202 250 226 390 218C545 210 660 224 830 226C1060 228 1280 200 1440 156V240H0V168Z"
          fill="url(#hero-wave-soft-ribbon)"
        />
        <path
          d="M0 198C165 232 340 236 530 228C740 220 960 232 1170 222C1285 216 1370 198 1440 176V240H0V198Z"
          fill="url(#hero-wave-vivid-ribbon)"
        />
      </svg>

      {/* Soft bottom feather so the wave melts seamlessly into the next section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-14 bg-linear-to-b from-transparent via-[#f2f8ff]/55 to-[#f2f8ff] dark:via-background/55 dark:to-background"
      />

      <div className="landing-container pt-8 pb-16 sm:pt-10 sm:pb-18 lg:pt-8 lg:pb-18 xl:pt-12 xl:pb-22">
        {/* Top 2-column hero composition */}
        <div className="grid items-center gap-10 lg:grid-cols-[1.18fr_0.98fr] lg:gap-6 xl:grid-cols-[1.2fr_1fr] xl:gap-8">
          {/* Left column: eyebrow pill, balanced display headline, subtitle & CTAs */}
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[11.5px] font-semibold tracking-[0.07em] text-[#1864d4] uppercase shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:px-4.5 sm:py-2 sm:text-[12px] xl:text-[12.5px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
              <GraduationCap
                className="size-4 shrink-0"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <span>Your Smarter Learning Journey</span>
            </div>

            <h1
              id="hero-title"
              style={{
                fontVariationSettings: '"wght" 600, "opsz" 96, "wdth" 98',
              }}
              className={cn(
                heroDisplay.className,
                "mt-6 text-[2.6rem] leading-[1.06] font-semibold tracking-[-0.035em] text-[#0f172a] min-[390px]:text-[2.95rem] min-[1400px]:text-[4.15rem] sm:text-[3.55rem] md:text-[4rem] lg:text-[2.95rem] xl:mt-7 xl:text-[3.65rem] 2xl:text-[4.25rem] dark:text-foreground"
              )}
            >
              <span className="relative inline-block sm:whitespace-nowrap">
                <span>Learn </span>
                <span
                  style={{
                    fontVariationSettings: '"wght" 760, "opsz" 96, "wdth" 98',
                  }}
                  className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
                >
                  Smarter.
                </span>
                {/* 3 crisp diagonal blue burst lines */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 36 36"
                  fill="none"
                  className="pointer-events-none absolute -top-4 -right-8 size-7 text-[#5daeff] sm:-top-5 sm:-right-10 sm:size-8 xl:-top-6 xl:-right-12 xl:size-10 dark:text-primary/85"
                >
                  <path
                    d="M10 19L13 4"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18 23L29 12"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21 30L33 26"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <br />
              <span className="sm:whitespace-nowrap">
                <span>Prepare with </span>
                <span className="relative inline-block">
                  <span
                    style={{
                      fontVariationSettings: '"wght" 760, "opsz" 96, "wdth" 98',
                    }}
                    className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
                  >
                    Confidence.
                  </span>
                  {/* Sleek curved blue underline beneath Confidence. */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 12"
                    fill="none"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute right-0 -bottom-1.5 left-0 h-2.5 w-full sm:-bottom-2 xl:h-3"
                  >
                    <defs>
                      <linearGradient
                        id="hero-underline-grad"
                        x1="4"
                        y1="6"
                        x2="216"
                        y2="6"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="#85c4ff" />
                        <stop offset="0.5" stopColor="#4298ff" />
                        <stop offset="1" stopColor="#7cc0ff" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M4 9C66 2.5 148 2 216 8.2"
                      stroke="url(#hero-underline-grad)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      className="dark:stroke-primary/85"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <div className="mt-7 flex max-w-[34rem] items-stretch gap-3.5 xl:mt-8 xl:max-w-[37rem]">
              <span
                aria-hidden="true"
                className="my-1 w-[3px] shrink-0 rounded-full bg-linear-to-b from-[#7cc0ff] via-[#3d92fa] to-[#93c5fd]/75 dark:from-primary dark:to-primary/60"
              />
              <p className="text-[16px] leading-[1.7] font-normal text-pretty text-[#475569] sm:text-[17px] lg:text-[16.5px] xl:text-[18.5px] dark:text-muted-foreground">
                Courses, mock exams, spaced review and speech recognition —
                everything you need to prepare with confidence.
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:mt-10 xl:gap-4">
              <Link
                href="/register"
                className="group inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-7 text-[15px] font-semibold tracking-[-0.01em] whitespace-nowrap text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),0_2px_6px_-1px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(21,92,212,0.5),0_4px_10px_-2px_rgba(15,23,42,0.1)] active:translate-y-0 active:scale-[0.985] sm:w-auto xl:h-14 xl:px-8.5 xl:text-[16px] dark:bg-primary dark:text-primary-foreground dark:shadow-[0_10px_24px_-8px_rgba(168,199,250,0.28)] dark:hover:bg-[#b8d2fb]"
              >
                <Play
                  className="size-3.5 fill-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
                  aria-hidden="true"
                />
                <span>Start Learning Free</span>
                <ArrowRight
                  className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="#live-demo"
                className="group inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-card px-7 text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap text-[#1e293b] shadow-[0_10px_26px_-6px_rgba(37,99,235,0.1),0_3px_10px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#f0f7ff] hover:text-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(29,110,240,0.16),0_4px_10px_-2px_rgba(15,23,42,0.06)] active:translate-y-0 active:scale-[0.985] sm:w-auto xl:h-14 xl:px-8.5 xl:text-[16px] dark:text-foreground dark:hover:bg-[#1e2d44] dark:hover:text-primary"
              >
                <CirclePlay
                  className="size-4.5 text-[#1d6ef0] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 dark:text-primary"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <span>Explore Features</span>
              </Link>
            </div>
          </div>

          {/* Right column: borderless organic blob photo with soft shade and blue crescents */}
          <div className="relative min-w-0">
            <div className="relative mx-auto w-full max-w-[42rem] lg:mr-[-3%] lg:ml-auto lg:w-[103%] lg:max-w-none xl:mr-[-3%] xl:w-[103%]">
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
                    <stop stopColor="#f0f7ff" />
                    <stop offset="0.52" stopColor="#d4e7ff" />
                    <stop offset="1" stopColor="#b4d5fe" />
                  </linearGradient>
                  <linearGradient
                    id="hero-inner-crescent"
                    x1="10"
                    y1="350"
                    x2="205"
                    y2="82"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#94ccff" />
                    <stop offset="0.5" stopColor="#63abff" />
                    <stop offset="1" stopColor="#3e8ff7" />
                  </linearGradient>
                  <linearGradient
                    id="hero-br-crescent"
                    x1="740"
                    y1="595"
                    x2="985"
                    y2="365"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#b8ddff" />
                    <stop offset="0.5" stopColor="#82beff" />
                    <stop offset="1" stopColor="#529df9" />
                  </linearGradient>
                </defs>

                {/* Upper-left pale-blue outer crescent */}
                <path
                  d="M 10,344 C -10,144 90,12 290,19 C 340,19 350,50 280,100 C 140,194 50,281 10,344 Z"
                  fill="url(#hero-outer-lobe)"
                  className="dark:opacity-30"
                />
                {/* Upper-left vivid blue inner crescent */}
                <path
                  d="M 8,356 C 12,240 82,135 198,82 C 232,68 242,88 208,128 C 125,205 46,286 8,356 Z"
                  fill="url(#hero-inner-crescent)"
                  className="dark:opacity-55"
                />
                {/* Lower-right vivid blue crescent hugging beneath the laptop */}
                <path
                  d="M 970,350 C 986,472 912,568 796,608 C 756,620 718,616 742,588 C 845,546 930,462 970,350 Z"
                  fill="url(#hero-br-crescent)"
                  className="dark:opacity-50"
                />
              </svg>

              {/* Borderless masked student photo with soft ambient shade */}
              <div className="[filter:drop-shadow(0_22px_38px_rgba(37,99,235,0.16))_drop-shadow(0_6px_14px_rgba(15,23,42,0.06))] dark:[filter:drop-shadow(0_24px_42px_rgba(0,0,0,0.52))]">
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
                    className="object-cover object-[50%_52%] brightness-[1.06] contrast-[1.04]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4 borderless floating feature cards */}
        <div className="mt-10 grid grid-cols-1 gap-4.5 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:mt-10 lg:grid-cols-4 xl:mt-14 xl:gap-6">
          {FEATURE_CARDS.map(
            ({ key, line1, line2, subtitle, href, renderIcon }) => (
              <Link
                key={key}
                href={href}
                className="group relative flex items-center gap-4 overflow-hidden rounded-[24px] bg-card px-5 py-5 shadow-[0_14px_34px_-8px_rgba(37,99,235,0.12),0_4px_14px_-2px_rgba(15,23,42,0.05)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[0_22px_44px_-10px_rgba(29,110,240,0.2),0_8px_18px_-4px_rgba(15,23,42,0.07)] active:translate-y-0 active:scale-[0.99] lg:gap-3.5 lg:px-4.5 xl:gap-4.5 xl:px-6 xl:py-5.5 dark:shadow-[0_16px_38px_-6px_rgba(0,0,0,0.48),0_4px_12px_rgba(0,0,0,0.28)] dark:hover:shadow-[0_22px_44px_-8px_rgba(0,0,0,0.6)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-linear-to-br from-[#f2f8ff] via-[#eaf3ff] to-[#deecff] opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 dark:from-[#1d2c42] dark:via-[#1a273b] dark:to-[#162235]"
                />
                <span className="relative z-10 flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-[#eef5ff] text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_10px_20px_-6px_rgba(29,110,240,0.45)] xl:size-15 dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground dark:group-hover:shadow-none">
                  {renderIcon()}
                </span>
                <span className="relative z-10 min-w-0">
                  <span
                    style={{
                      fontVariationSettings:
                        '"wght" 650, "opsz" 24, "wdth" 100',
                    }}
                    className={cn(
                      heroDisplay.className,
                      "block text-[18px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#0f172a] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#155cd4] xl:text-[19.5px] dark:text-foreground dark:group-hover:text-primary"
                    )}
                  >
                    {line1}
                    <br />
                    {line2}
                  </span>
                  <span className="mt-1.5 block text-[13px] leading-snug font-normal text-[#64748b] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#3f587a] xl:text-[13.5px] dark:text-muted-foreground dark:group-hover:text-foreground/85">
                    {subtitle}
                  </span>
                </span>
              </Link>
            )
          )}
        </div>
      </div>
    </section>
  )
}
