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

function BackToHomeButton() {
  return (
    <div lang="en" className="w-full">
      <Link
        href="/"
        className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-border/80 bg-background/95 px-4 py-2 text-sm font-bold text-foreground/80 shadow-2xs transition-all duration-200 hover:border-primary/40 hover:bg-accent/70 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 sm:text-[15px]"
      >
        <ArrowLeft
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
        />
        <span>Back to Home</span>
      </Link>
    </div>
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
        className="grid min-h-svh bg-background text-foreground md:grid-cols-2"
      >
        <aside
          className="relative hidden overflow-hidden md:sticky md:top-0 md:block md:h-svh"
          aria-label="Prepare with Vittimul MCQ"
        >
          <Image
            src={studentsLearning}
            alt="Two students studying together with books and notes"
            fill
            preload
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover object-[42%_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-brand-navy/90 via-brand-navy/5 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white sm:p-10 lg:p-12">
            <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
              Prepare with confidence.
            </h2>
            <p className="mt-3.5 text-lg leading-[1.75] text-white/90 sm:text-xl lg:text-2xl">
              Practice today, succeed tomorrow.
            </p>
          </div>
        </aside>
        <main
          id="main-content"
          className="flex min-h-svh flex-col px-5 py-4 sm:px-10 sm:py-5 lg:px-14"
        >
          <BackToHomeButton />
          <div className="flex flex-1 items-center justify-center py-3 sm:py-4">
            <div className="w-full max-w-[500px]">{children}</div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div
      lang="en"
      className="grid min-h-svh bg-background text-foreground md:grid-cols-2"
    >
      <aside
        className="relative min-h-[240px] overflow-hidden bg-brand-navy sm:min-h-[300px] md:sticky md:top-0 md:h-svh md:min-h-0"
        aria-label={copy.heroTitle}
      >
        <Image
          src={copy.image}
          alt={copy.imageAlt}
          fill
          preload
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-brand-navy/95 via-brand-navy/5 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-10 lg:p-12">
          <p className="mb-3 flex items-center gap-2 text-sm font-bold text-white/85 sm:text-base">
            <Icon aria-hidden="true" className="size-4.5" />
            {copy.eyebrow}
          </p>
          <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
            {copy.heroTitle}
          </h2>
          <p className="mt-3.5 max-w-lg text-lg leading-[1.75] text-white/90 sm:text-xl lg:text-2xl">
            {copy.heroDescription}
          </p>
        </div>
      </aside>
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-240px)] flex-col px-5 py-4 sm:min-h-[calc(100svh-300px)] sm:px-10 sm:py-5 md:min-h-svh md:px-10 lg:px-14"
      >
        <BackToHomeButton />
        <div className="flex flex-1 items-center justify-center py-3 sm:py-4">
          <div className="w-full max-w-[540px]">
            <div className="mb-4 flex justify-center sm:mb-5">
              <Link
                href="/"
                aria-label="Vittimul MCQ Home"
                className="inline-flex rounded-xl transition-opacity duration-200 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <BrandLogo size="md" />
              </Link>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
