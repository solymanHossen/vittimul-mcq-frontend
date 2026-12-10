"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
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
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import type { WorkspaceNotification } from "@/types/domain"
import {
  LayoutDashboard,
  BookOpen,
  Timer,
  Zap,
  Database,
  Layers,
  Swords,
  Bot,
  Users,
  MessageSquare,
  Trophy,
  BarChart3,
  Shield,
  Sun,
  Moon,
  Menu,
  Bell,
  Flame,
  ChevronDown,
  Check,
  Sparkles,
} from "lucide-react"

interface WorkspaceShellProps {
  user: SafeUser
  children: React.ReactNode
}

const emptySubscribe = () => () => {}

const TRACK_STORAGE_KEY = "vittimul:selectedTrack"

function subscribeTrack(callback: () => void) {
  window.addEventListener("vittimul:track-change", callback)
  window.addEventListener("storage", callback)
  return () => {
    window.removeEventListener("vittimul:track-change", callback)
    window.removeEventListener("storage", callback)
  }
}

function getTrackSnapshot(): string {
  try {
    return window.localStorage.getItem(TRACK_STORAGE_KEY) || "BCS"
  } catch {
    return "BCS"
  }
}

const TRACK_OPTIONS = [
  "BCS",
  "DU Science",
  "DU Arts",
  "DU Commerce",
  "Medical",
  "Bank",
  "NTRCA",
] as const

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/study-materials": "Study Materials",
  "/exams": "Live Exams",
  "/quick-practice": "Quick Practice",
  "/question-bank": "Question Bank",
  "/practice": "Spaced Review",
  "/challenges": "Battle Arena",
  "/ai-tutor": "AI Tutor",
  "/community": "Community",
  "/messages": "Messages",
  "/leaderboard": "Leaderboard",
  "/analytics": "Analytics",
  "/admin": "Admin Studio",
}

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
  const [trackMenuOpen, setTrackMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [xp, setXp] = useState<number>(0)
  const [streakDays, setStreakDays] = useState<number>(1)
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>(
    []
  )

  const selectedTrack = useSyncExternalStore(
    subscribeTrack,
    getTrackSnapshot,
    () => "BCS"
  )

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  useEffect(() => {
    let active = true
    async function loadHeaderMetrics() {
      try {
        const res = await api.get<{
          xp: number
          streakDays: number
          notifications: WorkspaceNotification[]
        }>("/workspace/summary")
        if (!active || !res.data) return
        if (typeof res.data.xp === "number") setXp(res.data.xp)
        if (typeof res.data.streakDays === "number") {
          setStreakDays(res.data.streakDays)
        }
        if (Array.isArray(res.data.notifications)) {
          setNotifications(res.data.notifications)
        }
      } catch {
        // non-blocking header metric load
      }
    }
    void loadHeaderMetrics()
    return () => {
      active = false
    }
  }, [pathname])

  const handleTrackChange = (track: string) => {
    setTrackMenuOpen(false)
    try {
      window.localStorage.setItem(TRACK_STORAGE_KEY, track)
      window.dispatchEvent(
        new CustomEvent("vittimul:track-change", { detail: track })
      )
    } catch {
      // ignore storage errors
    }
  }

  const handleMarkAllRead = async () => {
    try {
      const res = await api.post<{ notifications: WorkspaceNotification[] }>(
        "/notifications"
      )
      if (Array.isArray(res.data?.notifications)) {
        setNotifications(res.data.notifications)
      }
    } catch {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    }
  }

  const isStaff =
    user.role === "ADMIN" ||
    user.role === "SUPER_ADMIN" ||
    user.role === "TEACHER"

  const navGroups = [
    {
      label: "Learn",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/study-materials", label: "Study Materials", icon: BookOpen },
        { href: "/exams", label: "Live Exams", icon: Timer },
        { href: "/quick-practice", label: "Quick Practice", icon: Zap },
        { href: "/question-bank", label: "Question Bank", icon: Database },
        { href: "/practice", label: "Spaced Review", icon: Layers },
      ],
    },
    {
      label: "Compete & AI",
      items: [
        { href: "/challenges", label: "Battle Arena", icon: Swords },
        { href: "/ai-tutor", label: "AI Tutor", icon: Bot },
        { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
        { href: "/analytics", label: "Analytics", icon: BarChart3 },
      ],
    },
    {
      label: "Community",
      items: [
        { href: "/community", label: "Community", icon: Users },
        { href: "/messages", label: "Messages", icon: MessageSquare },
        ...(isStaff
          ? [{ href: "/admin", label: "Admin Studio", icon: Shield }]
          : []),
      ],
    },
  ]

  const initials = getInitials(user.name, user.email)
  const unreadCount = notifications.filter((n) => !n.read).length
  const pageTitle =
    PAGE_TITLES[pathname] ??
    (pathname.startsWith("/exams/") ? "Exam Room" : "Workspace")

  const renderSidebarNav = (onNavigate?: () => void) => (
    <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {navGroups.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {group.label}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                pathname.startsWith(`${item.href}/`))
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
        </div>
      ))}

      <div className="mt-auto pt-2">
        <div className="rounded-2xl border border-border bg-secondary/50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Daily Study Streak</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {streakDays} day active streak. Keep completing daily reviews and
            quick drills to climb the rankings.
          </p>
          <Link href="/analytics" onClick={onNavigate} className="mt-3 block">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full rounded-full text-xs"
            >
              View Progress
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-secondary/30 text-foreground dark:bg-background">
      {/* Persistent Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/80 bg-card lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
              VM
            </span>
            <span>Vittimul MCQ</span>
          </Link>
        </div>
        <nav aria-label="Workspace" className="flex min-h-0 flex-1 flex-col">
          {renderSidebarNav()}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/80 bg-card/85 px-5 backdrop-blur-md sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open workspace menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="flex w-[84%] flex-col bg-background p-0 sm:max-w-xs"
              >
                <SheetHeader className="border-b border-border px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-2.5 text-base font-semibold">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
                      VM
                    </span>
                    <span>Vittimul MCQ</span>
                  </SheetTitle>
                </SheetHeader>
                <nav
                  aria-label="Mobile workspace"
                  className="flex min-h-0 flex-1 flex-col"
                >
                  {renderSidebarNav(() => setMobileOpen(false))}
                </nav>
                <div className="border-t border-border p-4">
                  <SignOutButton />
                </div>
              </SheetContent>
            </Sheet>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {pageTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Track Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setTrackMenuOpen((prev) => !prev)
                  setNotifOpen(false)
                }}
                aria-expanded={trackMenuOpen}
                aria-label="Select target track"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary sm:px-3.5"
              >
                <span className="max-w-[90px] truncate sm:max-w-none">
                  {selectedTrack}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {trackMenuOpen && (
                <div className="absolute right-0 mt-2 w-44 rounded-2xl border border-border bg-popover p-1.5 shadow-lg">
                  {TRACK_OPTIONS.map((track) => (
                    <button
                      key={track}
                      type="button"
                      onClick={() => handleTrackChange(track)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                        selectedTrack === track
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      )}
                    >
                      <span>{track}</span>
                      {selectedTrack === track && (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* XP Pill */}
            <Link
              href="/leaderboard"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary sm:inline-flex"
              title="Total XP Points"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>{xp} XP</span>
            </Link>

            {/* Notifications Bell */}
            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((prev) => !prev)
                  setTrackMenuOpen(false)
                }}
                className="relative h-9 w-9 rounded-full border border-border/70 bg-background text-muted-foreground hover:text-foreground"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                )}
              </Button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-border bg-popover p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-foreground">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        You are all caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href}
                          onClick={() => setNotifOpen(false)}
                          className={cn(
                            "block rounded-xl border p-2.5 transition-colors hover:bg-secondary/70",
                            n.read
                              ? "border-transparent bg-transparent"
                              : "border-border bg-secondary/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground">
                              {n.title}
                            </p>
                            {!n.read && (
                              <Badge
                                variant="secondary"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                New
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {n.body}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            {mounted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full border border-border/70 text-muted-foreground hover:text-foreground"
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

            {/* User Pill */}
            <div className="hidden items-center gap-2 rounded-full border border-border bg-secondary/60 py-1 pr-3.5 pl-1 md:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </span>
              <div className="flex flex-col leading-tight">
                <span className="max-w-[120px] truncate text-xs font-semibold text-foreground">
                  {user.name || user.email}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/70" />
                  Online
                </span>
              </div>
            </div>

            <div className="hidden sm:block">
              <SignOutButton />
            </div>
          </div>
        </header>

        <main className="w-full max-w-[1600px] flex-1 space-y-7 px-5 py-6 sm:px-7 lg:px-9">
          {children}
        </main>
      </div>
    </div>
  )
}
