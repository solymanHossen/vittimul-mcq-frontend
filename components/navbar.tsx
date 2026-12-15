"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { BookOpen, LayoutDashboard, Menu } from "lucide-react"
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
  { label: "Subjects", href: "/#categories" },
  { label: "Study", href: "/study-materials" },
  { label: "Live Exams", href: "/exams" },
  { label: "Question Bank", href: "/question-bank" },
  { label: "Practice", href: "/quick-practice" },
  { label: "Pricing", href: "/pricing" },
]

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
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
    pathname === link.href || pathname.startsWith(`${link.href}/`)

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      lang="en"
      className={cn(
        "sticky top-0 z-50 w-full transition-[background-color,box-shadow] duration-200",
        scrolled
          ? "bg-background/85 shadow-sm backdrop-blur-xl"
          : "bg-background/75 backdrop-blur-md"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <div className="container mx-auto flex h-18 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Vittimul MCQ Home"
          className="group flex shrink-0 items-center gap-2.5 rounded-full text-lg font-semibold tracking-tight text-foreground"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary/80 text-primary-foreground shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105">
            <BookOpen className="size-4.5" aria-hidden="true" />
          </span>
          <span className="flex items-baseline gap-1.5">
            <span>Vittimul</span>
            <span className="rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary">
              MCQ
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 rounded-full bg-secondary/45 p-1 lg:flex"
        >
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-2 text-sm font-medium transition-all duration-200",
                  active
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                )}
              >
                {link.label}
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
                  className="h-9 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 px-4 text-sm font-medium text-primary-foreground shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
                >
                  <Link href={workspaceHref}>
                    <LayoutDashboard
                      className="size-3.5"
                      data-icon="inline-start"
                    />
                    {workspaceLabel}
                  </Link>
                </Button>
                <SignOutButton variant="ghost" className="h-9 rounded-full" />
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-9 rounded-full px-4 text-sm font-medium"
                >
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="h-9 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 px-4.5 text-sm font-medium text-primary-foreground shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
                >
                  <Link href="/register">Get Started</Link>
                </Button>
              </>
            )}
          </div>

          <Button
            asChild
            size="sm"
            className="hidden h-9 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 px-4 text-sm font-medium text-primary-foreground shadow-xs sm:inline-flex lg:hidden"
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
                className="rounded-full lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              lang="en"
              side="right"
              className="flex w-[88%] flex-col gap-0 rounded-l-3xl border-0 bg-linear-to-b from-card via-card to-primary/[0.04] p-0 sm:max-w-sm"
            >
              <SheetHeader className="px-6 pt-7 pb-5">
                <SheetTitle className="flex items-center gap-2 text-lg font-semibold">
                  <span>Vittimul</span>
                  <span className="rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11px] font-semibold text-primary">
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
                      "flex items-center gap-2 rounded-full px-5 py-3.5 text-base font-medium transition-colors",
                      isLinkActive(link)
                        ? "bg-primary/[0.08] text-primary"
                        : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="flex flex-col gap-2.5 p-6">
                {isAuthenticated ? (
                  <>
                    <Button
                      asChild
                      className="h-11 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 text-primary-foreground shadow-xs"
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
                      className="h-11 w-full justify-center rounded-full bg-secondary/75"
                    />
                  </>
                ) : (
                  <>
                    <Button
                      asChild
                      className="h-11 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 text-primary-foreground shadow-xs"
                    >
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        Get Started
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-11 rounded-full bg-secondary/75"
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
