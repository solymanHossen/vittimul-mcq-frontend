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
    { href: "/exams", label: "Live Exams", icon: Timer },
    { href: "/practice", label: "FSRS Review", icon: BrainCircuit },
    { href: "/challenges", label: "Challenges", icon: Swords },
    ...(isStaff
      ? [{ href: "/admin", label: "Admin Studio", icon: Shield }]
      : []),
  ]

  const initials = getInitials(user.name, user.email)

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Google One style crisp white header with bottom-bar active indicator */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-md">
        <div className="container mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex h-full items-center gap-8">
            <Link
              href="/dashboard"
              className="flex items-center gap-1 text-[1.25rem] font-normal tracking-tight"
            >
              <span className="font-semibold text-primary">Vittimul</span>
              <span className="text-muted-foreground">MCQ</span>
            </Link>

            <nav
              className="hidden h-full items-center gap-6 md:flex"
              aria-label="Workspace"
            >
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-full items-center text-[13.5px] font-medium transition-colors",
                      active
                        ? "text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden
                        className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-primary"
                      />
                    )}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {mounted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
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

            <div className="hidden items-center gap-2 rounded-full bg-secondary py-1 pr-3.5 pl-1 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                {initials}
              </span>
              <span className="max-w-[140px] truncate text-xs font-medium text-foreground">
                {user.name || user.email}
              </span>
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
                  className="md:hidden"
                  aria-label="Open workspace menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="flex w-[85%] flex-col bg-background p-0 sm:max-w-xs"
              >
                <SheetHeader className="border-b border-border p-5 text-left">
                  <SheetTitle className="flex items-center gap-3 text-sm font-semibold">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {initials}
                    </span>
                    <div className="flex flex-col">
                      <span>{user.name || user.email}</span>
                      <Badge variant="secondary" className="mt-1 w-fit text-[10px]">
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
                          "flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground"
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

      <main className="container mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  )
}
