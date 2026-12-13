"use client"

import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { ArrowLeft, BookOpen, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import authLoginImg from "@/public/images/auth-login.jpg"
import authRegisterImg from "@/public/images/auth-register.jpg"
import authSecurityImg from "@/public/images/auth-security.jpg"

const subscribe = () => () => {}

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
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  const year = new Date().getFullYear()

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground">
      {/* Subtle Ambient Light matching Home Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_10%,color-mix(in_srgb,var(--accent)_65%,transparent),transparent_50%),radial-gradient(ellipse_at_10%_90%,color-mix(in_srgb,var(--primary)_8%,transparent),transparent_45%)]"
      />

      {/* Minimalist Top Bar */}
      <header className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-full text-lg font-semibold tracking-tight transition-opacity hover:opacity-85 sm:text-xl"
          aria-label="ভিত্তিমূল MCQ হোম"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
            <BookOpen className="size-4.5" aria-hidden="true" />
          </span>
          <span>
            ভিত্তিমূল{" "}
            <span lang="en" className="text-sm font-medium text-muted-foreground">
              MCQ
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-9 rounded-full px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground sm:text-sm"
          >
            <Link href="/">
              <ArrowLeft className="size-3.5 sm:size-4" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </Button>

          <div className="flex size-9 items-center justify-center">
            {mounted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Toggle theme"
                className="size-9 rounded-full text-muted-foreground hover:text-foreground"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="size-4" aria-hidden="true" />
                ) : (
                  <Moon className="size-4" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Split Layout: Full-Screen Edge-to-Edge Artwork + Form Card */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 items-stretch px-4 pb-2 sm:px-6 lg:px-8">
        <div className="grid w-full flex-1 items-stretch gap-6 lg:grid-cols-[1.45fr_0.75fr] lg:gap-8 xl:grid-cols-[1.58fr_0.72fr] xl:gap-12">
          {/* Desktop Full-Bleed Artwork (Clean Borderless Card like LandingHero) */}
          <div className="relative hidden min-h-[calc(100svh-120px)] w-full overflow-hidden rounded-3xl bg-muted shadow-[0_24px_60px_-18px_var(--shadow-color)] lg:block">
            <Image
              src={artwork.image}
              alt={artwork.imageAlt}
              fill
              preload
              fetchPriority="high"
              sizes="(min-width: 1280px) 62vw, 58vw"
              className="object-cover object-center"
            />
          </div>

          {/* Right Form Column + Full-Bleed Mobile Visual Header */}
          <div className="mx-auto flex w-full max-w-[460px] flex-col justify-center gap-4 lg:max-w-[480px]">
            <div className="relative aspect-[16/8] w-full overflow-hidden rounded-2xl bg-muted shadow-sm lg:hidden">
              <Image
                src={artwork.image}
                alt={artwork.imageAlt}
                fill
                sizes="(max-width: 640px) 100vw, 460px"
                className="object-cover object-center"
              />
            </div>

            <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-[0_16px_48px_-16px_var(--shadow-color)] sm:p-8">
              {children}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-2 px-4 py-3.5 text-xs text-muted-foreground sm:flex-row sm:px-6 sm:py-4 lg:px-8">
        <p lang="bn">© {year} ভিত্তিমূল MCQ</p>
        <div className="flex items-center gap-5">
          <Link
            href="/#categories"
            className="transition-colors hover:text-foreground"
          >
            Subjects
          </Link>
          <Link
            href="/question-bank"
            className="transition-colors hover:text-foreground"
          >
            Question Bank
          </Link>
          <Link href="/exams" className="transition-colors hover:text-foreground">
            Live Exams
          </Link>
        </div>
      </footer>
    </div>
  )
}
