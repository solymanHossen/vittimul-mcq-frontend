"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import {
  Award,
  BookOpen,
  ChevronLeft,
  Layers,
  Moon,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react"
import logoWordmark from "@/public/images/vittimul-logo.webp"
import studyDeskHero from "@/public/images/auth-study-desk.webp"

const TRACK_TAGS = ["BCS", "Bank", "NTRCA", "Primary"] as const

const PILLARS = {
  study: {
    title: "Subject Study",
    description: "Organized topic lessons",
    icon: BookOpen,
  },
  live: {
    title: "Live Model Tests",
    description: "Real-time exam hall",
    icon: Award,
  },
  bank: {
    title: "Question Bank",
    description: "Filtered MCQ practice",
    icon: Layers,
  },
  fsrs: {
    title: "FSRS Review",
    description: "Smart memory recall",
    icon: RotateCw,
  },
  free: {
    title: "Free Account",
    description: "Start practicing instantly",
    icon: Sparkles,
  },
  verified: {
    title: "Verified Access",
    description: "Protects your study progress",
    icon: ShieldCheck,
  },
  recovery: {
    title: "Secure Recovery",
    description: "Expiring one-time link",
    icon: ShieldCheck,
  },
  protected: {
    title: "Protected Account",
    description: "Encrypted session security",
    icon: ShieldCheck,
  },
} as const

type ShowcaseConfig = {
  line1: string
  line2: string
  subtitle: string
  backLabel: string
  backMobileLabel: string
  backHref: string
  pillars: readonly (typeof PILLARS)[keyof typeof PILLARS][]
}

function getRouteShowcase(pathname: string): ShowcaseConfig {
  if (pathname.includes("register")) {
    return {
      line1: "Start strong.",
      line2: "Stay consistent.",
      subtitle:
        "Create your free account for topic-wise lessons, live model tests, and personalized spaced review.",
      backLabel: "Back to Home",
      backMobileLabel: "Home",
      backHref: "/",
      pillars: [PILLARS.free, PILLARS.live, PILLARS.bank, PILLARS.fsrs],
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      line1: "One last step.",
      line2: "Ready to learn.",
      subtitle:
        "Confirm your email address once to unlock live exams, rankings, and personal progress tracking.",
      backLabel: "Back to Sign In",
      backMobileLabel: "Sign In",
      backHref: "/login",
      pillars: [PILLARS.verified, PILLARS.study, PILLARS.live, PILLARS.fsrs],
    }
  }
  if (pathname.includes("forgot-password")) {
    return {
      line1: "Never lose",
      line2: "your progress.",
      subtitle:
        "Reset your password securely and pick up your exam preparation right where you left off.",
      backLabel: "Back to Sign In",
      backMobileLabel: "Sign In",
      backHref: "/login",
      pillars: [PILLARS.recovery, PILLARS.study, PILLARS.live, PILLARS.fsrs],
    }
  }
  if (pathname.includes("reset-password")) {
    return {
      line1: "Stay secure.",
      line2: "Keep learning.",
      subtitle:
        "Create a strong new password to protect your account, scores, and full exam history.",
      backLabel: "Back to Sign In",
      backMobileLabel: "Sign In",
      backHref: "/login",
      pillars: [PILLARS.protected, PILLARS.study, PILLARS.live, PILLARS.fsrs],
    }
  }
  return {
    line1: "Study smarter.",
    line2: "Score higher.",
    subtitle:
      "Focused practice for BCS, Bank, NTRCA, and Primary exams with live tests and smart review.",
    backLabel: "Back to Home",
    backMobileLabel: "Home",
    backHref: "/",
    pillars: [PILLARS.study, PILLARS.live, PILLARS.bank, PILLARS.fsrs],
  }
}

function AuthThemeSegmentedToggle() {
  const { setTheme } = useTheme()

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#eef2f6] p-[3px] dark:bg-[#1a2536]"
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="Switch to light theme"
        className="inline-flex items-center gap-1.5 rounded-full bg-white py-1.5 pl-3 pr-[13px] text-[13px] leading-[1.15] font-bold text-[#0f172a] shadow-[0_1px_3px_rgba(15,23,42,0.07)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] dark:bg-transparent dark:font-semibold dark:text-[#8899ae] dark:shadow-none dark:hover:text-[#f1f5f9]"
      >
        <Sun
          aria-hidden="true"
          strokeWidth={2}
          className="size-[13.5px] shrink-0 text-[#006fbc] dark:text-[#8899ae]"
        />
        <span>Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="Switch to dark theme"
        className="inline-flex items-center gap-1.5 rounded-full bg-transparent py-1.5 pl-3 pr-[13px] text-[13px] leading-[1.15] font-semibold text-[#64748b] transition-colors duration-150 hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] dark:bg-[#121b29] dark:font-bold dark:text-[#f1f5f9] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
      >
        <Moon
          aria-hidden="true"
          strokeWidth={1.9}
          className="size-[13.5px] shrink-0 text-[#64748b] dark:text-[#7dc1ff]"
        />
        <span>Dark</span>
      </button>
    </div>
  )
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const showcase = getRouteShowcase(pathname)

  return (
    <div
      lang="en"
      className="grid min-h-svh bg-[#f8fafc] text-[#0f172a] lg:grid-cols-[668fr_772fr] dark:bg-[#0a101a] dark:text-[#f1f5f9]"
    >
      <aside
        className="relative hidden overflow-hidden border-r border-[#d2e2f3] bg-[linear-gradient(150deg,#f4f9ff_0%,#eaf3fe_55%,#dfecfc_100%)] lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:px-10 lg:py-9 xl:px-12 xl:pt-9 xl:pb-10 dark:border-[#20324d] dark:bg-[linear-gradient(150deg,#111d30_0%,#0d1726_55%,#091220_100%)]"
        aria-label="Vittimul MCQ study highlights"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[70px] left-[60px] h-[400px] w-[560px] rounded-full bg-white/55 blur-[110px] dark:bg-[#3da3ee]/10"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="Vittimul MCQ Home"
            className="inline-flex shrink-0 items-center transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#006fbc] dark:rounded-lg dark:bg-white/95 dark:px-2 dark:py-0.5"
          >
            <Image
              src={logoWordmark}
              alt="Vittimul MCQ"
              width={640}
              height={250}
              preload
              sizes="144px"
              className="h-12 w-auto object-contain mix-blend-multiply xl:h-[54px] dark:mix-blend-normal"
            />
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {TRACK_TAGS.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full border border-[#cfe0f2] bg-white/78 px-[11px] py-[5px] text-[12px] leading-[1.15] font-bold text-[#0d3b66] dark:border-[#273d5e] dark:bg-[#142238]/80 dark:text-[#93c5fd]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-10 rounded-[24px] border border-[#d3e3f4] bg-white/92 p-[7px] shadow-[0_20px_44px_-16px_rgba(11,63,114,0.10),0_4px_10px_rgba(11,63,114,0.04)] dark:border-[#233654] dark:bg-[#132033]/90 dark:shadow-[0_20px_44px_-16px_rgba(0,0,0,0.5)]">
          <div className="relative aspect-[558/304] w-full overflow-hidden rounded-[18px]">
            <Image
              src={studyDeskHero}
              alt="Minimalist sunlit study desk with stacked books, an open notebook, and a cobalt fountain pen"
              fill
              preload
              sizes="(min-width: 1280px) 560px, (min-width: 1024px) 44vw, 0px"
              className="object-cover object-center"
            />
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-3.5">
          <h2 className="font-display text-[clamp(2.5rem,3.75vw,3.375rem)] leading-[1.07] font-extrabold tracking-[-0.035em] text-[#0d1b2f] dark:text-[#f1f5f9]">
            {showcase.line1}
            <span className="block text-[#006fbc] dark:text-[#3da3ee]">
              {showcase.line2}
            </span>
          </h2>
          <p className="max-w-[548px] text-[16.5px] leading-[1.5] font-semibold text-[#42546a] xl:text-[17.5px] dark:text-[#a8b8cc]">
            {showcase.subtitle}
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-3">
          {showcase.pillars.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="flex items-center gap-3 rounded-[15px] border border-[#d3e3f4] bg-white/78 py-3.5 pl-3.5 pr-4 shadow-[0_4px_12px_-4px_rgba(11,63,114,0.04)] dark:border-[#233654] dark:bg-[#132033]/75 dark:shadow-none"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] border border-[#c9e1fa] bg-[#e6f2fe] text-[#006fbc] dark:border-[#27466e] dark:bg-[#162d4d] dark:text-[#7dc1ff]">
                <Icon
                  aria-hidden="true"
                  strokeWidth={1.8}
                  className="size-[19px]"
                />
              </span>
              <div className="min-w-0">
                <p className="text-[14.5px] leading-[1.2] font-extrabold text-[#0f172a] xl:text-[15.5px] dark:text-[#f1f5f9]">
                  {title}
                </p>
                <p className="mt-0.5 text-[12.5px] leading-[1.28] font-semibold text-[#4b5f74] xl:text-[13px] dark:text-[#9cb0c6]">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </aside>

      <main
        id="main-content"
        className="flex min-h-svh flex-col justify-between px-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8 lg:px-10 lg:py-8 xl:px-[52px]"
      >
        <header className="sticky top-0 z-30 -mx-4 flex min-h-16 items-center justify-between gap-3 border-b border-[#e2e8f0]/80 bg-[#f8fafc]/92 px-4 py-3 backdrop-blur-md sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:min-h-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none dark:border-[#243247]/80 dark:bg-[#0a101a]/92 lg:dark:bg-transparent">
          <Link
            href={showcase.backHref}
            aria-label={showcase.backLabel}
            className="group inline-flex min-h-[38px] shrink-0 items-center gap-[7px] rounded-full border border-[#e2e8f0] bg-white py-[9px] pl-[13px] pr-4 text-[14px] leading-[1.15] font-bold whitespace-nowrap text-[#0f172a] shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-[border-color,background-color,color,box-shadow,transform] duration-150 hover:border-[#cfe0f2] hover:bg-[#f4f9ff] hover:text-[#0067b2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] active:scale-[0.98] dark:border-[#2a3b54] dark:bg-[#121b29] dark:text-[#f1f5f9] dark:shadow-none dark:hover:border-[#3da3ee]/45 dark:hover:bg-[#162740] dark:hover:text-[#7dc1ff]"
          >
            <ChevronLeft
              aria-hidden="true"
              strokeWidth={2}
              className="size-[15px] shrink-0 text-[#475569] transition-[transform,color] duration-150 group-hover:-translate-x-0.5 group-hover:text-[#0067b2] dark:text-[#a8b8cc] dark:group-hover:text-[#7dc1ff]"
            />
            <span className="sm:hidden">{showcase.backMobileLabel}</span>
            <span className="hidden sm:inline">{showcase.backLabel}</span>
          </Link>
          <AuthThemeSegmentedToggle />
        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-5 sm:gap-5 sm:py-8 lg:py-4">
          <div className="flex w-full max-w-[512px] items-center justify-between gap-4 rounded-[18px] border border-[#d3e3f4] bg-[linear-gradient(150deg,#f4f9ff_0%,#e7f1fd_100%)] px-4 py-3 sm:px-5 sm:py-3.5 lg:hidden dark:border-[#233654] dark:bg-[linear-gradient(150deg,#111d30_0%,#0d1726_100%)]">
            <div className="min-w-0 flex-1">
              <Link
                href="/"
                className="inline-flex items-center dark:rounded-md dark:bg-white/95 dark:px-1.5 dark:py-0.5"
              >
                <Image
                  src={logoWordmark}
                  alt="Vittimul MCQ"
                  width={640}
                  height={250}
                  sizes="124px"
                  className="h-9 w-auto object-contain mix-blend-multiply sm:h-10 dark:mix-blend-normal"
                />
              </Link>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {TRACK_TAGS.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#cfe0f2] bg-white/80 px-2 py-0.5 text-[11px] font-bold text-[#0d3b66] dark:border-[#273d5e] dark:bg-[#142238]/80 dark:text-[#93c5fd]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="hidden shrink-0 rounded-[14px] border border-[#d3e3f4] bg-white/92 p-1 shadow-xs sm:block dark:border-[#233654] dark:bg-[#132033]/90">
              <div className="relative h-[64px] w-[112px] overflow-hidden rounded-[10px]">
                <Image
                  src={studyDeskHero}
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="112px"
                  className="object-cover object-center"
                />
              </div>
            </div>
          </div>

          <div className="w-full max-w-[512px]">{children}</div>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 pt-2 text-[13px] leading-[1.2] font-semibold text-[#64748b] sm:text-[13.5px] dark:text-[#8899ae]">
          <Link
            href="/privacy"
            className="underline-offset-4 transition-colors hover:text-[#0f172a] hover:underline dark:hover:text-[#f1f5f9]"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="underline-offset-4 transition-colors hover:text-[#0f172a] hover:underline dark:hover:text-[#f1f5f9]"
          >
            Terms
          </Link>
          <Link
            href="/refund-policy"
            className="underline-offset-4 transition-colors hover:text-[#0f172a] hover:underline dark:hover:text-[#f1f5f9]"
          >
            Refund Policy
          </Link>
        </footer>
      </main>
    </div>
  )
}
