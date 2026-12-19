"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, BookOpen, ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import studentsLearning from "@/public/images/vittimul-students-blue-hero.webp"
import registerReferenceImage from "@/public/images/auth-reference-register.webp"
import recoveryReferenceImage from "@/public/images/auth-reference-recovery.webp"
import verifyReferenceImage from "@/public/images/auth-reference-verify.webp"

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
        className="size-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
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
        className="grid min-h-svh bg-background text-foreground lg:grid-cols-2"
      >
        <aside
          className="relative hidden overflow-hidden bg-brand-navy lg:sticky lg:top-0 lg:block lg:h-svh"
          aria-label="Prepare with Vittimul MCQ"
        >
          <Image
            src={studentsLearning}
            alt="Two students studying together with books and notes"
            fill
            preload
            sizes="(min-width: 1024px) 50vw, 0px"
            className="object-cover object-[42%_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-brand-navy/90 via-brand-navy/5 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-10 text-brand-navy-foreground xl:p-12">
            <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
              Prepare with confidence.
            </h2>
            <p className="mt-3.5 text-xl leading-[1.75] text-brand-navy-foreground/90 xl:text-2xl">
              Practice today, succeed tomorrow.
            </p>
          </div>
        </aside>
        <main
          id="main-content"
          className="flex min-h-svh flex-col px-4 pb-6 sm:px-8 sm:pb-8 lg:px-12 lg:py-6 xl:px-14"
        >
          <header className="sticky top-0 z-30 -mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 backdrop-blur-md sm:-mx-8 sm:min-h-16 sm:px-8 lg:static lg:mx-0 lg:min-h-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
            <BackToHomeLink />
          </header>
          <div className="flex flex-1 items-center justify-center py-6 sm:py-8 lg:py-4">
            <div className="w-full max-w-[440px] sm:max-w-[480px]">
              {children}
            </div>
          </div>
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
