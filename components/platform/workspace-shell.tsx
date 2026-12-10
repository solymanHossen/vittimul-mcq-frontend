"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { SignOutButton } from "@/components/sign-out-button"
import { cn } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import {
  GraduationCap,
  LayoutDashboard,
  Timer,
  BrainCircuit,
  Swords,
  Shield,
} from "lucide-react"

interface WorkspaceShellProps {
  user: SafeUser
  children: React.ReactNode
}

export function WorkspaceShell({ user, children }: WorkspaceShellProps) {
  const pathname = usePathname()
  const isAdmin =
    user.role === "ADMIN" ||
    user.role === "SUPER_ADMIN" ||
    user.role === "TEACHER"

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/exams", label: "Live Exams", icon: Timer },
    { href: "/practice", label: "FSRS Review", icon: BrainCircuit },
    { href: "/challenges", label: "Challenges", icon: Swords },
    ...(isAdmin ? [{ href: "/admin", label: "Admin Studio", icon: Shield }] : []),
  ]

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/85 backdrop-blur-xl">
        <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight">
                Vittimul<span className="ml-1 font-black text-primary">MCQ</span>
              </span>
              <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                UttorPrep Engine
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Workspace">
            {navItems.map((item) => {
              const Icon = item.icon
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden flex-col text-right sm:flex">
              <span className="text-xs font-semibold text-foreground">
                {user.name || user.email}
              </span>
              <span className="text-[10px] tracking-wider text-muted-foreground uppercase">
                {user.role}
              </span>
            </div>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  )
}
