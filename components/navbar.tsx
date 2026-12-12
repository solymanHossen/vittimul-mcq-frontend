"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { useAuth } from "@/components/auth-provider"
import { useSyncExternalStore } from "react"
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
import { GraduationCap, Sun, Moon, LayoutDashboard, Menu } from "lucide-react"

interface NavLink {
  label: string
  href: string
  sectionId: string | null
}

const NAV_LINKS: NavLink[] = [
  { label: "Practice", href: "/quick-practice", sectionId: null },
  {
    label: "Live exams",
    href: "/#upcoming-exams",
    sectionId: "upcoming-exams",
  },
  { label: "Question bank", href: "/question-bank", sectionId: null },
  { label: "How it works", href: "/#how-it-works", sectionId: "how-it-works" },
]

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
}

const SECTION_IDS = NAV_LINKS.map((link) => link.sectionId).filter(
  (id): id is string => id !== null
)
const SECTION_SELECTOR = SECTION_IDS.map((id) => `#${id}`).join(", ")

// Header height plus a small margin — a section counts as "active" once
// it has scrolled up past this line, not merely while centered on screen.
// This stays correct even for short sections (e.g. the stats bar).
const ACTIVE_LINE_OFFSET = 96

const emptySubscribe = () => () => {}

function useScrollSpy(enabled: boolean) {
  const [activeId, setActiveId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!enabled) return

    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(SECTION_SELECTOR)
    )
    if (elements.length === 0) return

    function update() {
      let current: string | null = null
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= ACTIVE_LINE_OFFSET) {
          current = el.id
        }
      }
      setActiveId(current)
    }

    update()
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
    }
  }, [enabled])

  return activeId
}

export function Navbar() {
  const { resolvedTheme, setTheme } = useTheme()
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 12,
    () => false
  )
  const { user, status } = useAuth()
  const pathname = usePathname()

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  const isAuthenticated = status === "authenticated" && Boolean(user)
  const isHome = pathname === "/"
  const activeSection = useScrollSpy(isHome)

  const isLinkActive = React.useCallback(
    (link: NavLink) =>
      link.sectionId
        ? activeSection === link.sectionId
        : pathname === link.href && (link.href !== "/" || !activeSection),
    [activeSection, pathname]
  )

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-[background-color,border-color,box-shadow] duration-200",
        scrolled
          ? "border-border/60 bg-background/95 shadow-sm backdrop-blur-xl"
          : "border-transparent bg-background"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="landing-container flex h-20 items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="Vittimul MCQ home"
          className="flex shrink-0 items-center gap-2.5 rounded-full text-xl font-medium tracking-tight text-foreground"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="size-5" aria-hidden="true" />
          </span>
          <span>
            Vittimul{" "}
            <span className="font-normal text-muted-foreground">MCQ</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-2.5 text-[15px] font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <div className="size-10">
            {mounted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
                title="Toggle theme (or press D)"
                aria-label="Toggle theme"
              >
                {resolvedTheme === "dark" ? (
                  <Sun aria-hidden="true" />
                ) : (
                  <Moon aria-hidden="true" />
                )}
              </Button>
            )}
          </div>

          <div className="ml-1 hidden min-w-48 items-center justify-end gap-1 lg:flex">
            {mounted &&
              (isAuthenticated ? (
                <>
                  <Button asChild size="sm">
                    <Link href="/dashboard">
                      <LayoutDashboard data-icon="inline-start" />
                      Dashboard
                    </Link>
                  </Button>
                  <SignOutButton variant="ghost" />
                </>
              ) : (
                <>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/login">Sign in</Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/register">Get started</Link>
                  </Button>
                </>
              ))}
          </div>

          {mounted && (
            <Button
              asChild
              size="sm"
              className="hidden sm:inline-flex lg:hidden"
            >
              <Link href={isAuthenticated ? "/dashboard" : "/register"}>
                {isAuthenticated ? "Dashboard" : "Get started"}
              </Link>
            </Button>
          )}

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-[88%] flex-col gap-0 rounded-l-3xl p-0 sm:max-w-sm"
            >
              <SheetHeader className="px-6 pt-7 pb-5">
                <SheetTitle className="text-xl font-medium">
                  Vittimul MCQ
                </SheetTitle>
              </SheetHeader>
              <nav
                aria-label="Mobile"
                className="flex flex-1 flex-col gap-2 overflow-auto px-4 py-2"
              >
                {NAV_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isLinkActive(link) ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-full px-5 py-4 text-base font-medium transition-colors",
                      isLinkActive(link)
                        ? "text-primary"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="flex flex-col gap-3 p-6">
                {isAuthenticated ? (
                  <>
                    <Button asChild>
                      <Link
                        href="/dashboard"
                        onClick={() => setMobileOpen(false)}
                      >
                        Dashboard
                      </Link>
                    </Button>
                    <SignOutButton
                      variant="outline"
                      className="w-full justify-center"
                    />
                  </>
                ) : (
                  <>
                    <Button asChild>
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        Get started
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        Sign in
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
