"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import {
  ArrowRight,
  BookOpen,
  LayoutDashboard,
  Menu,
  Search,
} from "lucide-react"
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
}

const NAV_LINKS: NavLink[] = [
  { label: "Home", href: "/" },
  { label: "Courses", href: "/study-materials" },
  { label: "Exams", href: "/exams" },
  { label: "Practice", href: "/quick-practice" },
  { label: "Premium", href: "/pricing" },
]

const BLUE_PILL_CLASS =
  "group border-0 bg-[#1d6ef0] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(29,110,240,0.44),0_2px_6px_-1px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_14px_28px_-6px_rgba(21,92,212,0.5),0_4px_10px_-2px_rgba(15,23,42,0.1)] active:translate-y-0 active:scale-[0.985] dark:bg-primary dark:text-primary-foreground dark:shadow-[0_8px_20px_-6px_rgba(168,199,250,0.28)] dark:hover:bg-[#b8d2fb]"

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
}

function ProjectLogo() {
  return (
    <>
      <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-[#1d6ef0] text-white shadow-[0_4px_12px_-2px_rgba(29,110,240,0.38),inset_0_1px_0_rgba(255,255,255,0.18)] dark:bg-primary dark:text-primary-foreground dark:shadow-none">
        <BookOpen className="size-5" aria-hidden="true" />
      </span>
      <span className="text-[20px] font-bold tracking-[-0.03em] text-[#0f172a] dark:text-foreground">
        Vittimul<span className="text-[#1d6ef0] dark:text-primary">MCQ</span>
      </span>
    </>
  )
}

export function Navbar() {
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 12,
    () => false
  )
  const { user, status } = useAuth()
  const pathname = usePathname()

  const isAuthenticated = status === "authenticated" && Boolean(user)
  const isStaff = isAuthenticated && isStaffRole(user?.role)
  const workspaceHref = getDefaultWorkspaceRoute(user?.role)
  const workspaceLabel = isStaff ? "Admin Studio" : "Dashboard"
  const isLinkActive = (link: NavLink) =>
    link.href === "/"
      ? pathname === "/"
      : pathname === link.href || pathname.startsWith(`${link.href}/`)

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      lang="en"
      className={cn(
        "sticky top-0 z-50 h-18 w-full transition-[background-color,box-shadow] duration-200 xl:h-20",
        scrolled
          ? "bg-card/90 shadow-[0_4px_20px_rgba(15,23,42,0.06)] backdrop-blur-xl"
          : "bg-transparent"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      <div className="landing-container flex h-full items-center justify-between gap-3">
        <div className="flex shrink-0 items-center gap-5 xl:gap-7">
          <Link
            href="/"
            aria-label="Vittimul MCQ Home"
            className="flex shrink-0 items-center gap-2.5 rounded-full"
          >
            <ProjectLogo />
          </Link>
          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-[#d5dfee] lg:block dark:bg-border/60"
          />
        </div>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 lg:flex xl:gap-5 2xl:gap-7"
        >
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full text-[14.5px] whitespace-nowrap transition-colors xl:text-[15px]",
                  active
                    ? "bg-linear-to-r from-[#d4e7fe] to-[#c4dffc] px-5 py-1.5 font-semibold text-[#0b57d0] dark:bg-primary/20 dark:from-primary/20 dark:to-primary/20 dark:text-primary"
                    : "px-3.5 py-1.5 font-medium text-[#0f172a] hover:bg-card/80 hover:text-[#0a63ee] dark:text-foreground/85 dark:hover:text-primary"
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <Link
            href="/question-bank"
            aria-label="Search questions"
            title="Search questions"
            className="hidden size-9.5 items-center justify-center rounded-full bg-card text-[#0f172a] shadow-[0_4px_14px_rgba(15,23,42,0.06)] ring-1 ring-[#cfdcf0]/85 transition-all hover:text-[#0a63ee] hover:shadow-md sm:inline-flex xl:size-10 dark:text-foreground/85 dark:ring-border/50"
          >
            <Search className="size-4" strokeWidth={2.2} aria-hidden="true" />
          </Link>

          <ThemeToggle title="Toggle theme" />

          <div className="hidden items-center gap-2 lg:flex xl:gap-2.5">
            {isAuthenticated ? (
              <>
                <Button
                  asChild
                  size="sm"
                  className={cn(
                    BLUE_PILL_CLASS,
                    "h-9.5 rounded-full px-4.5 text-[13.5px] xl:h-10 xl:px-5 xl:text-[14px]"
                  )}
                >
                  <Link href={workspaceHref}>
                    <LayoutDashboard
                      className="size-4"
                      data-icon="inline-start"
                    />
                    {workspaceLabel}
                  </Link>
                </Button>
                <SignOutButton
                  variant="ghost"
                  className="h-9.5 rounded-full bg-card px-4 text-[13.5px] shadow-[0_4px_14px_rgba(15,23,42,0.06)] ring-1 ring-[#cfdcf0]/90 xl:h-10 xl:text-[14px] dark:ring-border/50"
                />
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-9.5 rounded-full bg-card px-4.5 text-[13.5px] font-medium text-[#07142b] shadow-[0_4px_14px_rgba(15,23,42,0.06)] ring-1 ring-[#cfdcf0]/90 transition-all hover:bg-[#f4f7fc] hover:text-[#07142b] xl:h-10 xl:px-5.5 xl:text-[14px] dark:text-foreground dark:ring-border/50"
                >
                  <Link href="/login">Log In</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className={cn(
                    BLUE_PILL_CLASS,
                    "h-9.5 rounded-full px-4.5 text-[13.5px] xl:h-10 xl:px-5.5 xl:text-[14px]"
                  )}
                >
                  <Link href="/register">
                    Create Free Account
                    <ArrowRight
                      className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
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
            className={cn(
              BLUE_PILL_CLASS,
              "hidden h-9 rounded-full px-4 text-sm sm:inline-flex lg:hidden"
            )}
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
                className="rounded-full bg-card/90 shadow-xs ring-1 ring-border/40 lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              lang="en"
              side="right"
              className="flex w-[86%] flex-col gap-0 rounded-l-3xl border-0 bg-card p-0 shadow-xl sm:max-w-sm"
            >
              <SheetHeader className="px-6 pt-7 pb-4">
                <SheetTitle className="flex items-center gap-2.5">
                  <ProjectLogo />
                </SheetTitle>
              </SheetHeader>
              <nav
                aria-label="Mobile"
                className="flex flex-1 flex-col gap-1.5 overflow-auto px-4 py-2"
              >
                {NAV_LINKS.map((link) => {
                  const active = isLinkActive(link)
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center rounded-full px-5 py-3.5 text-base font-medium transition-colors",
                        active
                          ? "bg-[#cce1fc] font-semibold text-[#0b57d0] dark:bg-primary/20 dark:text-primary"
                          : "text-foreground/80 hover:bg-secondary"
                      )}
                    >
                      {link.label}
                    </Link>
                  )
                })}
                <Link
                  href="/question-bank"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-full px-5 py-3.5 text-base font-medium text-foreground/80 transition-colors hover:bg-secondary"
                >
                  <Search className="size-4" aria-hidden="true" />
                  Question Bank
                </Link>
              </nav>
              <div className="flex flex-col gap-2.5 p-6">
                {isAuthenticated ? (
                  <>
                    <Button
                      asChild
                      className={cn(BLUE_PILL_CLASS, "h-11 rounded-full")}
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
                      className="h-11 w-full justify-center rounded-full bg-secondary"
                    />
                  </>
                ) : (
                  <>
                    <Button
                      asChild
                      className={cn(BLUE_PILL_CLASS, "h-11 rounded-full")}
                    >
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        Create Free Account
                        <ArrowRight className="size-4" data-icon="inline-end" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-11 rounded-full bg-secondary"
                    >
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        Log In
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
