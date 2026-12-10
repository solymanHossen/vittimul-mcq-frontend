"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { SignOutButton } from "@/components/sign-out-button"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import {
  GraduationCap,
  LayoutDashboard,
  Timer,
  BrainCircuit,
  Swords,
  Shield,
  Sun,
  Moon,
  Menu,
} from "lucide-react"

interface WorkspaceShellProps {
  user: SafeUser
  children: React.ReactNode
}

const emptySubscribe = () => () => {}

function getInitials(name: string | null, email: string): string {
  const source = (name || email).trim()
  const parts = source.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export function WorkspaceShell({ user, children }: WorkspaceShellProps) {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  const isStaff =
    user.role === "ADMIN" ||
    user.role === "SUPER_ADMIN" ||
    user.role === "TEACHER"

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/exams", label: "Live Exams", icon: Timer, live: true },
    { href: "/practice", label: "FSRS Review", icon: BrainCircuit },
    { href: "/challenges", label: "Challenges", icon: Swords },
    ...(isStaff
      ? [{ href: "/admin", label: "Admin Studio", icon: Shield }]
      : []),
  ]

  const initials = getInitials(user.name, user.email)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/dashboard" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-transform duration-150 group-hover:scale-105">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-[15px] font-extrabold tracking-tight">
                Vittimul<span className="ml-0.5 text-primary">MCQ</span>
              </span>
              <span className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                UttorPrep Suite
              </span>
            </div>
          </Link>

          <nav
            className="hidden items-center gap-1 rounded-xl border border-border/60 bg-secondary/50 p-1 md:flex"
            aria-label="Workspace"
          >
            {navItems.map((item) => {
              const Icon = item.icon
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150",
                    active
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                  {item.live && (
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-accent"
                    />
                  )}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            {mounted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-muted-foreground hover:text-foreground"
                aria-label="Toggle theme"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
            )}

            <div className="hidden items-center gap-2.5 rounded-full border border-border/70 bg-card py-1 pr-3 pl-1 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {initials}
              </span>
              <div className="flex flex-col leading-tight">
                <span className="max-w-[130px] truncate text-xs font-semibold">
                  {user.name || user.email}
                </span>
                <span className="text-[10px] font-medium text-muted-foreground uppercase">
                  {user.role}
                </span>
              </div>
            </div>

            <div className="hidden sm:block">
              <SignOutButton />
            </div>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 md:hidden"
                  aria-label="Open workspace menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="flex w-[85%] flex-col p-0 sm:max-w-xs">
                <SheetHeader className="border-b border-border p-4 text-left">
                  <SheetTitle className="flex items-center gap-2 text-sm font-bold">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                      {initials}
                    </span>
                    <div className="flex flex-col">
                      <span>{user.name || user.email}</span>
                      <Badge variant="secondary" className="mt-0.5 w-fit text-[10px]">
                        {user.role}
                      </Badge>
                    </div>
                  </SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Mobile workspace"
                  className="flex flex-1 flex-col gap-1 p-3"
                >
                  {navItems.map((item) => {
                    const Icon = item.icon
                    const active =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    )
                  })}
                </nav>
                <div className="border-t border-border p-4">
                  <SignOutButton className="w-full justify-center" />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  )
}
