"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { SignOutButton } from "@/components/sign-out-button"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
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
import type { ExamCategory, WorkspaceNotification } from "@/types/domain"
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
  const [notifOpen, setNotifOpen] = useState(false)
  const [xp, setXp] = useState<number>(0)
  const [streakDays, setStreakDays] = useState<number>(1)
  const [categories, setCategories] = useState<ExamCategory[]>([])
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
        const [summaryRes, catRes] = await Promise.all([
          api.get<{
            xp: number
            streakDays: number
            notifications: WorkspaceNotification[]
          }>("/workspace/summary"),
          api.get<{ categories: ExamCategory[] }>("/categories"),
        ])
        if (!active) return
        if (summaryRes.data) {
          if (typeof summaryRes.data.xp === "number") setXp(summaryRes.data.xp)
          if (typeof summaryRes.data.streakDays === "number") {
            setStreakDays(summaryRes.data.streakDays)
          }
          if (Array.isArray(summaryRes.data.notifications)) {
            setNotifications(summaryRes.data.notifications)
          }
        }
        if (Array.isArray(catRes.data?.categories)) {
          setCategories(catRes.data.categories)
        }
      } catch {
        // non-blocking header load
      }
    }
    void loadHeaderMetrics()
    const onCategoriesUpdated = () => {
      void loadHeaderMetrics()
    }
    window.addEventListener("vittimul:categories-updated", onCategoriesUpdated)
    return () => {
      active = false
      window.removeEventListener(
        "vittimul:categories-updated",
        onCategoriesUpdated
      )
    }
  }, [pathname])

  const handleTrackChange = (track: string) => {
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
    (pathname.startsWith("/exams/")
      ? "Exam Room"
      : pathname.startsWith("/question-bank/")
        ? "Question Bank"
        : "Workspace")

  const renderSidebarNav = (onNavigate?: () => void) => (
    <ScrollArea className="flex-1">
      <div className="flex flex-col gap-5 px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label} className="flex flex-col gap-1">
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
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>
        ))}

        <Separator />

        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-secondary/50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Sparkles className="size-3.5" />
            <span>Daily Study Streak</span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {streakDays} day active streak. Complete daily reviews and quick
            drills to climb the rankings.
          </p>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full rounded-full text-xs"
          >
            <Link href="/analytics" onClick={onNavigate}>
              View Progress
            </Link>
          </Button>
        </div>
      </div>
    </ScrollArea>
  )

  return (
    <div className="flex min-h-screen bg-secondary/30 text-foreground">
      {/* Persistent Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
          >
            <Avatar className="size-8 rounded-xl">
              <AvatarFallback className="rounded-xl bg-primary text-xs font-bold text-primary-foreground">
                VM
              </AvatarFallback>
            </Avatar>
            <span>Vittimul MCQ</span>
          </Link>
        </div>
        <nav aria-label="Workspace" className="flex min-h-0 flex-1 flex-col">
          {renderSidebarNav()}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/85 px-5 backdrop-blur-md sm:px-7 lg:px-9">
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
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="flex w-[84%] flex-col bg-background p-0 sm:max-w-xs"
              >
                <SheetHeader className="border-b border-border px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-2.5 text-base font-semibold">
                    <Avatar className="size-8 rounded-xl">
                      <AvatarFallback className="rounded-xl bg-primary text-xs font-bold text-primary-foreground">
                        VM
                      </AvatarFallback>
                    </Avatar>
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

            <p className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {pageTitle}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Official shadcn DropdownMenu for Target Track */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Select target track"
                  className="h-9 gap-1.5 rounded-full bg-secondary/50 px-3.5 text-xs font-medium"
                >
                  <span className="max-w-[90px] truncate sm:max-w-none">
                    {selectedTrack}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-xs">
                  Exam Category / Track
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {categories.length === 0 ? (
                    <DropdownMenuItem disabled className="text-xs">
                      Loading categories...
                    </DropdownMenuItem>
                  ) : (
                    categories.map((cat) => (
                      <DropdownMenuItem
                        key={cat.id}
                        onClick={() => handleTrackChange(cat.name)}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="truncate">{cat.name}</span>
                        {(selectedTrack === cat.name ||
                          selectedTrack === cat.code) && (
                          <Check className="size-3.5 shrink-0" />
                        )}
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* XP Pill */}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden h-9 rounded-full bg-secondary/50 px-3 text-xs font-semibold sm:inline-flex"
            >
              <Link href="/leaderboard" title="Total XP Points">
                <Flame className="size-3.5" />
                <span>{xp} XP</span>
              </Link>
            </Button>

            {/* Official shadcn Popover for Notifications */}
            <Popover open={notifOpen} onOpenChange={setNotifOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Notifications"
                  className="relative size-9 rounded-full"
                >
                  <Bell className="size-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-3">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-foreground">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => void handleMarkAllRead()}
                      className="h-auto p-0 text-[11px]"
                    >
                      Mark all read
                    </Button>
                  )}
                </div>
                <Separator className="mb-2" />
                <ScrollArea className="max-h-72">
                  <div className="flex flex-col gap-1.5">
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
                            "flex flex-col gap-1 rounded-xl border p-2.5 transition-colors hover:bg-secondary/70",
                            n.read
                              ? "border-transparent"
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
                          <p className="text-xs text-muted-foreground">
                            {n.body}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </PopoverContent>
            </Popover>

            {/* Theme Toggle */}
            {mounted && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-full"
                aria-label="Toggle theme"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="size-4" />
                ) : (
                  <Moon className="size-4" />
                )}
              </Button>
            )}

            {/* User Profile Pill with official shadcn Avatar */}
            <div className="hidden items-center gap-2 rounded-full border border-border bg-secondary/50 py-1 pr-3.5 pl-1 md:flex">
              <Avatar className="size-7">
                <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col leading-tight">
                <span className="max-w-[120px] truncate text-xs font-semibold text-foreground">
                  {user.name || user.email}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-foreground/70" />
                  Online
                </span>
              </div>
            </div>

            <div className="hidden sm:block">
              <SignOutButton />
            </div>
          </div>
        </header>

        <main className="flex w-full max-w-[1600px] flex-1 flex-col gap-7 px-5 py-6 sm:px-7 lg:px-9">
          {children}
        </main>
      </div>
    </div>
  )
}
