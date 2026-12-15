"use client"

import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, BookOpen } from "lucide-react"
import { ThemeToggle } from "@/components/theme-provider"
import authLoginImg from "@/public/images/auth-login.jpg"
import authRegisterImg from "@/public/images/auth-register.jpg"
import authSecurityImg from "@/public/images/auth-security.jpg"

interface AuthRouteArtwork {
  image: StaticImageData
  imageAlt: string
}

function getRouteArtwork(pathname: string): AuthRouteArtwork {
  if (
    pathname.includes("forgot-password") ||
    pathname.includes("reset-password")
  ) {
    return {
      image: authSecurityImg,
      imageAlt:
        "Stack of BCS Guide and Study Archive hardcover books topped with a frosted-glass shield and brushed-aluminum padlock",
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      image: authSecurityImg,
      imageAlt:
        "BCS Guide and Study Archive books protected by a frosted-glass security shield and padlock",
    }
  }
  if (pathname.includes("register")) {
    return {
      image: authRegisterImg,
      imageAlt:
        "Job and BCS exam preparation books, Question Bank and Model Test hardcovers beside a tablet showing an MCQ quiz",
    }
  }
  return {
    image: authLoginImg,
    imageAlt:
      "Bangladeshi aspirant studying at a sunlit desk with BCS Prep, Bank and Job, and MCQ Guide books beside a quiz tablet",
  }
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const artwork = getRouteArtwork(pathname)
  const year = 2026

  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-x-hidden bg-linear-to-b from-[#fcfdff] via-[#ffffff] to-[#f3f8ff] text-foreground dark:from-[#0f131a] dark:via-[#13161d] dark:to-[#111827]">
      {/* Soft luminous ambient sky-blue washes matching LandingHero */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -right-28 -z-10 h-[36rem] w-[42rem] rounded-full bg-radial from-[#dcecff]/60 via-[#eef6ff]/30 to-transparent blur-3xl dark:from-primary/14 dark:via-primary/5"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -left-28 -z-10 h-[34rem] w-[40rem] rounded-full bg-radial from-[#e2efff]/55 via-[#f0f7ff]/25 to-transparent blur-3xl dark:from-primary/10 dark:via-primary/4"
      />

      {/* Minimalist Top Bar matching Landing Navbar */}
      <header className="landing-container flex h-14 shrink-0 items-center justify-between gap-4 sm:h-16">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-full transition-opacity duration-200 hover:opacity-90"
          aria-label="ভিত্তিমূল MCQ হোম"
        >
          <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-[#1d6ef0] text-white shadow-[0_4px_12px_-2px_rgba(29,110,240,0.38),inset_0_1px_0_rgba(255,255,255,0.18)] dark:bg-primary dark:text-primary-foreground dark:shadow-none">
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
          <span className="text-[20px] font-bold tracking-[-0.03em] text-[#0f172a] dark:text-foreground">
            Vittimul
            <span className="text-[#1d6ef0] dark:text-primary">MCQ</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="group inline-flex h-9.5 items-center justify-center gap-1.5 rounded-full bg-card px-4 text-[13.5px] font-medium text-[#1e293b] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.12),0_2px_6px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#eef6ff] hover:text-[#155cd4] dark:text-foreground dark:shadow-none dark:hover:bg-secondary"
          >
            <ArrowLeft
              className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5 sm:size-4"
              aria-hidden="true"
            />
            <span>Home</span>
          </Link>

          <ThemeToggle
            className="size-9.5 rounded-full bg-card text-[#475569] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.12)] transition-all duration-200 hover:text-[#1d6ef0] dark:text-muted-foreground dark:shadow-none dark:hover:text-primary"
            iconClassName="size-4"
          />
        </div>
      </header>

      {/* Main Split Layout: Borderless Floating Artwork + Borderless Form Card */}
      <main className="landing-container flex flex-1 items-stretch py-2 sm:py-3">
        <div className="grid w-full flex-1 items-stretch gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 xl:gap-14">
          {/* Desktop Full-Bleed Borderless Artwork Card */}
          <div className="relative my-auto hidden h-full max-h-[760px] min-h-[520px] w-full overflow-hidden rounded-[28px] bg-[#edf4fc] shadow-[0_24px_54px_-14px_rgba(29,110,240,0.16),0_6px_18px_-4px_rgba(15,23,42,0.06)] lg:block dark:bg-card dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.55)]">
            <Image
              src={artwork.image}
              alt={artwork.imageAlt}
              fill
              preload
              fetchPriority="high"
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover object-center"
            />
          </div>

          {/* Right Form Column + Mobile Artwork Preview */}
          <div className="mx-auto flex w-full max-w-[520px] flex-col justify-center gap-4 lg:max-w-[560px]">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[22px] bg-[#edf4fc] shadow-[0_14px_34px_-10px_rgba(29,110,240,0.14)] lg:hidden dark:bg-card">
              <Image
                src={artwork.image}
                alt={artwork.imageAlt}
                fill
                sizes="(max-width: 640px) 100vw, 520px"
                className="object-cover object-center"
              />
            </div>

            <div className="rounded-[28px] bg-card p-6 shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-9 lg:p-10 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]">
              {children}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="landing-container flex shrink-0 flex-col items-center justify-between gap-2 py-3 text-xs text-[#64748b] sm:flex-row sm:py-3.5 dark:text-muted-foreground">
        <p lang="bn">© {year} ভিত্তিমূল MCQ</p>
        <div className="flex items-center gap-5">
          <Link
            href="/#categories"
            className="transition-colors hover:text-[#1d6ef0] dark:hover:text-primary"
          >
            Subjects
          </Link>
          <Link
            href="/question-bank"
            className="transition-colors hover:text-[#1d6ef0] dark:hover:text-primary"
          >
            Question Bank
          </Link>
          <Link
            href="/exams"
            className="transition-colors hover:text-[#1d6ef0] dark:hover:text-primary"
          >
            Live Exams
          </Link>
        </div>
      </footer>
    </div>
  )
}
