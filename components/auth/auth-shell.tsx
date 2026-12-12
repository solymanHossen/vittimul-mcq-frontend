"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import {
  ArrowLeft,
  BookOpen,
  Check,
  GraduationCap,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react"
import { Button } from "@/components/ui/button"

const subscribe = () => () => {}

function getContext(pathname: string) {
  if (
    pathname.includes("forgot-password") ||
    pathname.includes("reset-password")
  ) {
    return {
      icon: ShieldCheck,
      eyebrow: "A little help getting back",
      title: "Your progress is waiting for you.",
      description:
        "Recover access to your account and pick up your preparation where you left off.",
      items: [
        "Use the email linked to your account",
        "Choose a strong, unique password",
        "Return to your personal study space",
      ],
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      icon: ShieldCheck,
      eyebrow: "One last step",
      title: "Make your account your own.",
      description:
        "Verify your email to keep your account secure and start preparing with confidence.",
      items: [
        "Check your inbox for a verification code",
        "Use the latest code you received",
        "Continue to your study dashboard",
      ],
    }
  }
  if (pathname.includes("register")) {
    return {
      icon: BookOpen,
      eyebrow: "Room for your next big step",
      title: "Build a little confidence, every day.",
      description:
        "One account brings your practice, live exams, and revision together in a calm place to learn.",
      items: [
        "Practice subjects that matter to you",
        "Learn from clear answer explanations",
        "See your progress as you prepare",
      ],
    }
  }
  return {
    icon: BookOpen,
    eyebrow: "Your space to prepare",
    title: "Small steps. Meaningful progress.",
    description:
      "Come back to focused practice, live exams, and everything you have learned along the way.",
    items: [
      "Continue your personal study journey",
      "Review questions at your own pace",
      "Keep your preparation in one place",
    ],
  }
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const context = getContext(usePathname())
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
  const Icon = context.icon

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8 sm:py-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-full text-xl font-medium tracking-tight"
          aria-label="Vittimul MCQ home"
        >
          <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <GraduationCap className="size-6" aria-hidden="true" />
          </span>
          <span>
            Vittimul{" "}
            <span className="font-normal text-muted-foreground">MCQ</span>
          </span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden sm:inline-flex"
          >
            <Link href="/">
              <ArrowLeft data-icon="inline-start" />
              Back to home
            </Link>
          </Button>
          <div className="size-10">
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
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-5 sm:px-8 sm:py-10">
        <div className="grid w-full gap-10 rounded-[2rem] bg-card p-6 sm:p-9 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:p-12">
          <section
            className="hidden flex-col justify-center gap-7 lg:flex"
            aria-label="Your study account"
          >
            <span className="flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-foreground">
              <Icon className="size-7" aria-hidden="true" />
            </span>
            <div>
              <p className="mb-4 text-sm font-medium text-primary">
                {context.eyebrow}
              </p>
              <h2 className="max-w-sm text-5xl leading-[1.12] font-normal tracking-tight">
                {context.title}
              </h2>
              <p className="mt-5 max-w-sm text-base leading-relaxed text-muted-foreground">
                {context.description}
              </p>
            </div>
            <ul className="flex flex-col gap-4 text-sm text-muted-foreground">
              {context.items.map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <Check
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <div className="min-w-0 self-center">{children}</div>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:px-8">
        <p>One account. Your own space to learn.</p>
        <Link
          href="/#features"
          className="rounded-full text-sm transition-colors hover:text-primary"
        >
          Explore Vittimul MCQ
        </Link>
      </footer>
    </div>
  )
}
