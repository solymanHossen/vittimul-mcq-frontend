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
import studentsLearning from "@/public/images/students-learning-premium.webp"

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

const BLOB_VB =
  "M 290,50 C 390,0 550,0 710,38 C 830,69 940,119 960,244 C 970,369 920,500 790,575 C 680,625 530,600 380,600 C 240,600 140,625 60,600 C 0,569 0,500 10,406 C 30,306 90,213 180,138 C 220,100 250,75 290,50 Z"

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
      className="relative isolate -mt-18 overflow-hidden bg-linear-to-b from-[#f9fbff] via-[#ffffff] to-[#f4f8ff] pt-18 xl:-mt-20 xl:pt-20 dark:from-[#0f131a] dark:via-[#13161d] dark:to-[#111827]"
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
            <stop stopColor="#e3eefe" stopOpacity="0.85" />
            <stop offset="0.45" stopColor="#f0f6ff" stopOpacity="0.55" />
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
        className="pointer-events-none absolute -top-24 -right-24 -z-10 h-[36rem] w-[44rem] rounded-full bg-radial from-[#cce2ff]/80 via-[#e3efff]/45 to-transparent blur-2xl dark:from-primary/18 dark:via-primary/6"
      />

      {/* Bottom ambient mist + continuous sweeping sky-blue wave ribbon */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 240"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 left-0 -z-10 h-44 w-full sm:h-52 lg:h-60 dark:opacity-22"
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
            <stop stopColor="#dfecff" stopOpacity="0.88" />
            <stop offset="0.5" stopColor="#eff5ff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#d1e5ff" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient
            id="hero-wave-soft-ribbon"
            x1="0"
            y1="200"
            x2="1440"
            y2="170"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#a7d4fc" stopOpacity="0.9" />
            <stop offset="0.3" stopColor="#c7e2fe" stopOpacity="0.78" />
            <stop offset="0.65" stopColor="#b9dafe" stopOpacity="0.82" />
            <stop offset="1" stopColor="#6eb2fd" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient
            id="hero-wave-vivid-ribbon"
            x1="0"
            y1="230"
            x2="1440"
            y2="205"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#7bbafd" stopOpacity="0.85" />
            <stop offset="0.45" stopColor="#9ecbfc" stopOpacity="0.75" />
            <stop offset="0.8" stopColor="#5aa4fc" stopOpacity="0.9" />
            <stop offset="1" stopColor="#2685fe" />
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

      <div className="container mx-auto px-4 pt-5 pb-12 sm:px-6 sm:pt-7 sm:pb-14 lg:px-8 lg:pt-2 lg:pb-12 xl:pt-3 xl:pb-14">
        {/* Top 2-column hero composition */}
        <div className="grid items-center gap-8 lg:grid-cols-[1.02fr_1.18fr] lg:gap-4 xl:gap-6">
          {/* Left column: eyebrow pill, bold headline, left-bordered subtitle & CTAs */}
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#d7ecfd] to-[#e5f2fe] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.06em] text-[#0b57d0] uppercase sm:px-4 sm:text-[11.5px] dark:from-primary/20 dark:to-primary/10 dark:text-primary">
              <GraduationCap
                className="size-4 shrink-0"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Your Smarter Learning Journey</span>
            </div>

            <h1
              id="hero-title"
              className="mt-5 text-[2.2rem] leading-[1.12] font-bold tracking-[-0.03em] text-[#07142b] min-[390px]:text-[2.5rem] sm:text-[3.1rem] lg:text-[2.35rem] xl:text-[3.05rem] 2xl:text-[3.6rem] dark:text-foreground"
            >
              <span className="relative inline-block sm:whitespace-nowrap">
                <span>Learn </span>
                <span className="bg-linear-to-b from-[#1a82ff] via-[#0661ee] to-[#004ad6] bg-clip-text text-transparent dark:from-[#93c5fd] dark:to-[#60a5fa]">
                  Smarter.
                </span>
                {/* 3 crisp diagonal blue burst lines */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 36 36"
                  fill="none"
                  className="pointer-events-none absolute -top-5 -right-9 size-7 text-[#0a63ee] sm:-top-6 sm:-right-12 sm:size-8 xl:-top-7 xl:-right-14 xl:size-9 dark:text-primary"
                >
                  <path
                    d="M10 19L13 4"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18 23L29 12"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21 30L33 26"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <br />
              <span className="sm:whitespace-nowrap">
                <span>Prepare with </span>
                <span className="relative inline-block">
                  <span className="bg-linear-to-b from-[#1a82ff] via-[#0661ee] to-[#004ad6] bg-clip-text text-transparent dark:from-[#93c5fd] dark:to-[#60a5fa]">
                    Confidence.
                  </span>
                  {/* Sleek curved blue underline beneath Confidence. */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 12"
                    fill="none"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute right-0 -bottom-1.5 left-0 h-2.5 w-full sm:-bottom-2"
                  >
                    <path
                      d="M4 9C66 2.5 148 2 216 8.2"
                      stroke="#0d65ed"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                      className="dark:stroke-primary"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <div className="mt-6 flex max-w-[27rem] items-stretch gap-3.5 xl:mt-7">
              <span
                aria-hidden="true"
                className="my-0.5 w-[3.5px] shrink-0 rounded-full bg-linear-to-b from-[#1c68e2] to-[#0b57d0] dark:from-primary dark:to-primary/80"
              />
              <p className="text-[15px] leading-[1.68] font-normal text-[#334155] sm:text-[16px] lg:text-[15px] xl:text-[16.5px] dark:text-muted-foreground">
                Courses, mock exams, spaced review and speech recognition —
                everything you need to prepare with confidence.
              </p>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:mt-8 xl:gap-3.5">
              <Link
                href="/register"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-[#1f84ff] via-[#0a63ee] to-[#0048d8] px-5.5 text-[14px] font-semibold whitespace-nowrap text-white shadow-[0_12px_28px_-4px_rgba(0,95,235,0.48),0_4px_10px_rgba(0,95,235,0.22),inset_0_1px_1px_rgba(255,255,255,0.42)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-4px_rgba(0,95,235,0.58),inset_0_1px_1px_rgba(255,255,255,0.5)] hover:brightness-[1.03] active:translate-y-0 sm:w-auto xl:h-13 xl:px-7 xl:text-[15px] dark:from-primary dark:via-[#8ab4f8] dark:to-[#6ea0f7] dark:text-[#062e6f]"
              >
                <Play className="size-3.5 fill-current" aria-hidden="true" />
                <span>Start Learning Free</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>

              <Link
                href="#live-demo"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-card px-5.5 text-[14px] font-semibold whitespace-nowrap text-[#07142b] shadow-[0_8px_24px_rgba(15,23,42,0.06),0_2px_6px_rgba(15,23,42,0.03)] ring-1 ring-[#cfdcf0]/90 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(15,23,42,0.1)] active:translate-y-0 sm:w-auto xl:h-13 xl:px-7 xl:text-[15px] dark:text-foreground dark:ring-border/50"
              >
                <CirclePlay
                  className="size-4.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Explore Features</span>
              </Link>
            </div>
          </div>

          {/* Right column: white-bordered organic blob photo with upper-left & lower-right blue crescents */}
          <div className="relative min-w-0">
            <div className="relative mx-auto w-full max-w-[42rem] lg:mr-[-4%] lg:ml-auto lg:w-[104%] lg:max-w-none xl:mr-[-5%] xl:w-[105%]">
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
                    <stop stopColor="#e5f0ff" />
                    <stop offset="0.52" stopColor="#b9d6fc" />
                    <stop offset="1" stopColor="#8ebdf9" />
                  </linearGradient>
                  <linearGradient
                    id="hero-inner-crescent"
                    x1="10"
                    y1="350"
                    x2="205"
                    y2="82"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#5aa7ff" />
                    <stop offset="0.5" stopColor="#1d7eff" />
                    <stop offset="1" stopColor="#075be6" />
                  </linearGradient>
                  <linearGradient
                    id="hero-br-crescent"
                    x1="740"
                    y1="595"
                    x2="985"
                    y2="365"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#88c6ff" />
                    <stop offset="0.5" stopColor="#3c8efc" />
                    <stop offset="1" stopColor="#136cf2" />
                  </linearGradient>
                </defs>

                {/* Upper-left pale-blue outer crescent */}
                <path
                  d="M 10,344 C -10,144 90,12 290,19 C 340,19 350,50 280,100 C 140,194 50,281 10,344 Z"
                  fill="url(#hero-outer-lobe)"
                  className="dark:opacity-35"
                />
                {/* Upper-left vivid blue inner crescent */}
                <path
                  d="M 8,356 C 12,240 82,135 198,82 C 232,68 242,88 208,128 C 125,205 46,286 8,356 Z"
                  fill="url(#hero-inner-crescent)"
                  className="dark:opacity-65"
                />
                {/* Lower-right vivid blue crescent hugging beneath the laptop */}
                <path
                  d="M 970,350 C 986,472 912,568 796,608 C 756,620 718,616 742,588 C 845,546 930,462 970,350 Z"
                  fill="url(#hero-br-crescent)"
                  className="dark:opacity-60"
                />
                {/* Crisp white outer cutout frame */}
                <path
                  d={BLOB_VB}
                  fill="#ffffff"
                  stroke="#ffffff"
                  strokeWidth="13"
                  strokeLinejoin="round"
                  className="drop-shadow-[0_18px_32px_rgba(11,87,208,0.14)] dark:fill-[#1e1f20] dark:stroke-[#1e1f20] dark:drop-shadow-[0_22px_38px_rgba(0,0,0,0.5)]"
                />
              </svg>

              {/* Crisp masked student photo */}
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

        {/* Bottom 4 floating white feature cards */}
        <div className="mx-auto mt-8 grid max-w-[1180px] grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:mt-5 lg:grid-cols-4 xl:mt-7 xl:gap-5.5">
          {FEATURE_CARDS.map(
            ({ key, line1, line2, subtitle, href, renderIcon }) => (
              <Link
                key={key}
                href={href}
                className="group flex items-center gap-4 rounded-[24px] bg-card px-5 py-5 shadow-[0_10px_30px_rgba(11,87,208,0.06),0_2px_8px_rgba(15,23,42,0.03)] ring-1 ring-[#e6eef9] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(11,87,208,0.12)] xl:gap-4.5 xl:px-6 xl:py-5.5 dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)] dark:ring-border/40"
              >
                <span className="flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-linear-to-br from-[#e8f2ff] to-[#d6e7ff] text-[#0057e7] shadow-[inset_0_1px_1px_rgba(255,255,255,0.95)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 xl:size-15 dark:from-primary/20 dark:to-primary/10 dark:text-primary dark:shadow-none">
                  {renderIcon()}
                </span>
                <span className="min-w-0">
                  <span className="block text-[17px] leading-[1.2] font-medium tracking-[-0.015em] text-[#0f1f3d] xl:text-[18.5px] dark:text-foreground">
                    {line1}
                    <br />
                    {line2}
                  </span>
                  <span className="mt-2 block text-[12px] leading-snug font-normal text-[#64748b] xl:text-[12.5px] dark:text-muted-foreground">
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
