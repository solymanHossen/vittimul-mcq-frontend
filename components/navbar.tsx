"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { useAuth } from "@/components/auth-provider"
import { useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { SignOutButton } from "@/components/sign-out-button"
import { cn } from "@/lib/utils"
import {
  GraduationCap,
  Sun,
  Moon,
  LayoutDashboard,
  Search,
  Menu,
} from "lucide-react"

interface NavLink {
  label: string
  href: string
  sectionId: string | null
  live?: boolean
}

const NAV_LINKS: NavLink[] = [
  { label: "Home", href: "/", sectionId: null },
  {
    label: "Live Exams",
    href: "/#live-demo",
    sectionId: "live-demo",
    live: true,
  },
  { label: "Question Bank", href: "/#categories", sectionId: "categories" },
  {
    label: "Schedule",
    href: "/#upcoming-exams",
    sectionId: "upcoming-exams",
  },
  { label: "Analytics", href: "/#features", sectionId: "features" },
]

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
  const { user, status } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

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
        : isHome && !activeSection,
    [activeSection, isHome]
  )

  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const searchRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!searchOpen) return

    function onPointerDown(event: PointerEvent) {
      if (!searchRef.current?.contains(event.target as Node)) {
        setSearchOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSearchOpen(false)
    }

    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [searchOpen])

  const results = NAV_LINKS.filter((link) =>
    link.label.toLowerCase().includes(query.trim().toLowerCase())
  )

  function goTo(href: string) {
    setSearchOpen(false)
    setQuery("")
    if (href === "/" && isHome) {
      window.scrollTo({ top: 0, behavior: "smooth" })
      return
    }
    router.push(href)
  }

  return (
    <header className="landing-theme sticky top-0 z-50 w-full bg-background">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Vittimul MCQ home"
          className="flex shrink-0 items-center gap-2.5 rounded-full text-[22px] font-medium tracking-tight text-foreground"
        >
          <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <GraduationCap className="size-6" aria-hidden="true" />
          </span>
          <span>
            Vittimul{" "}
            <span className="font-normal text-muted-foreground">MCQ</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 xl:flex">
          {NAV_LINKS.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {link.live && (
                  <span
                    className="size-1.5 rounded-full bg-current"
                    aria-hidden="true"
                  />
                )}
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <div ref={searchRef} className="relative hidden sm:block">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Search sections"
              aria-label="Search sections"
              aria-expanded={searchOpen}
              aria-controls="header-search-results"
              onClick={() => setSearchOpen((open) => !open)}
            >
              <Search aria-hidden="true" />
            </Button>
            {searchOpen && (
              <div
                id="header-search-results"
                className="absolute top-13 right-0 w-80 rounded-3xl border border-border bg-popover p-3 shadow-lg"
              >
                <Input
                  autoFocus
                  aria-label="Find a section"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Find a section"
                />
                <ul className="mt-2 max-h-64 overflow-auto">
                  {results.length === 0 ? (
                    <li className="p-3 text-sm text-muted-foreground">
                      No matching sections
                    </li>
                  ) : (
                    results.map((item) => (
                      <li key={item.href}>
                        <button
                          type="button"
                          onClick={() => goTo(item.href)}
                          className="flex w-full items-center rounded-2xl px-3 py-3 text-left text-sm text-foreground transition-colors hover:bg-muted"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}
          </div>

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

          <div className="ml-1 hidden min-w-48 items-center justify-end gap-1 xl:flex">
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

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="xl:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="landing-theme flex w-[88%] flex-col gap-0 rounded-l-3xl p-0 sm:max-w-sm"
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
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {link.live && (
                      <span
                        className="size-1.5 rounded-full bg-current"
                        aria-hidden="true"
                      />
                    )}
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
