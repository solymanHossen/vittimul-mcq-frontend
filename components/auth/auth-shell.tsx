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
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 lg:px-8">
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

      {/* Main Split Layout: Large Clean Artwork + Form Card */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.32fr_0.88fr] lg:items-stretch lg:gap-10 xl:grid-cols-[1.38fr_0.82fr] xl:gap-14">
          {/* Desktop Large Clean Framed Artwork */}
          <div className="hidden lg:flex">
            <div className="flex w-full flex-col overflow-hidden rounded-[32px] border border-border/60 bg-card/90 p-3 shadow-[0_24px_60px_-18px_var(--shadow-color)]">
              <div className="relative min-h-[540px] w-full flex-1 overflow-hidden rounded-[22px] bg-muted xl:min-h-[600px]">
                <Image
                  src={artwork.image}
                  alt={artwork.imageAlt}
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(min-width: 1280px) 740px, 600px"
                  className="object-cover object-center"
                />
              </div>
            </div>
          </div>

          {/* Right Form Column + Clean Mobile Visual Header */}
          <div className="mx-auto flex w-full max-w-[490px] flex-col justify-center gap-4 lg:max-w-none">
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-card p-1.5 shadow-xs lg:hidden">
              <div className="relative aspect-[16/8] w-full overflow-hidden rounded-[12px] bg-muted">
                <Image
                  src={artwork.image}
                  alt={artwork.imageAlt}
                  fill
                  sizes="(max-width: 640px) 100vw, 490px"
                  className="object-cover object-center"
                />
              </div>
            </div>

            <div className="rounded-[28px] border border-border/60 bg-card p-6 shadow-[0_14px_40px_-14px_var(--shadow-color)] sm:p-8 lg:p-9">
              {children}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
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
