"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import {
  ArrowLeft,
  BookOpen,
  Check,
  KeyRound,
  Moon,
  Quote,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

const subscribe = () => () => {}

interface AuthRouteContext {
  icon: typeof BookOpen
  badge: string
  eyebrow: string
  title: string
  description: string
  quoteBn: string
  quoteEn: string
  quoteAuthor: string
  items: string[]
}

function getContext(pathname: string): AuthRouteContext {
  if (
    pathname.includes("forgot-password") ||
    pathname.includes("reset-password")
  ) {
    return {
      icon: KeyRound,
      badge: "নিরাপদ রিকভারি",
      eyebrow: "Account recovery",
      title: "Your progress is waiting for you.",
      description:
        "Recover access safely and pick up your BCS, Admission, and daily MCQ preparation right where you left off.",
      quoteBn:
        "মাঝপথে থেমে যাওয়া মানেই শেষ নয়—নতুন করে শুরু করার আরেকটি সুযোগ।",
      quoteEn:
        "Pause, recover safely, and return to your preparation with clarity.",
      quoteAuthor: "ভিত্তিমূল স্টাডি গাইড",
      items: [
        "Verify with your registered email address",
        "Set a strong, unique new password",
        "Return straight to your saved progress",
      ],
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      icon: ShieldCheck,
      badge: "অ্যাকাউন্ট সুরক্ষা",
      eyebrow: "One quick step",
      title: "Make your study space your own.",
      description:
        "Verify your email once to protect your exam history, FSRS review queue, and personal analytics.",
      quoteBn:
        "নিরাপদ অ্যাকাউন্টই আপনার নিরবচ্ছিন্ন পড়াশোনার প্রথম সুরক্ষা।",
      quoteEn:
        "One quick verification keeps your learning space private and protected.",
      quoteAuthor: "ভিত্তিমূল সিকিউরিটি",
      items: [
        "Check your inbox for the 6-digit code",
        "Confirm in seconds from any device",
        "Unlock live exams and personal review",
      ],
    }
  }
  if (pathname.includes("register")) {
    return {
      icon: UserPlus,
      badge: "নতুন যাত্রা",
      eyebrow: "Start with a strong foundation",
      title: "Build calm confidence, every day.",
      description:
        "One free account brings subject study, question bank past papers, live model tests, and analytics together.",
      quoteBn:
        "শুরুটা গোছানো হলে, লক্ষ্য যত বড়ই হোক পথ সহজ হয়ে যায়।",
      quoteEn:
        "A structured beginning turns ambitious goals into achievable milestones.",
      quoteAuthor: "ভিত্তিমূল MCQ",
      items: [
        "Practice Bangla, English, Math, Science & GK",
        "Explore BCS, Medical & University Question Banks",
        "Track accuracy, speed & weak topics clearly",
      ],
    }
  }
  return {
    icon: Sparkles,
    badge: "স্টাডি ওয়ার্কস্পেস",
    eyebrow: "Welcome back",
    title: "Small steps. Meaningful progress.",
    description:
      "Sign in with Mobile OTP or Email & Password to continue your live exams, quick practice, and smart revision.",
    quoteBn:
      "প্রতিদিনের ছোট ছোট অনুশীলনই বড় সাফল্যের আসল ভিত্তি।",
    quoteEn:
      "Small daily steps build lasting confidence before exam day.",
    quoteAuthor: "ভিত্তিমূল ডেইলি",
    items: [
      "Instant Mobile OTP or Password sign-in",
      "Resume active exams and FSRS review cards",
      "All past papers and analytics in one place",
    ],
  }
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const context = getContext(pathname)
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  const Icon = context.icon
  const year = new Date().getFullYear()

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground">
      {/* Subtle Ambient Corner Glow matching LandingHero */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-radial-[at_80%_18%] from-accent/65 via-accent/20 to-transparent"
      />

      {/* Frosted Glass Header matching Landing Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-2xl">
        <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:h-20 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 rounded-full text-lg font-semibold tracking-tight sm:text-xl"
            aria-label="ভিত্তিমূল MCQ হোম"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
              <BookOpen className="size-5" aria-hidden="true" />
            </span>
            <span>
              ভিত্তিমূল{" "}
              <span
                lang="en"
                className="text-sm font-medium text-muted-foreground"
              >
                MCQ
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-full border-border/70 bg-card/75 px-3.5 text-xs sm:h-10 sm:px-4 sm:text-sm"
            >
              <Link href="/">
                <ArrowLeft className="size-3.5 sm:size-4" aria-hidden="true" />
                <span>Home</span>
              </Link>
            </Button>

            <div className="flex size-9 items-center justify-center sm:size-10">
              {mounted && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Toggle theme"
                  onClick={() =>
                    setTheme(resolvedTheme === "dark" ? "light" : "dark")
                  }
                >
                  {resolvedTheme === "dark" ? (
                    <Sun aria-hidden="true" />
                  ) : (
                    <Moon aria-hidden="true" />
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Responsive Apple Bento Auth Frame */}
      <main className="container mx-auto flex flex-1 items-center px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto grid w-full max-w-6xl gap-6 rounded-[28px] border border-border/60 bg-card/90 p-4 shadow-lg backdrop-blur-xl sm:rounded-[32px] sm:p-6 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10 lg:p-8">
          {/* Editorial Context & Dedicated Route Quote Panel (Visible on ALL viewports) */}
          <section
            aria-label="Study workspace highlight"
            className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-[22px] border border-border/50 bg-secondary/45 p-5 sm:rounded-[26px] sm:p-7 lg:p-9"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-0 bg-radial-[at_0%_0%] from-accent/60 via-accent/15 to-transparent"
            />

            <div className="relative z-10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  variant="secondary"
                  lang="bn"
                  className="gap-1.5 border border-primary/15 bg-card/85 px-3 py-1 text-primary shadow-2xs"
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {context.badge}
                </Badge>
                <span className="text-xs font-medium text-muted-foreground">
                  {context.eyebrow}
                </span>
              </div>

              <div className="hidden space-y-3 lg:block">
                <h2 className="max-w-md text-3xl leading-[1.15] font-semibold tracking-tight text-foreground xl:text-4xl">
                  {context.title}
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground xl:text-base">
                  {context.description}
                </p>
              </div>

              {/* Stylized Route Quote Block (Always visible on mobile, tablet & desktop) */}
              <figure className="rounded-2xl border border-border/70 bg-card/85 p-4 shadow-2xs backdrop-blur-md sm:p-5">
                <Quote
                  className="mb-2.5 size-4 text-primary"
                  aria-hidden="true"
                />
                <blockquote
                  lang="bn"
                  className="study-copy text-sm font-medium text-foreground sm:text-base"
                >
                  “{context.quoteBn}”
                </blockquote>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {context.quoteEn}
                </p>
                <figcaption className="mt-3 flex items-center justify-between border-t border-border/50 pt-2.5 text-[11px] font-medium text-muted-foreground">
                  <span lang="bn">{context.quoteAuthor}</span>
                  <span className="inline-flex items-center gap-1.5 text-foreground/80">
                    <span
                      className="size-1.5 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                    Live Ready
                  </span>
                </figcaption>
              </figure>
            </div>

            <ul className="relative z-10 hidden flex-col gap-3 text-sm text-muted-foreground lg:flex">
              {context.items.map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/80 text-primary">
                    <Check className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Form Surface */}
          <div className="flex min-w-0 items-center justify-center py-1 sm:px-2 sm:py-3 lg:px-4">
            <div className="w-full max-w-md">{children}</div>
          </div>
        </div>
      </main>

      {/* Clean Matching Auth Footer */}
      <footer className="container mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
        <p lang="bn">© {year} ভিত্তিমূল MCQ · শেখা ও প্রস্তুতির এক ঠিকানা</p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm">
          <Link
            href="/#categories"
            className="transition-colors hover:text-primary"
          >
            Subjects
          </Link>
          <Link
            href="/question-bank"
            className="transition-colors hover:text-primary"
          >
            Question Bank
          </Link>
          <Link href="/exams" className="transition-colors hover:text-primary">
            Live Exams
          </Link>
        </div>
      </footer>
    </div>
  )
}
