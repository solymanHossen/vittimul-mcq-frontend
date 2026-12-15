import Image from "next/image"
import Link from "next/link"
import { Anek_Bangla } from "next/font/google"
import {
  ArrowRight,
  ChartColumnIncreasing,
  CircleDot,
  ClipboardCheck,
  GraduationCap,
  Play,
} from "lucide-react"
import { cn } from "@/lib/utils"
import studentsLearning from "@/public/images/students-learning-premium.webp"

const heroDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

const FEATURE_CARDS = [
  {
    icon: GraduationCap,
    label: "অনলাইন কোর্স",
    href: "/study-materials",
  },
  {
    icon: ClipboardCheck,
    label: "প্র্যাকটিস টেস্ট",
    href: "/quick-practice",
  },
  {
    icon: ChartColumnIncreasing,
    label: "প্রস্তুতি ট্র্যাকিং",
    href: "/analytics",
  },
] as const

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate -mt-20 overflow-hidden bg-linear-to-br from-[#f6faff] via-[#ffffff] to-[#eef5ff] pt-20 dark:from-[#0f131a] dark:via-[#13161d] dark:to-[#111827]"
    >
      {/* Hidden responsive SVG clipPath for organic masked student photo */}
      <svg aria-hidden="true" className="pointer-events-none absolute size-0">
        <defs>
          <clipPath id="hero-blob-clip" clipPathUnits="objectBoundingBox">
            <path d="M 0.29,0.12 C 0.42,0.00 0.59,0.00 0.73,0.07 C 0.87,0.14 0.98,0.23 0.99,0.42 C 1.00,0.62 0.93,0.82 0.77,0.92 C 0.62,1.00 0.44,0.98 0.26,0.96 C 0.09,0.94 0.01,0.83 0.01,0.63 C 0.01,0.42 0.14,0.25 0.29,0.12 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Soft top-right ambient sky-blue cloud glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 -z-10 h-[32rem] w-[36rem] rounded-full bg-radial from-[#c7deff]/75 via-[#e1eeff]/40 to-transparent blur-2xl dark:from-primary/18 dark:via-primary/6"
      />

      {/* Soft flowing translucent silk waves along bottom edges */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 260"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 left-0 -z-10 h-44 w-full sm:h-56 lg:h-64 dark:opacity-15"
      >
        <path
          d="M0 100C180 210 420 245 720 205C1020 165 1260 65 1440 12V260H0V100Z"
          fill="url(#hero-wave-a)"
        />
        <path
          d="M0 180C260 250 560 245 860 215C1140 188 1310 148 1440 112V260H0V180Z"
          fill="url(#hero-wave-b)"
        />
        <defs>
          <linearGradient
            id="hero-wave-a"
            x1="0"
            y1="140"
            x2="1440"
            y2="140"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#d4e6ff" stopOpacity="0.82" />
            <stop offset="0.48" stopColor="#eef5ff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#cfe3ff" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient
            id="hero-wave-b"
            x1="0"
            y1="220"
            x2="1440"
            y2="220"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#c4dfff" stopOpacity="0.7" />
            <stop offset="0.52" stopColor="#f0f4f9" stopOpacity="0.95" />
            <stop offset="1" stopColor="#c0dcff" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 left-0 -z-10 h-10 bg-linear-to-b from-transparent to-background"
      />

      <div className="container mx-auto px-4 pt-8 pb-12 sm:px-6 sm:pt-10 sm:pb-16 lg:px-8 lg:pt-8 lg:pb-18">
        {/* Top 2-column hero row */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8 xl:gap-10">
          {/* Left editorial headline & CTAs */}
          <div className="min-w-0 lg:col-span-5">
            <h1
              id="hero-title"
              style={{ fontVariationSettings: '"wght" 800, "wdth" 102' }}
              className={cn(
                heroDisplay.className,
                "text-[2.2rem] leading-[1.2] font-extrabold tracking-[-0.015em] text-[#0b172a] min-[390px]:text-[2.5rem] sm:text-[3.25rem] lg:text-[2.65rem] xl:text-[3.45rem] 2xl:text-[3.95rem] dark:text-foreground"
              )}
            >
              <span className="relative inline-block sm:whitespace-nowrap">
                পরীক্ষার প্রস্তুতিতে
                {/* 3 crisp blue diagonal accent sparks */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 38 36"
                  fill="none"
                  className="pointer-events-none absolute -top-6 -right-5 size-8 text-[#1a6ce8] sm:-top-7 sm:-right-6 sm:size-9 dark:text-primary"
                >
                  <path
                    d="M8 21L13 5"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M17 25L29 14"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M21 31L33 27"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <br />
              <span>আরও </span>
              <span className="relative inline-block px-2">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-1 top-1.5 bottom-1 -z-10 rounded-[46%_54%_48%_52%/56%_44%_56%_44%] bg-[#dbeafe]/90 blur-[1px] dark:bg-primary/20"
                />
                <span className="bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] bg-clip-text text-transparent dark:from-[#60a5fa] dark:to-[#93c5fd]">
                  স্মার্ট
                </span>
              </span>
              <span> উপায়</span>
            </h1>

            <p className="mt-5 max-w-md text-base leading-relaxed font-normal text-[#4b5563] sm:text-[17.5px] dark:text-muted-foreground">
              কোর্স, প্র্যাকটিস ও মক টেস্ট—সব এক প্ল্যাটফর্মে।
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:gap-4">
              <Link
                href="/register"
                className="inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] px-6 text-[14.5px] font-semibold whitespace-nowrap text-white shadow-[0_10px_28px_rgba(11,99,229,0.36)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(11,99,229,0.46)] hover:brightness-105 sm:w-auto xl:h-13 xl:px-7 xl:text-[15px] dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
              >
                <Play className="size-4" strokeWidth={2} aria-hidden="true" />
                <span>এখনই শুরু করুন</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>

              <Link
                href="#live-demo"
                className="inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-card px-6 text-[14.5px] font-medium whitespace-nowrap text-[#0f172a] shadow-[0_6px_24px_rgba(15,23,42,0.07)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(15,23,42,0.11)] sm:w-auto xl:h-13 xl:px-7 xl:text-[15px] dark:text-foreground"
              >
                <CircleDot
                  className="size-4.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>ডেমো দেখুন</span>
              </Link>
            </div>
          </div>

          {/* Right organic blob-masked student visual */}
          <div className="relative min-w-0 lg:col-span-7">
            <div className="relative mx-auto max-w-[44rem]">
              {/* Soft frosted pale-blue organic shape peeking upper-left */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[6%] left-[1%] -z-10 h-[76%] w-[58%] -rotate-12 rounded-[58%_42%_48%_52%/52%_58%_42%_48%] bg-linear-to-br from-[#bdd8ff]/75 via-[#dbeafe]/55 to-transparent dark:from-primary/25 dark:via-primary/10"
              />

              {/* Masked photo with real drop-shadow (not clipped away by clip-path) */}
              <div className="drop-shadow-[0_22px_36px_rgba(11,87,208,0.14)] dark:drop-shadow-[0_24px_40px_rgba(0,0,0,0.45)]">
                <div
                  className="relative aspect-[1.42/1] w-full overflow-hidden bg-muted"
                  style={{ clipPath: "url(#hero-blob-clip)" }}
                >
                  <Image
                    src={studentsLearning}
                    alt="দুজন শিক্ষার্থী শান্ত পড়ার পরিবেশে বই, নোট ও ল্যাপটপ নিয়ে একসঙ্গে পরীক্ষার প্রস্তুতি নিচ্ছেন"
                    fill
                    sizes="(min-width: 1536px) 720px, (min-width: 1280px) 660px, (min-width: 1024px) 540px, (min-width: 640px) 600px, calc(100vw - 32px)"
                    preload
                    placeholder="blur"
                    className="object-cover object-[50%_22%]"
                  />
                </div>
              </div>

              {/* Delicate luminous orbit arc sweeping across lower rim */}
              <svg
                aria-hidden="true"
                viewBox="0 0 760 520"
                fill="none"
                className="pointer-events-none absolute -inset-x-4 top-[4%] h-[96%] w-[calc(100%+2rem)]"
              >
                <defs>
                  <linearGradient
                    id="hero-orbit-stroke"
                    x1="20"
                    y1="260"
                    x2="740"
                    y2="340"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0" stopColor="#ffffff" stopOpacity="0.92" />
                    <stop offset="0.18" stopColor="#93c5fd" stopOpacity="0.65" />
                    <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.08" />
                    <stop offset="0.82" stopColor="#ffffff" stopOpacity="0.95" />
                    <stop offset="1" stopColor="#60a5fa" stopOpacity="0.55" />
                  </linearGradient>
                  <linearGradient
                    id="hero-orbit-glow"
                    x1="460"
                    y1="380"
                    x2="740"
                    y2="300"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#3b82f6" stopOpacity="0" />
                    <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.85" />
                    <stop offset="1" stopColor="#60a5fa" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M28 292C6 226 104 196 196 226M542 440C662 406 756 346 738 294C726 260 668 242 590 238"
                  stroke="url(#hero-orbit-stroke)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M555 436C654 406 732 356 736 312"
                  stroke="url(#hero-orbit-glow)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity="0.45"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Bottom 3 clean floating feature cards */}
        <div className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-3 sm:gap-5 lg:mt-14 lg:gap-7">
          {FEATURE_CARDS.map(({ icon: Icon, label, href }) => (
            <Link
              key={label}
              href={href}
              className="group flex items-center gap-4 rounded-[22px] bg-card/95 px-6 py-4.5 shadow-[0_12px_36px_rgba(15,23,42,0.06),0_2px_8px_rgba(11,87,208,0.04)] backdrop-blur-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-[0_18px_44px_rgba(11,87,208,0.12)] sm:px-6 sm:py-5 dark:bg-card/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
            >
              <span className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-[#dcebff] to-[#eff6ff] text-[#0b57d0] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 dark:from-primary/20 dark:to-primary/10 dark:text-primary">
                <Icon className="size-6.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="text-[17px] font-semibold text-[#0b172a] sm:text-lg dark:text-foreground">
                {label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
