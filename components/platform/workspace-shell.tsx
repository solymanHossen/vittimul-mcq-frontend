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
  BookOpen,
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
    { href: "/exams", label: "Exams", icon: Timer },
    { href: "/practice", label: "Review", icon: BookOpen },
    { href: "/challenges", label: "Challenges", icon: Swords },
    ...(isStaff ? [{ href: "/admin", label: "Admin", icon: Shield }] : []),
  ]

  const initials = getInitials(user.name, user.email)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-md">
        <div className="container mx-auto flex h-18 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex h-full items-center gap-10">
            <Link
              href="/dashboard"
              className="text-xl font-semibold tracking-tight text-foreground"
            >
              Vittimul MCQ
            </Link>

            <nav
              className="hidden h-full items-center gap-7 md:flex"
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
                      "relative flex h-full items-center text-sm font-medium transition-colors",
                      active
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                      />
                    )}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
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

            <div className="hidden items-center gap-2.5 rounded-full border border-border bg-secondary py-1.5 pr-4 pl-1.5 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </span>
              <span className="max-w-[140px] truncate text-sm font-medium text-foreground">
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
                      <Badge variant="secondary" className="mt-1 w-fit">
                        {user.role}
                      </Badge>
                    </div>
                  </SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Mobile workspace"
                  className="flex flex-1 flex-col gap-1.5 p-4"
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
                          "flex items-center gap-3 rounded-full px-4 py-3 text-sm font-medium transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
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

      <main className="container mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  )
}
