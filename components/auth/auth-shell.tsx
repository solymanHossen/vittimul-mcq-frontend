"use client"

import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { ArrowLeft, BookOpen, Check, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import authLoginImg from "@/public/images/auth-login.jpg"
import authRegisterImg from "@/public/images/auth-register.jpg"
import authSecurityImg from "@/public/images/auth-security.jpg"

const subscribe = () => () => {}

interface AuthRouteContext {
  kicker: string
  title: string
  quoteBn: string
  quoteEn: string
  image: StaticImageData
  imageAlt: string
  highlights: string[]
}

function getContext(pathname: string): AuthRouteContext {
  if (
    pathname.includes("forgot-password") ||
    pathname.includes("reset-password")
  ) {
    return {
      kicker: "নিরাপদ রিকভারি",
      title: "Your progress is waiting for you.",
      quoteBn:
        "মাঝপথে থেমে যাওয়া মানেই শেষ নয়—নতুন করে শুরু করার আরেকটি সুযোগ।",
      quoteEn: "Recover safely and return to your preparation with clarity.",
      image: authSecurityImg,
      imageAlt:
        "Minimalist translucent frosted-glass shield and brushed-aluminum padlock representing account recovery security",
      highlights: [
        "Instant link sent to your registered email",
        "One-time encrypted token protection",
        "Saved progress and exam history stay intact",
      ],
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      kicker: "ইমেইল ভেরিফিকেশন",
      title: "One quick step to protect your study space.",
      quoteBn:
        "নিরাপদ অ্যাকাউন্টই আপনার নিরবচ্ছিন্ন পড়াশোনার প্রথম সুরক্ষা।",
      quoteEn: "One quick verification keeps your learning space private.",
      image: authSecurityImg,
      imageAlt:
        "Minimalist frosted-glass security shield protecting your study workspace",
      highlights: [
        "6-digit verification code from your inbox",
        "Keeps scores, notes, and streaks secure",
        "Unlocks live exams and analytics immediately",
      ],
    }
  }
  if (pathname.includes("register")) {
    return {
      kicker: "নতুন অ্যাকাউন্ট",
      title: "Build calm confidence, every single day.",
      quoteBn:
        "শুরুটা গোছানো হলে, লক্ষ্য যত বড়ই হোক পথ সহজ হয়ে যায়।",
      quoteEn: "A structured start turns ambitious goals into steady progress.",
      image: authRegisterImg,
      imageAlt:
        "Clean sunlit desk with sleek tablet, linen hardcover journal, and matte pen",
      highlights: [
        "BCS, Medical, Bank & University Question Banks",
        "Clear explanations with FSRS spaced revision",
        "Personal accuracy and speed analytics",
      ],
    }
  }
  return {
    kicker: "স্টাডি ওয়ার্কস্পেস",
    title: "Small steps. Meaningful progress.",
    quoteBn:
      "প্রতিদিনের ছোট ছোট অনুশীলনই বড় সাফল্যের আসল ভিত্তি।",
    quoteEn: "Small daily steps build lasting confidence before exam day.",
    image: authLoginImg,
    imageAlt:
      "Calm student studying at a sunlit oak desk with a notebook and laptop",
    highlights: [
      "Fast sign-in via Mobile OTP or Password",
      "Resume active exams and spaced review cards",
      "Track mastery across every subject",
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
  const year = new Date().getFullYear()

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground">
      {/* Subtle Ambient Light matching Home Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_10%,color-mix(in_srgb,var(--accent)_65%,transparent),transparent_50%),radial-gradient(ellipse_at_10%_90%,color-mix(in_srgb,var(--primary)_8%,transparent),transparent_45%)]"
      />

      {/* Minimalist Top Bar */}
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 lg:px-8">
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

      {/* Main Editorial Split Layout */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12 xl:gap-16">
          {/* Desktop Editorial Artwork & Quote Showcase */}
          <section
            aria-label="Study workspace highlight"
            className="hidden flex-col gap-6 lg:flex"
          >
            <figure className="relative m-0 overflow-hidden rounded-[30px] border border-border/60 bg-card/85 p-2.5 shadow-[0_20px_50px_-18px_var(--shadow-color)]">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-muted">
                <Image
                  src={context.image}
                  alt={context.imageAlt}
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(min-width: 1280px) 580px, 480px"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-linear-to-t from-black/75 via-black/30 to-transparent"
                />
                <figcaption className="absolute right-4 bottom-4 left-4 rounded-2xl border border-white/15 bg-black/40 p-4 text-white backdrop-blur-md">
                  <span
                    lang="bn"
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-white/85 uppercase"
                  >
                    <span
                      className="size-1.5 rounded-full bg-emerald-400"
                      aria-hidden="true"
                    />
                    {context.kicker}
                  </span>
                  <blockquote
                    lang="bn"
                    className="mt-1.5 text-base leading-relaxed font-medium text-white"
                  >
                    “{context.quoteBn}”
                  </blockquote>
                  <p className="mt-1 text-xs text-white/75">{context.quoteEn}</p>
                </figcaption>
              </div>
            </figure>

            <div className="space-y-3 px-2">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground xl:text-3xl">
                {context.title}
              </h2>
              <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
                {context.highlights.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Right Form Column + Sleek Mobile Visual Header */}
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-4">
            {/* Compact Responsive Artwork Card on Mobile & Tablet (< lg) */}
            <figure className="relative m-0 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs lg:hidden">
              <div className="relative aspect-[16/7] w-full overflow-hidden bg-muted">
                <Image
                  src={context.image}
                  alt={context.imageAlt}
                  fill
                  sizes="(max-width: 640px) 100vw, 440px"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent"
                />
                <span
                  lang="bn"
                  className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md"
                >
                  <span
                    className="size-1.5 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  {context.kicker}
                </span>
                <figcaption
                  lang="bn"
                  className="absolute right-3 bottom-2.5 left-3 line-clamp-2 text-xs leading-relaxed font-medium text-white drop-shadow-xs"
                >
                  “{context.quoteBn}”
                </figcaption>
              </div>
            </figure>

            <div className="rounded-[28px] border border-border/60 bg-card p-6 shadow-[0_14px_40px_-14px_var(--shadow-color)] sm:p-8 lg:p-9">
              {children}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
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
