"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { ArrowRight, LayoutDashboard, Menu, Search } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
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

const BN_NAV_LABELS: Record<string, string> = {
  Home: "হোম",
  Subjects: "বিষয়সমূহ",
  Questions: "প্রশ্নব্যাংক",
  Demo: "অনুশীলন",
  Help: "সাধারণ প্রশ্ন",
  Courses: "শিক্ষাসামগ্রী",
  Exams: "পরীক্ষা",
  Practice: "অনুশীলন",
  Premium: "প্রিমিয়াম",
}

const PRIMARY_PILL_CLASS =
  "group rounded-full bg-primary font-semibold text-primary-foreground shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:bg-primary/92 hover:shadow-md"

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true })
  return () => window.removeEventListener("scroll", callback)
}

export function Navbar({ locale = "en" }: { locale?: "en" | "bn" }) {
  const isBn = locale === "bn"
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 12,
    () => false
  )
  const { user, status } = useAuth()
  const pathname = usePathname()
  const navLinks =
    pathname === "/" && isBn
      ? [
          { label: "Subjects", href: "#categories" },
          { label: "Questions", href: "#features" },
          { label: "Demo", href: "#live-demo" },
          { label: "Exams", href: "#upcoming-exams" },
          { label: "Premium", href: "/pricing" },
          { label: "Help", href: "#how-it-works" },
        ]
      : NAV_LINKS

  const isAuthenticated = status === "authenticated" && Boolean(user)
  const isStaff = isAuthenticated && isStaffRole(user?.role)
  const workspaceHref = getDefaultWorkspaceRoute(user?.role)
  const workspaceLabel = isStaff
    ? isBn
      ? "অ্যাডমিন স্টুডিও"
      : "Admin Studio"
    : isBn
      ? "ড্যাশবোর্ড"
      : "Dashboard"
  const isLinkActive = (link: NavLink) =>
    link.href === "/"
      ? pathname === "/"
      : pathname === link.href || pathname.startsWith(`${link.href}/`)

  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <header
      lang={locale}
      className={cn(
        "sticky top-0 z-50 h-20 w-full transition-[background-color,border-color,box-shadow] duration-200 ease-out xl:h-20",
        scrolled
          ? "bg-background/92 shadow-xs backdrop-blur-md"
          : "bg-background/95 backdrop-blur-md"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
      >
        {isBn ? "মূল অংশে যান" : "Skip to main content"}
      </a>

      <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8 flex h-full items-center justify-between gap-3">
        <Link
          href="/"
          aria-label={isBn ? "ভিত্তিমূল MCQ হোম" : "Vittimul MCQ Home"}
          className="flex shrink-0 items-center rounded-xl transition-opacity duration-200 ease-out hover:opacity-90"
        >
          <BrandLogo />
        </Link>

        <nav
          aria-label={isBn ? "প্রধান নেভিগেশন" : "Primary"}
          className="hidden items-center gap-1 lg:flex xl:gap-2"
        >
          {navLinks.map((link) => {
            const active = isLinkActive(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ease-out",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground/70 hover:bg-accent/60 hover:text-foreground"
                )}
              >
                {isBn ? BN_NAV_LABELS[link.label] : link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/question-bank"
            aria-label={isBn ? "প্রশ্ন খুঁজুন" : "Search questions"}
            title={isBn ? "প্রশ্ন খুঁজুন" : "Search questions"}
            className="hidden size-11 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-accent hover:text-primary xl:inline-flex"
          >
            <Search className="size-4" strokeWidth={2} aria-hidden="true" />
          </Link>

          <ThemeToggle
            title={isBn ? "থিম পরিবর্তন" : "Toggle theme"}
            ariaLabel={isBn ? "থিম পরিবর্তন" : "Toggle theme"}
            className="size-11 rounded-full text-foreground/75 transition-colors hover:bg-accent hover:text-primary"
          />

          <div className="hidden items-center gap-2 lg:flex">
            {isAuthenticated ? (
              <>
                <Button
                  asChild
                  size="sm"
                  className={cn(PRIMARY_PILL_CLASS, "h-11 px-5 text-sm")}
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
                  label={isBn ? "লগ আউট" : "Sign Out"}
                  loadingLabel={isBn ? "লগ আউট হচ্ছে..." : "Signing out..."}
                  className="h-9.5 rounded-full bg-card px-4 text-sm shadow-xs xl:h-10"
                />
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-11 rounded-full px-4 text-sm font-bold text-foreground transition-colors hover:bg-accent"
                >
                  <Link href="/login">{isBn ? "লগ ইন" : "Log In"}</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className={cn(PRIMARY_PILL_CLASS, "h-11 px-5 text-sm")}
                >
                  <Link href="/register">
                    {isBn ? "শুরু করুন" : "Get Started"}
                    <ArrowRight
                      className="size-4 transition-colors duration-150 ease-out"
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
              PRIMARY_PILL_CLASS,
              "hidden h-9 px-4 text-sm sm:inline-flex lg:hidden"
            )}
          >
            <Link href={isAuthenticated ? workspaceHref : "/register"}>
              {isAuthenticated
                ? workspaceLabel
                : isBn
                  ? "শুরু করুন"
                  : "Get Started"}
            </Link>
          </Button>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 rounded-full bg-card/90 shadow-xs lg:hidden"
                aria-label={isBn ? "মেনু খুলুন" : "Open menu"}
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              lang={locale}
              side="right"
              className="flex w-[86%] flex-col gap-0 rounded-l-3xl bg-card p-0 shadow-xl sm:max-w-sm"
            >
              <SheetHeader className="px-6 pt-7 pb-4">
                <SheetTitle className="flex items-center gap-2.5">
                  <BrandLogo />
                </SheetTitle>
              </SheetHeader>
              <nav
                aria-label={isBn ? "মোবাইল নেভিগেশন" : "Mobile"}
                className="flex flex-1 flex-col gap-1.5 overflow-auto px-4 py-2"
              >
                {navLinks.map((link) => {
                  const active = isLinkActive(link)
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center rounded-full px-5 py-3.5 text-base font-medium transition-colors duration-200 ease-out",
                        active
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-foreground/80 hover:bg-accent"
                      )}
                    >
                      {isBn ? BN_NAV_LABELS[link.label] : link.label}
                    </Link>
                  )
                })}
                <Link
                  href="/question-bank"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-full px-5 py-3.5 text-base font-medium text-foreground/80 transition-colors duration-200 ease-out hover:bg-accent"
                >
                  <Search className="size-4" aria-hidden="true" />
                  {isBn ? "প্রশ্নব্যাংক" : "Question Bank"}
                </Link>
              </nav>
              <div className="flex flex-col gap-2.5 p-6">
                {isAuthenticated ? (
                  <>
                    <Button asChild className={cn(PRIMARY_PILL_CLASS, "h-11")}>
                      <Link
                        href={workspaceHref}
                        onClick={() => setMobileOpen(false)}
                      >
                        {workspaceLabel}
                      </Link>
                    </Button>
                    <SignOutButton
                      variant="ghost"
                      label={isBn ? "লগ আউট" : "Sign Out"}
                      loadingLabel={isBn ? "সাইন আউট হচ্ছে..." : "Signing out..."}
                      className="h-11 w-full justify-center rounded-full bg-accent text-foreground"
                    />
                  </>
                ) : (
                  <>
                    <Button asChild className={cn(PRIMARY_PILL_CLASS, "h-11")}>
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      >
                        {isBn ? "শুরু করুন" : "Get Started"}
                        <ArrowRight className="size-4" data-icon="inline-end" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-11 rounded-full bg-accent text-foreground"
                    >
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        {isBn ? "লগ ইন" : "Log In"}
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
