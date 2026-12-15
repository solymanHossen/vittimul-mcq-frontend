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
  { label: "হোম", href: "/" },
  { label: "কোর্স", href: "/study-materials" },
  { label: "পরীক্ষা", href: "/exams" },
  { label: "প্র্যাকটিস", href: "/quick-practice" },
  { label: "প্রিমিয়াম", href: "/pricing" },
]

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
}

function ProjectLogo() {
  return (
    <>
      <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
        <BookOpen className="size-5" aria-hidden="true" />
      </span>
      <span className="text-xl font-bold tracking-tight text-foreground">
        ভিত্তিমূল{" "}
        <span lang="en" className="text-sm font-semibold text-primary">
          MCQ
        </span>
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
  const workspaceLabel = isStaff ? "Admin Studio" : "ড্যাশবোর্ড"
  const isLinkActive = (link: NavLink) =>
    link.href === "/"
      ? pathname === "/"
      : pathname === link.href || pathname.startsWith(`${link.href}/`)

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      lang="bn"
      className={cn(
        "sticky top-0 z-50 h-20 w-full transition-[background-color,box-shadow] duration-200",
        scrolled
          ? "bg-card/88 shadow-xs backdrop-blur-xl"
          : "bg-transparent"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        মূল কনটেন্টে যান
      </a>

      <div className="container mx-auto flex h-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="ভিত্তিমূল MCQ হোম"
          className="flex shrink-0 items-center gap-2.5 rounded-full"
        >
          <ProjectLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-2 lg:flex xl:gap-5"
        >
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full text-[15px] whitespace-nowrap transition-colors",
                  active
                    ? "bg-[#d3e3fd] px-5 py-2 font-semibold text-primary dark:bg-primary/20"
                    : "px-3.5 py-2 font-medium text-foreground/85 hover:bg-card/70 hover:text-primary"
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <Link
            href="/question-bank"
            aria-label="প্রশ্ন খুঁজুন"
            title="প্রশ্ন খুঁজুন"
            className="hidden size-10 items-center justify-center rounded-full bg-card text-foreground/80 shadow-[0_2px_12px_rgba(15,23,42,0.06)] transition-all hover:text-primary hover:shadow-sm sm:inline-flex"
          >
            <Search className="size-4.5" aria-hidden="true" />
          </Link>

          <ThemeToggle title="থিম পরিবর্তন করুন" />

          <div className="hidden items-center gap-2.5 lg:flex">
            {isAuthenticated ? (
              <>
                <Button
                  asChild
                  size="sm"
                  className="h-10 rounded-full border-0 bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] px-5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(11,99,229,0.34)] transition-all hover:-translate-y-0.5 hover:brightness-105 dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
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
                  className="h-10 rounded-full bg-card px-4 text-sm shadow-[0_2px_12px_rgba(15,23,42,0.06)]"
                />
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-10 rounded-full bg-card px-5 text-sm font-medium text-foreground shadow-[0_2px_12px_rgba(15,23,42,0.07)] transition-all hover:bg-secondary/75 hover:text-foreground"
                >
                  <Link href="/login">লগইন</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="h-10 rounded-full border-0 bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] px-5.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(11,99,229,0.36)] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_26px_rgba(11,99,229,0.44)] hover:brightness-105 dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
                >
                  <Link href="/register">
                    ফ্রি অ্যাকাউন্ট তৈরি
                    <ArrowRight className="size-4" data-icon="inline-end" />
                  </Link>
                </Button>
              </>
            )}
          </div>

          <Button
            asChild
            size="sm"
            className="hidden h-9.5 rounded-full border-0 bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] px-4 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(11,99,229,0.32)] sm:inline-flex lg:hidden dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
          >
            <Link href={isAuthenticated ? workspaceHref : "/register"}>
              {isAuthenticated ? workspaceLabel : "শুরু করুন"}
            </Link>
          </Button>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full bg-card/85 shadow-xs lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              lang="bn"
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
                          ? "bg-[#d3e3fd] font-semibold text-primary dark:bg-primary/20"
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
                  প্রশ্ন খুঁজুন
                </Link>
              </nav>
              <div className="flex flex-col gap-2.5 p-6">
                {isAuthenticated ? (
                  <>
                    <Button
                      asChild
                      className="h-11 rounded-full border-0 bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] text-white shadow-md dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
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
                      className="h-11 rounded-full border-0 bg-linear-to-r from-[#004ec7] via-[#0b63e5] to-[#1a73e8] text-white shadow-md dark:from-primary dark:to-[#93c5fd] dark:text-[#062e6f]"
                    >
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        ফ্রি অ্যাকাউন্ট তৈরি
                        <ArrowRight className="size-4" data-icon="inline-end" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-11 rounded-full bg-secondary"
                    >
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        লগইন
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
