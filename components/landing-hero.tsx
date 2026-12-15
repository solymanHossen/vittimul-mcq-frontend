import Image from "next/image"
import { Noto_Serif_Bengali, Tiro_Bangla } from "next/font/google"
import {
  BookOpenCheck,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  Compass,
  Sparkles,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { HeroGoalExplorer } from "@/components/hero-goal-explorer"
import studentsLearning from "@/public/images/students-learning-premium.webp"

const heroSerif = Noto_Serif_Bengali({
  subsets: ["bengali"],
  weight: ["500", "600", "700"],
  display: "swap",
  adjustFontFallback: false,
})

const heroItalic = Tiro_Bangla({
  subsets: ["bengali"],
  weight: "400",
  style: "italic",
  display: "swap",
  adjustFontFallback: false,
})

const LEARNING_STEPS = [
  {
    icon: BookOpenCheck,
    step: "01",
    label: "বুঝে পড়ুন",
    en: "Study",
    tint: "to-primary/[0.06] hover:to-primary/[0.13]",
    iconHover:
      "group-hover:from-[#0b57d0] group-hover:to-[#3b82f6] group-hover:text-white",
  },
  {
    icon: Compass,
    step: "02",
    label: "চর্চা করুন",
    en: "Practice",
    tint: "to-[#4f46e5]/[0.06] hover:to-[#4f46e5]/[0.13]",
    iconHover:
      "group-hover:from-[#3b82f6] group-hover:to-[#4f46e5] group-hover:text-white",
  },
  {
    icon: ChartNoAxesCombined,
    step: "03",
    label: "অগ্রগতি দেখুন",
    en: "Analytics",
    tint: "to-brand-google-green/[0.07] hover:to-brand-google-green/[0.14]",
    iconHover:
      "group-hover:from-[#16a34a] group-hover:to-[#34a853] group-hover:text-white",
  },
] as const

const TRUST_HIGHLIGHTS = [
  "নিজের গতিতে শিখুন",
  "ব্যাখ্যাসহ সমাধান",
  "স্মার্ট রিভিশন",
] as const

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate -mt-20 overflow-hidden bg-linear-to-b from-card/70 via-background to-background pt-20"
    >
      {/* Atmospheric multi-stop aurora light field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-[-8%] -z-10 h-[34rem] w-[38rem] rounded-full bg-radial from-primary/[0.14] via-accent/45 to-transparent blur-2xl dark:from-primary/[0.12] dark:via-accent/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-16 left-[-10%] -z-10 h-[28rem] w-[32rem] rounded-full bg-radial from-[#4f46e5]/[0.08] via-primary/[0.04] to-transparent blur-2xl dark:from-[#6366f1]/[0.09]"
      />
      {/* Whisper-soft dot matrix fading softly at edges */}
      <div
        aria-hidden="true"
        className="hero-dot-grid pointer-events-none absolute inset-0 -z-10 opacity-75 dark:opacity-45"
      />

      <div className="container mx-auto px-4 pt-7 pb-14 sm:px-6 sm:pt-11 sm:pb-18 lg:px-8 lg:pt-14 lg:pb-22 xl:pt-16 xl:pb-24">
        <div className="grid items-center gap-11 md:grid-cols-12 md:gap-8 lg:gap-10 xl:gap-14">
          {/* Left editorial column */}
          <div className="min-w-0 md:col-span-6 lg:col-span-6">
            <div className="inline-flex max-w-full items-center gap-2.5 rounded-full bg-linear-to-r from-card/95 via-card/90 to-primary/[0.07] py-1.5 pr-4 pl-1.5 shadow-[0_4px_18px_rgba(11,87,208,0.08),0_1px_4px_rgba(15,23,42,0.04)] backdrop-blur-md">
              <span
                lang="en"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#4f46e5] px-2.5 py-1 text-[10px] font-semibold tracking-[0.06em] text-white uppercase shadow-xs dark:from-primary dark:via-[#8ab4f8] dark:to-[#c4b5fd] dark:text-[#062e6f]"
              >
                <Sparkles className="size-2.5" aria-hidden="true" />
                Smart Prep
              </span>
              <span className="truncate text-xs font-medium text-foreground/85 sm:text-[13px]">
                এক প্ল্যাটফর্মে শেখা ও প্রস্তুতি
              </span>
            </div>

            <h1
              id="hero-title"
              className={cn(
                heroSerif.className,
                "mt-6 text-[2.3rem] leading-[1.28] font-medium tracking-[-0.01em] text-foreground min-[390px]:text-[2.7rem] sm:text-[3.25rem] lg:text-[3.6rem] xl:text-[4.15rem]"
              )}
            >
              <span className="block">শিখুন নিজের মতো।</span>
              <span className="mt-1 block">
                এগিয়ে যান{" "}
                <span className="relative inline-block">
                  <span
                    className={cn(
                      heroItalic.className,
                      "inline-block bg-linear-to-r from-[#0b57d0] via-[#2563eb] to-[#4f46e5] bg-clip-text py-1 pr-2.5 pl-0.5 text-[1.08em] font-normal text-transparent dark:from-primary dark:via-[#93c5fd] dark:to-[#c4b5fd]"
                    )}
                  >
                    লক্ষ্যে।
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 210 14"
                    fill="none"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute right-1 bottom-0 left-0 h-2.5 w-[calc(100%-0.25rem)] sm:h-3"
                  >
                    <path
                      d="M3 10.5C52 3 136 1.5 207 8.5"
                      stroke="url(#hero-accent-stroke)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <defs>
                      <linearGradient
                        id="hero-accent-stroke"
                        x1="3"
                        y1="7"
                        x2="207"
                        y2="7"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="var(--primary)" stopOpacity="0.92" />
                        <stop
                          offset="0.55"
                          stopColor="#3b82f6"
                          stopOpacity="0.82"
                        />
                        <stop
                          offset="1"
                          stopColor="#818cf8"
                          stopOpacity="0.6"
                        />
                      </linearGradient>
                    </defs>
                  </svg>
                </span>
              </span>
            </h1>

            <p className="mt-5 max-w-[31rem] text-[15px] leading-[1.85] text-muted-foreground sm:text-[16.5px]">
              চাকরি, ভর্তি কিংবা নতুন কিছু শেখা—লক্ষ্য যেটিই হোক, শুরু হোক মজবুত
              ভিত্তি থেকে। পড়াশোনা, প্রশ্নব্যাংক, পরীক্ষা আর নিজের অগ্রগতি—সব
              একসঙ্গে ভিত্তিমূলে।
            </p>

            <HeroGoalExplorer />

            <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground sm:text-[13px]">
              {TRUST_HIGHLIGHTS.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary/18 to-[#4f46e5]/10 text-primary">
                    <Check
                      className="size-2.5"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right layered bento visual stage */}
          <div className="relative min-w-0 md:col-span-6 lg:col-span-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 -z-10 rounded-[40px] bg-linear-to-tr from-primary/[0.14] via-[#4f46e5]/[0.07] to-brand-google-green/[0.08] blur-2xl dark:from-primary/[0.1] dark:via-[#6366f1]/[0.06]"
            />

            <figure className="relative m-0 rounded-[32px] bg-linear-to-br from-card via-card to-primary/[0.065] p-3 shadow-[0_22px_60px_rgba(11,87,208,0.11),0_4px_18px_rgba(15,23,42,0.05)] sm:p-3.5 dark:shadow-[0_24px_64px_rgba(0,0,0,0.48)]">
              <div className="relative aspect-[5/4] overflow-hidden rounded-[24px] bg-muted lg:aspect-[1.06]">
                <Image
                  src={studentsLearning}
                  alt="একজন নারী ও একজন পুরুষ শিক্ষার্থী শান্ত পড়ার পরিবেশে বই, নোট ও ল্যাপটপ নিয়ে একসঙ্গে শিখছেন"
                  fill
                  sizes="(min-width: 1536px) 680px, (min-width: 1280px) 580px, (min-width: 1024px) 460px, (min-width: 768px) 360px, (min-width: 640px) 560px, calc(100vw - 48px)"
                  preload
                  placeholder="blur"
                  className="object-cover object-[50%_20%]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/28 via-transparent to-black/14"
                />

                {/* Top-left floating frosted live status chip */}
                <div
                  lang="en"
                  className="absolute top-3.5 left-3.5 inline-flex items-center gap-2 rounded-full bg-card/88 px-3 py-1.5 text-[11.5px] font-semibold tracking-tight text-foreground shadow-[0_6px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl sm:top-4 sm:left-4"
                >
                  <span className="relative flex size-2" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-google-green/75" />
                    <span className="relative inline-flex size-2 rounded-full bg-brand-google-green" />
                  </span>
                  <span>Live Exam Mode</span>
                </div>

                {/* Bottom-left floating glass product highlight card */}
                <div className="animate-hero-float absolute bottom-3.5 left-3.5 hidden items-center gap-2.5 rounded-2xl bg-card/90 py-2.5 pr-4 pl-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.16)] backdrop-blur-xl sm:bottom-4 sm:left-4 sm:flex">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-[#16a34a] to-[#34a853] text-white shadow-xs">
                    <CheckCircle2 className="size-4.5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-foreground">
                      ব্যাখ্যাসহ তাৎক্ষণিক যাচাই
                    </span>
                    <span
                      lang="en"
                      className="text-[10.5px] font-medium text-muted-foreground"
                    >
                      FSRS Smart Review · OMR Sync
                    </span>
                  </div>
                </div>
              </div>

              <figcaption className="mt-3">
                <ol
                  className="grid grid-cols-3 gap-2 sm:gap-2.5"
                  aria-label="শেখার তিন ধাপ"
                >
                  {LEARNING_STEPS.map(
                    ({ icon: Icon, step, label, en, tint, iconHover }) => (
                      <li
                        key={label}
                        className={cn(
                          "group flex flex-col gap-2.5 rounded-2xl bg-linear-to-br from-card via-card p-3 shadow-[0_2px_10px_rgba(15,23,42,0.035)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md sm:p-3.5",
                          tint
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex size-8 items-center justify-center rounded-xl bg-secondary/85 text-foreground/85 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-linear-to-br group-hover:shadow-xs",
                              iconHover
                            )}
                          >
                            <Icon
                              className="size-4"
                              strokeWidth={1.85}
                              aria-hidden="true"
                            />
                          </span>
                          <span
                            lang="en"
                            className="font-mono text-[11px] font-semibold text-muted-foreground/75 tabular-nums"
                            aria-hidden="true"
                          >
                            {step}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs leading-snug font-semibold text-foreground sm:text-[13.5px]">
                            {label}
                          </span>
                          <span
                            lang="en"
                            className="text-[10.5px] font-medium text-muted-foreground"
                          >
                            {en}
                          </span>
                        </div>
                      </li>
                    )
                  )}
                </ol>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
