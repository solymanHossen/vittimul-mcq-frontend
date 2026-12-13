"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { isStaffRole } from "@/auth.config"
import { ThemeToggle } from "@/components/theme-provider"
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
  Menu,
  Bell,
  Flame,
  ChevronDown,
  Check,
  Sparkles,
  GraduationCap,
  FolderTree,
  FileQuestion,
  ClipboardCheck,
  ScrollText,
} from "lucide-react"

interface WorkspaceShellProps {
  user: SafeUser
  children: React.ReactNode
}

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

function subscribeAdminLocation(callback: () => void) {
  window.addEventListener("popstate", callback)
  window.addEventListener("vittimul:admin-tab-change", callback)
  return () => {
    window.removeEventListener("popstate", callback)
    window.removeEventListener("vittimul:admin-tab-change", callback)
  }
}

function getAdminTab() {
  return new URLSearchParams(window.location.search).get("tab") || "overview"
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
  const isAdminPage = pathname === "/admin"
  const adminTab = useSyncExternalStore(
    subscribeAdminLocation,
    getAdminTab,
    () => "overview"
  )
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [xp, setXp] = useState<number>(0)
  const [streakDays, setStreakDays] = useState<number>(0)
  const [categories, setCategories] = useState<ExamCategory[]>([])
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>(
    []
  )

  const selectedTrack = useSyncExternalStore(
    subscribeTrack,
    getTrackSnapshot,
    () => "BCS"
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
          }>("/workspace/summary?shell=true"),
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
    const onWorkspaceUpdated = () => {
      void loadHeaderMetrics()
    }
    window.addEventListener("vittimul:categories-updated", onWorkspaceUpdated)
    window.addEventListener("vittimul:workspace-updated", onWorkspaceUpdated)
    return () => {
      active = false
      window.removeEventListener(
        "vittimul:categories-updated",
        onWorkspaceUpdated
      )
      window.removeEventListener(
        "vittimul:workspace-updated",
        onWorkspaceUpdated
      )
    }
  }, [])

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

  const isStaff = isStaffRole(user.role)

  const ADMIN_SECTION_TITLES: Record<string, string> = {
    overview: "Admin Overview",
    questions: "Questions",
    exams: "Exams",
    "question-bank": "Question Bank",
    categories: "Categories",
    curriculum: "Curriculum",
    users: "People",
    reports: "Moderation",
    audit: "Activity Log",
  }

  const studentNavGroups = [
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

  const navGroups = isAdminPage
    ? [
        {
          label: "Administration",
          items: [
            {
              href: "/admin?tab=overview",
              label: "Overview",
              icon: LayoutDashboard,
            },
            {
              href: "/admin?tab=questions",
              label: "Questions",
              icon: FileQuestion,
            },
            { href: "/admin?tab=exams", label: "Exams", icon: Timer },
            {
              href: "/admin?tab=question-bank",
              label: "Question Bank",
              icon: Database,
            },
            {
              href: "/admin?tab=categories",
              label: "Categories",
              icon: FolderTree,
            },
            {
              href: "/admin?tab=curriculum",
              label: "Curriculum",
              icon: BookOpen,
            },
            { href: "/admin?tab=users", label: "People", icon: Users },
            {
              href: "/admin?tab=reports",
              label: "Moderation",
              icon: ClipboardCheck,
            },
            {
              href: "/admin?tab=audit",
              label: "Activity Log",
              icon: ScrollText,
            },
          ],
        },
        {
          label: "Your workspace",
          items: [
            {
              href: "/dashboard",
              label: "Student Dashboard",
              icon: GraduationCap,
            },
            { href: "/", label: "Visit website", icon: BookOpen },
          ],
        },
      ]
    : studentNavGroups

  const initials = getInitials(user.name, user.email)
  const unreadCount = notifications.filter((n) => !n.read).length
  const pageTitle = isAdminPage
    ? (ADMIN_SECTION_TITLES[adminTab] ?? "Admin Studio")
    : (PAGE_TITLES[pathname] ??
      (pathname.startsWith("/exams/")
        ? "Exam Room"
        : pathname.startsWith("/question-bank/")
          ? "Question Bank"
          : "Workspace"))

  const renderSidebarNav = (onNavigate?: () => void) => (
    <ScrollArea className="flex-1">
      <div className="flex flex-col gap-6 px-1 py-4">
        {navGroups.map((group) => (
          <div key={group.label} className="flex flex-col gap-1">
            <p className="px-4 pb-2 text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon
              const active =
                isAdminPage && item.href.startsWith("/admin?")
                  ? adminTab === item.href.split("tab=")[1]
                  : pathname === item.href ||
                    (item.href !== "/dashboard" &&
                      pathname.startsWith(`${item.href}/`))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>
        ))}

        <Separator />

        <div className="flex flex-col gap-3 rounded-3xl border border-border/60 bg-secondary/45 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Sparkles className="size-3.5" />
            <span>
              {isAdminPage
                ? "A thoughtful learning space"
                : "A little progress, every day"}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {isAdminPage
              ? "Keep questions accurate, exams ready, and your learning community supported."
              : `${streakDays} day study streak. A short review is a good place to begin today.`}
          </p>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full rounded-full text-xs"
          >
            <Link
              href={isAdminPage ? "/admin?tab=reports" : "/practice"}
              onClick={onNavigate}
            >
              {isAdminPage ? "Review reports" : "Start a review"}
            </Link>
          </Button>
        </div>
      </div>
    </ScrollArea>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Persistent Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-68 shrink-0 flex-col border-r border-border/60 bg-card py-2 pr-3 pl-4 lg:flex">
        <div className="flex h-18 shrink-0 items-center px-3">
          <Link
            href={isAdminPage ? "/admin" : "/dashboard"}
            className="flex items-center gap-2.5 text-xl font-medium tracking-tight text-foreground"
          >
            <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              {isAdminPage ? (
                <Shield className="size-5" aria-hidden="true" />
              ) : (
                <GraduationCap className="size-6" aria-hidden="true" />
              )}
            </span>
            <span>Vittimul MCQ</span>
            {isAdminPage && (
              <Badge variant="secondary" className="rounded-full text-[11px]">
                Admin
              </Badge>
            )}
          </Link>
        </div>
        <nav aria-label="Workspace" className="flex min-h-0 flex-1 flex-col">
          {renderSidebarNav()}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-20 shrink-0 items-center justify-between gap-2 bg-background px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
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
                className="flex w-[88%] flex-col rounded-r-3xl bg-card p-0 sm:max-w-sm"
              >
                <SheetHeader className="px-6 py-6 text-left">
                  <SheetTitle className="flex items-center gap-2.5 text-base font-semibold">
                    <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                      <GraduationCap className="size-6" aria-hidden="true" />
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

            <p className="truncate text-sm font-medium text-foreground sm:text-base">
              {pageTitle}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {isStaff && (
              <Button
                asChild
                variant={isAdminPage ? "outline" : "secondary"}
                size="sm"
                className="hidden h-9 gap-1.5 rounded-full px-3.5 text-xs font-medium sm:inline-flex"
              >
                <Link href={isAdminPage ? "/dashboard" : "/admin"}>
                  {isAdminPage ? (
                    <>
                      <GraduationCap className="size-3.5" aria-hidden="true" />
                      Student View
                    </>
                  ) : (
                    <>
                      <Shield className="size-3.5" aria-hidden="true" />
                      Admin Studio
                    </>
                  )}
                </Link>
              </Button>
            )}

            {/* Official shadcn DropdownMenu for Target Track */}
            <div className={cn("hidden md:block", isAdminPage && "md:hidden")}>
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
            </div>

            {/* XP Pill */}
            <Button
              asChild
              variant="outline"
              size="sm"
              className={cn(
                "hidden h-10 rounded-full bg-card px-3 text-sm font-medium xl:inline-flex",
                isAdminPage && "xl:hidden"
              )}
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
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications"
                  className="relative"
                >
                  <Bell className="size-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-[min(22rem,calc(100vw-2rem))] rounded-3xl p-4"
              >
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
            <ThemeToggle iconClassName="size-4" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open account menu"
                >
                  <Avatar className="size-9">
                    <AvatarFallback className="bg-accent text-sm font-medium text-accent-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72 rounded-3xl p-3">
                <DropdownMenuLabel className="flex flex-col gap-1 px-3 py-3">
                  <span className="text-base font-medium">
                    {user.name || "Your account"}
                  </span>
                  <span className="truncate text-sm font-normal text-muted-foreground">
                    {user.email}
                  </span>
                  <span className="mt-1 text-xs font-normal text-primary">
                    {isStaff ? "Administrator" : "Student workspace"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {isStaff && (
                    <DropdownMenuItem asChild>
                      <Link href="/admin">
                        <Shield />
                        Admin Studio
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <GraduationCap />
                      My learning
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/analytics">
                      <BarChart3 />
                      My progress
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <SignOutButton
                  variant="ghost"
                  className="w-full justify-start"
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
