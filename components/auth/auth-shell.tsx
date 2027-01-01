"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronLeft,
  Layers,
  Moon,
  RotateCw,
  ShieldCheck,
  Sun,
} from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import logoWordmark from "@/public/images/vittimul-logo.webp"
import studyDeskHero from "@/public/images/auth-study-desk.webp"
import registerReferenceImage from "@/public/images/auth-reference-register.webp"
import recoveryReferenceImage from "@/public/images/auth-reference-recovery.webp"
import verifyReferenceImage from "@/public/images/auth-reference-verify.webp"

const LOGIN_TRACK_TAGS = ["BCS", "Bank", "NTRCA", "Primary"] as const

const LOGIN_STUDY_PILLARS = [
  {
    title: "Subject Study",
    description: "Organized topic lessons",
    icon: BookOpen,
  },
  {
    title: "Live Model Tests",
    description: "Real-time exam hall",
    icon: Award,
  },
  {
    title: "Question Bank",
    description: "Filtered MCQ practice",
    icon: Layers,
  },
  {
    title: "FSRS Review",
    description: "Smart memory recall",
    icon: RotateCw,
  },
] as const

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

function getRouteCopy(pathname: string) {
  if (pathname.includes("forgot-password")) {
    return {
      eyebrow: "Account recovery",
      icon: ShieldCheck,
      image: recoveryReferenceImage,
      imageAlt:
        "Student checking account recovery details on a phone in a library",
      heroTitle: "Never lose your progress.",
      heroDescription:
        "Recover your account quickly and pick up right where you left off.",
    }
  }
  if (pathname.includes("reset-password")) {
    return {
      eyebrow: "Security update",
      icon: ShieldCheck,
      image: recoveryReferenceImage,
      imageAlt:
        "Student checking account recovery details on a phone in a library",
      heroTitle: "Stay protected.",
      heroDescription:
        "Keep your preparation, mock tests, and progress secure.",
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      eyebrow: "One last step",
      icon: ShieldCheck,
      image: verifyReferenceImage,
      imageAlt: "Student studying with a notebook in a library",
      heroTitle: "Verify to begin.",
      heroDescription:
        "Your learning workspace is ready—confirm your email to get started.",
    }
  }
  if (pathname.includes("register")) {
    return {
      eyebrow: "A fresh chapter",
      icon: BookOpen,
      image: registerReferenceImage,
      imageAlt: "Student holding books in a library",
      heroTitle: "Prepare with confidence.",
      heroDescription: "Practice today, succeed tomorrow.",
    }
  }
  return {
    eyebrow: "Your learning hub",
    icon: BookOpen,
    image: registerReferenceImage,
    imageAlt: "Student holding books in a library",
    heroTitle: "Prepare with confidence.",
    heroDescription: "Practice today, succeed tomorrow.",
  }
}

function BackToHomeLink() {
  return (
    <Link
      href="/"
      aria-label="Back to Home"
      className="group inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-sm font-semibold whitespace-nowrap text-foreground/80 transition-colors duration-200 hover:bg-accent/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-2.5 sm:text-[15px]"
    >
      <ArrowLeft
        aria-hidden="true"
        className="size-4 shrink-0 transition-colors duration-150 ease-out"
      />
      <span className="sm:hidden">Home</span>
      <span className="hidden sm:inline">Back to Home</span>
    </Link>
  )
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const copy = getRouteCopy(pathname)
  const Icon = copy.icon

  if (pathname === "/login") {
    return (
      <div
        lang="en"
        className="grid min-h-svh bg-[#f8fafc] text-[#0f172a] lg:grid-cols-[668fr_772fr] dark:bg-[#0a101a] dark:text-[#f1f5f9]"
      >
        <aside
          className="relative hidden overflow-hidden border-r border-[#d2e2f3] bg-[linear-gradient(150deg,#f4f9ff_0%,#eaf3fe_55%,#dfecfc_100%)] lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:px-10 lg:py-9 xl:px-[48px] xl:pt-[36px] xl:pb-[40px] dark:border-[#20324d] dark:bg-[linear-gradient(150deg,#111d30_0%,#0d1726_55%,#091220_100%)]"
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
              {LOGIN_TRACK_TAGS.map((tag) => (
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

          <div className="relative z-10 flex flex-col gap-[14px]">
            <h2 className="font-display text-[clamp(2.5rem,3.75vw,3.375rem)] leading-[1.07] font-extrabold tracking-[-0.035em] text-[#0d1b2f] dark:text-[#f1f5f9]">
              Study smarter.
              <span className="block text-[#006fbc] dark:text-[#3da3ee]">
                Score higher.
              </span>
            </h2>
            <p className="max-w-[548px] text-[16.5px] leading-[1.5] font-semibold text-[#42546a] xl:text-[17.5px] dark:text-[#a8b8cc]">
              Structured lessons, live model tests, question banks, and smart
              spaced review built for focused daily preparation.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3">
            {LOGIN_STUDY_PILLARS.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="flex items-center gap-[13px] rounded-[15px] border border-[#d3e3f4] bg-white/78 py-[14px] pl-[14px] pr-4 shadow-[0_4px_12px_-4px_rgba(11,63,114,0.04)] dark:border-[#233654] dark:bg-[#132033]/75 dark:shadow-none"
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
              href="/"
              aria-label="Back to Home"
              className="group inline-flex min-h-[38px] shrink-0 items-center gap-[7px] rounded-full border border-[#e2e8f0] bg-white py-[9px] pl-[13px] pr-4 text-[14px] leading-[1.15] font-bold whitespace-nowrap text-[#0f172a] shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-[border-color,background-color,color,box-shadow,transform] duration-150 hover:border-[#cfe0f2] hover:bg-[#f4f9ff] hover:text-[#0067b2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] active:scale-[0.98] dark:border-[#2a3b54] dark:bg-[#121b29] dark:text-[#f1f5f9] dark:shadow-none dark:hover:border-[#3da3ee]/45 dark:hover:bg-[#162740] dark:hover:text-[#7dc1ff]"
            >
              <ChevronLeft
                aria-hidden="true"
                strokeWidth={2}
                className="size-[15px] shrink-0 text-[#475569] transition-[transform,color] duration-150 group-hover:-translate-x-0.5 group-hover:text-[#0067b2] dark:text-[#a8b8cc] dark:group-hover:text-[#7dc1ff]"
              />
              <span className="sm:hidden">Home</span>
              <span className="hidden sm:inline">Back to Home</span>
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
                  {LOGIN_TRACK_TAGS.map((tag) => (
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

  return (
    <div
      lang="en"
      className="grid min-h-svh bg-background text-foreground lg:grid-cols-2"
    >
      <aside
        className="relative hidden overflow-hidden bg-brand-navy lg:sticky lg:top-0 lg:block lg:h-svh"
        aria-label={copy.heroTitle}
      >
        <Image
          src={copy.image}
          alt={copy.imageAlt}
          fill
          preload
          sizes="(min-width: 1024px) 50vw, 0px"
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-brand-navy/95 via-brand-navy/5 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-10 text-brand-navy-foreground xl:p-12">
          <p className="mb-3 flex items-center gap-2 text-base font-bold text-brand-navy-foreground/85">
            <Icon aria-hidden="true" className="size-4.5" />
            {copy.eyebrow}
          </p>
          <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
            {copy.heroTitle}
          </h2>
          <p className="mt-3.5 max-w-lg text-xl leading-[1.75] text-brand-navy-foreground/90 xl:text-2xl">
            {copy.heroDescription}
          </p>
        </div>
      </aside>
      <main
        id="main-content"
        className="flex min-h-svh flex-col px-4 pb-6 sm:px-8 sm:pb-8 lg:px-12 lg:py-6 xl:px-14"
      >
        <header className="sticky top-0 z-30 -mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 backdrop-blur-md sm:-mx-8 sm:min-h-16 sm:px-8 lg:static lg:mx-0 lg:min-h-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
          <BackToHomeLink />
          <Link
            href="/"
            aria-label="Vittimul MCQ Home"
            className="inline-flex shrink-0 rounded-lg transition-opacity duration-200 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <BrandLogo size="sm" />
          </Link>
        </header>
        <div className="flex flex-1 items-center justify-center py-6 sm:py-8 lg:py-4">
          <div className="w-full max-w-[440px] sm:max-w-[500px] lg:max-w-[520px]">
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
