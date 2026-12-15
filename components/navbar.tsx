"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { ArrowRight, LayoutDashboard, Menu } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { getDefaultWorkspaceRoute, isStaffRole } from "@/auth.config"
import { ThemeToggle } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { SignOutButton } from "@/components/sign-out-button"
import { cn } from "@/lib/utils"

interface NavLink {
  label: string
  href: string
  live?: boolean
}

const NAV_LINKS: NavLink[] = [
  { label: "Subjects", href: "/#categories" },
  { label: "Study", href: "/study-materials" },
  { label: "Live Exams", href: "/exams", live: true },
  { label: "Question Bank", href: "/question-bank" },
  { label: "Practice", href: "/quick-practice" },
  { label: "Pricing", href: "/pricing" },
]

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
}

function BrandMark() {
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-[#0b57d0] via-[#1a73e8] to-[#4f46e5] text-white shadow-[0_4px_14px_rgba(11,87,208,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 dark:from-primary dark:via-[#8ab4f8] dark:to-[#a5b4fc] dark:text-[#062e6f]">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-5"
        aria-hidden="true"
      >
        <path
          d="M4.5 6.75L12 18.25L19.5 6.75"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 6.75L12 11.5L15 6.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.65"
        />
      </svg>
    </span>
  )
}

export function Navbar() {
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 18,
    () => false
  )
  const { user, status } = useAuth()
  const pathname = usePathname()

  const isAuthenticated = status === "authenticated" && Boolean(user)
  const isStaff = isAuthenticated && isStaffRole(user?.role)
  const workspaceHref = getDefaultWorkspaceRoute(user?.role)
  const workspaceLabel = isStaff ? "Admin Studio" : "Dashboard"
  const isLinkActive = (link: NavLink) =>
    pathname === link.href || pathname.startsWith(`${link.href}/`)

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      lang="en"
      className="sticky top-0 z-50 h-20 w-full py-3 transition-all duration-300"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      <div
        className={cn(
          "mx-auto flex h-14 items-center justify-between gap-2.5 rounded-full transition-all duration-300 ease-out xl:gap-3",
          scrolled
            ? "w-[calc(100%-1.5rem)] max-w-6xl bg-linear-to-r from-card/90 via-card/88 to-primary/[0.045] px-3 shadow-[0_10px_34px_rgba(11,87,208,0.1),0_2px_10px_rgba(15,23,42,0.04)] backdrop-blur-2xl sm:w-[calc(100%-3rem)] sm:px-4 dark:from-card/85 dark:via-card/85 dark:to-primary/[0.08] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
            : "container bg-transparent px-4 sm:px-6 lg:px-8"
        )}
      >
        <Link
          href="/"
          aria-label="Vittimul MCQ Home"
          className="group flex shrink-0 items-center gap-2.5 rounded-full pr-1 text-[18px] font-semibold tracking-[-0.03em] text-foreground"
        >
          <BrandMark />
          <span className="flex items-center gap-1.5">
            <span>Vittimul</span>
            <span className="rounded-full bg-linear-to-r from-primary/[0.11] to-[#4f46e5]/[0.1] px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-primary uppercase">
              MCQ
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className={cn(
            "hidden items-center gap-0.5 rounded-full p-1 transition-colors duration-300 lg:flex",
            scrolled
              ? "bg-secondary/65"
              : "bg-card/70 shadow-[0_2px_12px_rgba(11,87,208,0.05),0_1px_3px_rgba(15,23,42,0.03)] backdrop-blur-xl dark:bg-card/55"
          )}
        >
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-all duration-200 xl:px-3.5 xl:text-[13.5px]",
                  active
                    ? "bg-card font-semibold text-primary shadow-xs"
                    : "text-muted-foreground hover:bg-card/85 hover:text-foreground"
                )}
              >
                {link.live && (
                  <span
                    className="relative flex size-1.5 shrink-0"
                    aria-hidden="true"
                  >
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-google-green/70" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-brand-google-green" />
                  </span>
                )}
                <span>{link.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle title="Toggle theme" />

          <div className="hidden items-center justify-end gap-1.5 lg:flex">
            {isAuthenticated ? (
              <>
                <Button
                  asChild
                  size="sm"
                  className="h-9.5 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] px-4.5 text-[13.5px] font-semibold text-white shadow-[0_4px_14px_rgba(11,87,208,0.28)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(11,87,208,0.38)] active:scale-[0.98] dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
                >
                  <Link href={workspaceHref}>
                    <LayoutDashboard
                      className="size-3.5"
                      data-icon="inline-start"
                    />
                    {workspaceLabel}
                  </Link>
                </Button>
                <SignOutButton
                  variant="ghost"
                  className="h-9.5 rounded-full px-3.5 text-[13.5px]"
                />
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-9.5 rounded-full px-4 text-[13.5px] font-medium text-foreground/85 hover:bg-card/85 hover:text-foreground"
                >
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="group/cta h-9.5 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] px-4.5 text-[13.5px] font-semibold text-white shadow-[0_4px_16px_rgba(11,87,208,0.3)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(11,87,208,0.42)] active:scale-[0.98] dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
                >
                  <Link href="/register">
                    Get Started
                    <ArrowRight
                      className="size-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5"
                      data-icon="inline-end"
                    />
                  </Link>
                </Button>
              </>
            )}
          </div>

          <Button
            asChild
            size="sm"
            className="hidden h-9 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] px-4 text-[13.5px] font-semibold text-white shadow-[0_4px_14px_rgba(11,87,208,0.28)] sm:inline-flex lg:hidden dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
          >
            <Link href={isAuthenticated ? workspaceHref : "/register"}>
              {isAuthenticated ? workspaceLabel : "Get Started"}
            </Link>
          </Button>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full bg-card/70 shadow-xs backdrop-blur-md lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              lang="en"
              side="right"
              className="flex w-[88%] flex-col gap-0 rounded-l-3xl border-0 bg-linear-to-b from-card via-card to-primary/[0.06] p-0 shadow-2xl sm:max-w-sm"
            >
              <SheetHeader className="px-6 pt-7 pb-5">
                <SheetTitle className="flex items-center gap-2.5 text-lg font-semibold tracking-[-0.02em]">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-linear-to-br from-[#0b57d0] via-[#1a73e8] to-[#4f46e5] text-white shadow-xs">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="size-4"
                      aria-hidden="true"
                    >
                      <path
                        d="M4.5 6.75L12 18.25L19.5 6.75"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span>Vittimul</span>
                  <span className="rounded-full bg-primary/[0.09] px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-primary uppercase">
                    MCQ
                  </span>
                </SheetTitle>
              </SheetHeader>
              <nav
                aria-label="Mobile"
                className="flex flex-1 flex-col gap-1.5 overflow-auto px-4 py-2"
              >
                {NAV_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isLinkActive(link) ? "page" : undefined}
                    className={cn(
                      "flex items-center justify-between rounded-2xl px-4 py-3.5 text-[15px] font-medium transition-all",
                      isLinkActive(link)
                        ? "bg-linear-to-r from-primary/[0.12] to-primary/[0.05] text-primary shadow-xs"
                        : "text-muted-foreground hover:bg-secondary/75 hover:text-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {link.label}
                      {link.live && (
                        <span className="rounded-full bg-brand-google-green/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-success uppercase">
                          Live
                        </span>
                      )}
                    </span>
                    <ArrowRight
                      className="size-4 opacity-40"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </nav>
              <div className="flex flex-col gap-2.5 p-6">
                {isAuthenticated ? (
                  <>
                    <Button
                      asChild
                      className="h-11 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] text-white shadow-md dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
                    >
                      <Link
                        href={workspaceHref}
                        onClick={() => setMobileOpen(false)}
                      >
                        {workspaceLabel}
                      </Link>
                    </Button>
                    <SignOutButton
                      variant="ghost"
                      className="h-11 w-full justify-center rounded-full bg-secondary/80"
                    />
                  </>
                ) : (
                  <>
                    <Button
                      asChild
                      className="h-11 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] text-white shadow-md dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
                    >
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        Get Started
                        <ArrowRight className="size-4" data-icon="inline-end" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-11 rounded-full bg-secondary/80"
                    >
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        Sign In
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
