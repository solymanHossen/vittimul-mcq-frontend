"use client"

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"
import Image, { type StaticImageData } from "next/image"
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
  UserPlus,
  Sun,
} from "lucide-react"
import logoWordmark from "@/public/images/vittimul-logo.webp"
import studyDeskHero from "@/public/images/auth-study-desk.webp"
import registerEmailHero from "@/public/images/auth-register-email.webp"
import registerMobileHero from "@/public/images/auth-register-mobile.webp"
import verifyEmailHero from "@/public/images/auth-verify-email.webp"
import forgotPasswordHero from "@/public/images/auth-forgot-password.webp"
import resetPasswordHero from "@/public/images/auth-reset-password.webp"
import loginOtpHero from "@/public/images/auth-login-otp.webp"

const TRACK_TAGS = ["BCS", "Bank", "NTRCA", "Primary"] as const

export type AuthShowcaseVariant =
  | "login-otp"
  | "register-email"
  | "register-mobile"
  | null

const AuthShowcaseContext = createContext<Dispatch<
  SetStateAction<AuthShowcaseVariant>
> | null>(null)

/**
 * Allows auth forms with inner tabs/steps (e.g. /register Mobile OTP tab,
 * /login Mobile OTP verify step) to sync the AuthShell showcase image and copy.
 * Safe no-op when a form is rendered standalone in tests.
 */
export function useSyncAuthShowcase(variant: AuthShowcaseVariant) {
  const setVariant = useContext(AuthShowcaseContext)

  useEffect(() => {
    if (!setVariant) return
    setVariant(variant)
    return () => setVariant(null)
  }, [setVariant, variant])
}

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
    icon: UserPlus,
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
  image: StaticImageData
  imageAlt: string
  backLabel: string
  backMobileLabel: string
  backHref: string
  pillars: readonly (typeof PILLARS)[keyof typeof PILLARS][]
}

function getRouteShowcase(
  pathname: string,
  variant: AuthShowcaseVariant
): ShowcaseConfig {
  if (pathname.includes("register")) {
    const isMobileTab = variant === "register-mobile"
    return {
      line1: "Start strong.",
      line2: "Stay consistent.",
      subtitle: isMobileTab
        ? "Create your free account with your mobile number and verify in seconds via 6-digit SMS code."
        : "Create your free account for topic-wise lessons, live model tests, and personalized spaced review.",
      image: isMobileTab ? registerMobileHero : registerEmailHero,
      imageAlt: isMobileTab
        ? "Minimalist silver smartphone beside a sky-blue notebook and stylus in morning sunlight"
        : "Minimalist sunlit desk with an open blank planner, ceramic pen cup, highlighters, and glass carafe",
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
      image: verifyEmailHero,
      imageAlt:
        "Minimalist white and sky-blue paper envelope sealed with a cobalt wax seal on a sunlit desk",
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
      image: forgotPasswordHero,
      imageAlt:
        "Minimalist brushed-silver and cobalt key resting on a frosted-glass tray beside journals",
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
      image: resetPasswordHero,
      imageAlt:
        "Minimalist matte-white and silver padlock with a cobalt ring standing beside sky-blue study books",
      backLabel: "Back to Sign In",
      backMobileLabel: "Sign In",
      backHref: "/login",
      pillars: [PILLARS.protected, PILLARS.study, PILLARS.live, PILLARS.fsrs],
    }
  }
  const isOtpVerify = variant === "login-otp"
  return {
    line1: "Study smarter.",
    line2: "Score higher.",
    subtitle:
      "Focused practice for BCS, Bank, NTRCA, and Primary exams with live tests and smart review.",
    image: isOtpVerify ? loginOtpHero : studyDeskHero,
    imageAlt: isOtpVerify
      ? "Minimalist silver smartphone in a frosted-glass dock beside sky-blue flashcards and a cobalt pen"
      : "Minimalist sunlit study desk with stacked books, an open notebook, and a cobalt fountain pen",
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
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-muted p-[3px]"
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="Switch to light theme"
        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-1.5 text-[12px] leading-[1.15] font-bold text-foreground shadow-2xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-0 sm:gap-1.5 sm:pr-[13px] sm:pl-3 sm:text-[13px] dark:bg-transparent dark:font-semibold dark:text-muted-foreground dark:shadow-none dark:hover:text-foreground"
      >
        <Sun
          aria-hidden="true"
          strokeWidth={2}
          className="size-[13.5px] shrink-0 text-primary dark:text-muted-foreground"
        />
        <span className="sr-only min-[380px]:not-sr-only">Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="Switch to dark theme"
        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-transparent px-2.5 py-1.5 text-[12px] leading-[1.15] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-0 sm:gap-1.5 sm:pr-[13px] sm:pl-3 sm:text-[13px] dark:bg-surface-elevated dark:font-bold dark:text-foreground dark:shadow-2xs"
      >
        <Moon
          aria-hidden="true"
          strokeWidth={1.9}
          className="size-[13.5px] shrink-0 text-muted-foreground dark:text-accent-text"
        />
        <span className="sr-only min-[380px]:not-sr-only">Dark</span>
      </button>
    </div>
  )
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [variant, setVariant] = useState<AuthShowcaseVariant>(null)
  const showcase = getRouteShowcase(pathname, variant)

  return (
    <AuthShowcaseContext.Provider value={setVariant}>
      <div
        lang="en"
        className="grid min-h-svh overflow-x-clip bg-background text-foreground lg:grid-cols-[668fr_772fr]"
      >
        <aside
          className="relative hidden overflow-hidden border-r border-border bg-linear-to-br from-accent/70 via-accent/40 to-background lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:px-10 lg:py-9 xl:px-12 xl:pt-9 xl:pb-10"
          aria-label="Vittimul MCQ study highlights"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[70px] left-[60px] h-[400px] w-[560px] rounded-full bg-primary/10 blur-[110px]"
          />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <Link
              href="/"
              aria-label="Vittimul MCQ Home"
              className="inline-flex shrink-0 items-center transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring dark:rounded-lg dark:bg-white/95 dark:px-2 dark:py-0.5"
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
                  className="inline-flex items-center rounded-full border border-primary/20 bg-surface-elevated/85 px-[11px] py-[5px] text-[12px] leading-[1.15] font-bold text-accent-text"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="relative z-10 rounded-[24px] border border-border bg-surface-elevated/90 p-[7px] shadow-lg">
            <div className="relative aspect-[558/304] w-full overflow-hidden rounded-[18px]">
              <Image
                src={showcase.image}
                alt={showcase.imageAlt}
                fill
                preload
                sizes="(min-width: 1280px) 560px, (min-width: 1024px) 44vw, 0px"
                className="object-cover object-center transition-opacity duration-200"
              />
            </div>
          </div>

          <div className="relative z-10 flex flex-col gap-3.5">
            <h2 className="font-display text-[clamp(2.5rem,3.75vw,3.375rem)] leading-[1.07] font-extrabold tracking-[-0.035em] text-foreground">
              {showcase.line1}
              <span className="block text-primary">{showcase.line2}</span>
            </h2>
            <p className="max-w-[548px] text-[16.5px] leading-[1.5] font-semibold text-muted-foreground xl:text-[17.5px]">
              {showcase.subtitle}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3">
            {showcase.pillars.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="flex items-center gap-3 rounded-[15px] border border-border bg-surface-elevated/80 py-3.5 pr-4 pl-3.5 shadow-xs"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] border border-primary/20 bg-accent text-accent-text">
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.8}
                    className="size-[19px]"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[14.5px] leading-[1.2] font-extrabold text-foreground xl:text-[15.5px]">
                    {title}
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.28] font-semibold text-muted-foreground xl:text-[13px]">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </aside>

        <main
          id="main-content"
          className="flex min-h-svh flex-col justify-between px-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8 lg:px-10 lg:py-8 xl:px-[52px]"
        >
          <header className="sticky top-0 z-30 -mx-3.5 flex min-h-14 items-center justify-between gap-2.5 border-b border-border/80 bg-background/95 px-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-md sm:-mx-8 sm:min-h-16 sm:gap-3 sm:px-8 sm:py-3 lg:static lg:mx-0 lg:min-h-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
            <Link
              href={showcase.backHref}
              aria-label={showcase.backLabel}
              className="group inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 py-2 text-[13px] leading-[1.15] font-bold whitespace-nowrap text-foreground shadow-2xs transition-[border-color,background-color,color,box-shadow,transform] duration-150 hover:border-primary/35 hover:bg-accent hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98] sm:min-h-[38px] sm:gap-[7px] sm:py-[9px] sm:pr-4 sm:pl-[13px] sm:text-[14px]"
            >
              <ChevronLeft
                aria-hidden="true"
                strokeWidth={2}
                className="size-[15px] shrink-0 text-muted-foreground transition-[transform,color] duration-150 group-hover:-translate-x-0.5 group-hover:text-accent-text"
              />
              <span className="sm:hidden">{showcase.backMobileLabel}</span>
              <span className="hidden sm:inline">{showcase.backLabel}</span>
            </Link>
            <AuthThemeSegmentedToggle />
          </header>

          <div className="flex flex-1 flex-col items-center justify-start gap-3 pt-3.5 pb-5 sm:justify-center sm:gap-5 sm:py-8 lg:py-4">
            {/* Mobile (< sm): single minimal wordmark only */}
            <div className="flex w-full max-w-[512px] items-center justify-center pt-1 pb-0.5 sm:hidden">
              <Link
                href="/"
                aria-label="Vittimul MCQ"
                className="inline-flex shrink-0 items-center transition-opacity hover:opacity-85 dark:rounded-md dark:bg-white/95 dark:px-2 dark:py-0.5"
              >
                <Image
                  src={logoWordmark}
                  alt="Vittimul MCQ"
                  width={640}
                  height={250}
                  sizes="132px"
                  className="h-9 w-auto object-contain mix-blend-multiply dark:mix-blend-normal"
                />
              </Link>
            </div>

            {/* Tablet (sm to < lg): clean editorial summary card */}
            <div className="hidden w-full max-w-[512px] items-center justify-between gap-5 rounded-[20px] border border-border bg-linear-to-br from-accent/70 to-accent/35 px-5 py-4 shadow-sm sm:flex lg:hidden">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/"
                    className="inline-flex shrink-0 items-center dark:rounded-md dark:bg-white/95 dark:px-1.5 dark:py-0.5"
                  >
                    <Image
                      src={logoWordmark}
                      alt="Vittimul MCQ"
                      width={640}
                      height={250}
                      sizes="120px"
                      className="h-9 w-auto object-contain mix-blend-multiply dark:mix-blend-normal"
                    />
                  </Link>
                </div>
                <p className="mt-2 font-display text-[17px] leading-tight font-extrabold tracking-tight text-foreground">
                  {showcase.line1}{" "}
                  <span className="text-primary">{showcase.line2}</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {TRACK_TAGS.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-primary/20 bg-surface-elevated/85 px-2.5 py-0.5 text-[11px] font-bold text-accent-text"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="shrink-0 rounded-[14px] border border-border bg-surface-elevated/90 p-1 shadow-xs">
                <div className="relative h-[78px] w-[136px] overflow-hidden rounded-[10px]">
                  <Image
                    src={showcase.image}
                    alt=""
                    aria-hidden="true"
                    fill
                    sizes="136px"
                    className="object-cover object-center"
                  />
                </div>
              </div>
            </div>

            <div className="w-full max-w-[512px]">{children}</div>
          </div>

          <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-2 text-[12.5px] leading-[1.2] font-semibold text-muted-foreground sm:gap-x-7 sm:text-[13.5px]">
            <Link
              href="/privacy"
              className="py-1 underline-offset-4 transition-colors hover:text-foreground hover:underline sm:py-0"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="py-1 underline-offset-4 transition-colors hover:text-foreground hover:underline sm:py-0"
            >
              Terms
            </Link>
            <Link
              href="/refund-policy"
              className="py-1 underline-offset-4 transition-colors hover:text-foreground hover:underline sm:py-0"
            >
              Refund Policy
            </Link>
          </footer>
        </main>
      </div>
    </AuthShowcaseContext.Provider>
  )
}
