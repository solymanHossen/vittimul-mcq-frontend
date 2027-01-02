"use client"

import * as React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { isAdminRole, isStaffRole } from "@/auth.config"
import { BrandLogo, BrandLogoMark } from "@/components/brand-logo"
import { ThemeSegmentedToggle, ThemeToggle } from "@/components/theme-provider"
import { SignOutButton } from "@/components/sign-out-button"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import {
  buildBrandColorTokens,
  DEFAULT_BRAND_COLOR,
  normalizeHexColor,
} from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { buildShortStudentCode } from "@/lib/bangla"
import { WorkspaceCategoryProvider } from "@/components/platform/workspace-category-context"
import { SmartSearchDialog } from "@/components/platform/smart-search-dialog"
import { PreparationSavedProvider } from "@/components/platform/preparation-saved-context"
import { NotificationIcon } from "@/components/platform/notification-icon"
import { useNotificationPoll } from "@/hooks/use-notification-poll"
import {
  formatNotificationRelativeTime,
  formatUnreadBadge,
  sanitizeNotificationHref,
} from "@/lib/notifications"
import { cn, getInitials } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import type { ExamCategory, WorkspaceNotification } from "@/types/domain"
import {
  LayoutDashboard,
  Archive,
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
  ShieldCheck,
  Bell,
  Flame,
  ChevronDown,
  Check,
  GraduationCap,
  FolderTree,
  FileQuestion,
  ClipboardCheck,
  ClipboardList,
  ScrollText,
  Crown,
  CreditCard,
  User,
  Bookmark,
  Gamepad2,
  Search,
  ArrowRight,
  X,
  type LucideIcon,
} from "lucide-react"

interface WorkspaceShellProps {
  user: SafeUser
  children: React.ReactNode
}

interface NavGroup {
  label: string
  items: Array<{
    href: string
    label: string
    icon: LucideIcon
    badgeCount?: number
    badgeTone?: "destructive" | "warning" | "accent"
  }>
}

interface ShellSummaryResponse {
  xp: number
  streakDays: number
  studentCode?: string
  liveExamCount?: number
  dueReviewCount?: number
  activePreparationCount?: number
  pendingReportCount?: number
  activeLiveCategoryCodes?: string[]
  notifications: WorkspaceNotification[]
  unreadNotificationCount?: number
  plan?: {
    code: string
    name: string
    tier: "FREE" | "PRO" | "ULTIMATE"
  }
}

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/preparation": "My Preparation",
  "/quest": "Subject Quest",
  "/study-materials": "Study Materials",
  "/exams/routine": "Exam routine",
  "/exams/upcoming": "Upcoming exams",
  "/exams/results": "My results",
  "/exams/all": "All exams",
  "/exams": "Live Exams",
  "/archive": "Exam Archive",
  "/quick-practice": "Quick Practice",
  "/question-bank": "Question Bank",
  "/practice": "Spaced Review",
  "/favorites": "Spaced Review",
  "/challenges": "Battle Arena",
  "/ai-tutor": "AI Tutor",
  "/community": "Community",
  "/messages": "Messages",
  "/notifications": "Notifications",
  "/leaderboard": "Leaderboard",
  "/analytics": "Analytics",
  "/plans": "Plans & Billing",
  "/profile": "Profile",
  "/settings": "Settings",
  "/admin": "Admin Overview",
  "/admin/questions": "Questions",
  "/admin/exams": "Exams",
  "/admin/archive": "Archive Lifecycle",
  "/admin/question-bank": "Question Bank",
  "/admin/categories": "Categories",
  "/admin/curriculum": "Curriculum",
  "/admin/users": "People",
  "/admin/billing": "Plans & Billing",
  "/admin/reports": "Moderation",
  "/admin/audit": "Activity Log",
}

function WorkspaceSidebar({
  isAdminPage,
  pathname,
  navGroups,
  streakDays,
  user,
  planTier,
  activeCategoryName,
  accountMenuContent,
}: {
  isAdminPage: boolean
  pathname: string
  navGroups: NavGroup[]
  streakDays: number
  user: SafeUser
  planTier?: "FREE" | "PRO" | "ULTIMATE"
  activeCategoryName?: string
  accountMenuContent: React.ReactNode
}) {
  const { setOpenMobile } = useSidebar()
  const closeMobile = () => setOpenMobile(false)
  const initials = getInitials(user.name, user.email)

  return (
    <Sidebar
      collapsible="icon"
      variant="sidebar"
      className="border-r border-sidebar-border/85 bg-sidebar"
    >
      <SidebarHeader className="h-16 justify-center border-b border-transparent px-4 group-data-[collapsible=icon]:px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip={isAdminPage ? "Vittimul Admin" : "Vittimul MCQ"}
              className="h-12 rounded-xl px-1.5 group-data-[collapsible=icon]:h-10 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! hover:bg-transparent"
            >
              <Link
                href={isAdminPage ? "/admin" : "/dashboard"}
                onClick={closeMobile}
                className="flex min-w-0 items-center gap-2 group-data-[collapsible=icon]:justify-center"
              >
                <BrandLogo
                  size="lg"
                  className="group-data-[collapsible=icon]:hidden"
                />
                <span className="hidden group-data-[collapsible=icon]:inline-flex">
                  <BrandLogoMark className="size-8" />
                </span>
                {isAdminPage && (
                  <Badge
                    variant="accent"
                    className="rounded-full px-2 py-0.5 text-[10.5px] font-extrabold tracking-wide uppercase group-data-[collapsible=icon]:hidden"
                  >
                    Admin
                  </Badge>
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-3 px-3 py-1.5 group-data-[collapsible=icon]:px-1.5">
        {navGroups.map((group) => (
          <SidebarGroup key={group.label} className="p-0">
            <SidebarGroupLabel className="h-6 px-3 text-[10.5px] font-bold tracking-[0.08em] text-muted-foreground/70 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active =
                    item.href === "/dashboard" || item.href === "/admin"
                      ? pathname === item.href
                      : pathname === item.href ||
                        pathname.startsWith(`${item.href}/`)
                  const showBadge =
                    typeof item.badgeCount === "number" && item.badgeCount > 0

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className="h-9.5 gap-2.5 rounded-[12px] px-3 text-[13.5px] font-semibold text-muted-foreground transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-extrabold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:hover:bg-sidebar-accent data-[active=true]:hover:text-sidebar-accent-foreground [&>svg]:size-4"
                      >
                        <Link
                          href={item.href}
                          onClick={closeMobile}
                          aria-current={active ? "page" : undefined}
                        >
                          <Icon
                            aria-hidden="true"
                            strokeWidth={active ? 2 : 1.75}
                          />
                          <span className="flex-1 truncate">{item.label}</span>
                          {showBadge && (
                            <span
                              className={cn(
                                "flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10.5px] leading-none font-extrabold tabular-nums group-data-[collapsible=icon]:hidden",
                                item.badgeTone === "warning"
                                  ? "bg-warning-subtle text-warning"
                                  : item.badgeTone === "accent"
                                    ? "bg-accent text-accent-text"
                                    : "bg-destructive-subtle text-destructive-text"
                              )}
                            >
                              {item.badgeCount! > 99 ? "99+" : item.badgeCount}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-3 group-data-[collapsible=icon]:p-2">
        <div className="group-data-[collapsible=icon]:hidden">
          {isAdminPage ? (
            <Link
              href="/dashboard"
              onClick={closeMobile}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-muted/75 px-3 text-[13px] font-extrabold text-foreground transition-colors hover:bg-muted"
            >
              <GraduationCap className="size-4" aria-hidden="true" />
              <span>Student View</span>
            </Link>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open account menu"
                  className="flex w-full items-center gap-2.5 rounded-[14px] bg-background p-2.5 text-left transition-colors hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-extrabold text-accent-text">
                    {initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] leading-tight font-extrabold text-foreground">
                      {user.name?.split(" ")[0] || "Account"}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] leading-tight font-semibold text-muted-foreground">
                      {activeCategoryName || "All Tracks"}
                    </span>
                  </span>
                  {planTier && (
                    <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-extrabold text-accent-text uppercase">
                      {planTier === "FREE" ? "FREE" : planTier}
                    </span>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="start"
                sideOffset={8}
                className="w-68 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border bg-popover p-1.5 shadow-lg ring-0"
              >
                {accountMenuContent}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip={
                isAdminPage
                  ? "Student View"
                  : `${streakDays} day streak`
              }
              className="justify-center rounded-xl bg-muted/75 text-accent-text hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Link
                href={isAdminPage ? "/dashboard" : "/profile"}
                onClick={closeMobile}
              >
                <span className="text-[11px] font-extrabold">{initials}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}

export function WorkspaceShell({ user, children }: WorkspaceShellProps) {
  const pathname = usePathname()
  const { resolvedTheme } = useTheme()
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/")
  const queryClient = useQueryClient()
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifFilter, setNotifFilter] = useState<"ALL" | "UNREAD">("ALL")
  const [notifNowMs] = useState(() => Date.now())
  const [searchOpen, setSearchOpen] = useState(false)

  const notificationPoll = useNotificationPoll(true)

  const hasHydrated = useWorkspaceStore((s) => s.hasHydrated)
  const storedTrack = useWorkspaceStore((s) => s.selectedCategoryCode)
  const selectedTrack = hasHydrated ? storedTrack : "ALL"
  const handleTrackChange = useWorkspaceStore((s) => s.setSelectedCategoryCode)

  const { data: shellSummary } = useQuery({
    queryKey: queryKeys.workspaceSummary(true),
    queryFn: async ({ signal }) => {
      const res = await api.get<ShellSummaryResponse>(
        "/workspace/summary?shell=true",
        { signal }
      )
      return res.data
    },
    staleTime: 60 * 1000,
  })

  const {
    data: categories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
    refetch: refetchCategories,
  } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ categories: ExamCategory[] }>("/categories", {
        signal,
      })
      return Array.isArray(res.data?.categories) ? res.data.categories : []
    },
    staleTime: 5 * 60 * 1000,
  })

  const xp = typeof shellSummary?.xp === "number" ? shellSummary.xp : 0
  const streakDays =
    typeof shellSummary?.streakDays === "number" ? shellSummary.streakDays : 0
  const liveExamCount =
    typeof shellSummary?.liveExamCount === "number"
      ? shellSummary.liveExamCount
      : 0
  const dueReviewCount =
    typeof shellSummary?.dueReviewCount === "number"
      ? shellSummary.dueReviewCount
      : 0
  const activePreparationCount =
    typeof shellSummary?.activePreparationCount === "number"
      ? shellSummary.activePreparationCount
      : 0
  const pendingReportCount =
    typeof shellSummary?.pendingReportCount === "number"
      ? shellSummary.pendingReportCount
      : 0
  const studentCode =
    shellSummary?.studentCode ??
    user.studentCode ??
    buildShortStudentCode(user.id)
  const activeLiveCategorySet = React.useMemo(
    () =>
      new Set(
        (shellSummary?.activeLiveCategoryCodes ?? []).map((c) => c.toUpperCase())
      ),
    [shellSummary?.activeLiveCategoryCodes]
  )
  const notifications = React.useMemo(
    () =>
      Array.isArray(shellSummary?.notifications)
        ? shellSummary.notifications
        : [],
    [shellSummary]
  )

  useEffect(() => {
    const onCategoriesUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    }
    const onWorkspaceUpdated = () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
    }
    window.addEventListener("vittimul:categories-updated", onCategoriesUpdated)
    window.addEventListener("vittimul:workspace-updated", onWorkspaceUpdated)
    return () => {
      window.removeEventListener(
        "vittimul:categories-updated",
        onCategoriesUpdated
      )
      window.removeEventListener(
        "vittimul:workspace-updated",
        onWorkspaceUpdated
      )
    }
  }, [queryClient])

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ notifications: WorkspaceNotification[] }>(
        "/notifications"
      )
      return res.data?.notifications
    },
    onMutate: async () => {
      queryClient.setQueryData<ShellSummaryResponse>(
        queryKeys.workspaceSummary(true),
        (prev) =>
          prev
            ? {
                ...prev,
                unreadNotificationCount: 0,
                notifications: prev.notifications.map((n) => ({
                  ...n,
                  read: true,
                })),
              }
            : prev
      )
    },
    onSuccess: (nextNotifications) => {
      if (Array.isArray(nextNotifications)) {
        queryClient.setQueryData<ShellSummaryResponse>(
          queryKeys.workspaceSummary(true),
          (prev) =>
            prev
              ? {
                  ...prev,
                  unreadNotificationCount: 0,
                  notifications: nextNotifications,
                }
              : prev
        )
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all,
      })
    },
  })

  const markSingleReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/notifications/${encodeURIComponent(id)}`, {
        read: true,
      })
    },
    onMutate: async (id) => {
      queryClient.setQueryData<ShellSummaryResponse>(
        queryKeys.workspaceSummary(true),
        (prev) => {
          if (!prev) return prev
          const updated = prev.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          )
          return {
            ...prev,
            notifications: updated,
            unreadNotificationCount: updated.filter((n) => !n.read).length,
          }
        }
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all,
      })
    },
  })

  const deleteNotificationMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/notifications/${encodeURIComponent(id)}`)
    },
    onMutate: async (id) => {
      queryClient.setQueryData<ShellSummaryResponse>(
        queryKeys.workspaceSummary(true),
        (prev) => {
          if (!prev) return prev
          const updated = prev.notifications.filter((n) => n.id !== id)
          return {
            ...prev,
            notifications: updated,
            unreadNotificationCount: updated.filter((n) => !n.read).length,
          }
        }
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all,
      })
    },
  })

  const handleMarkAllRead = () => {
    markAllReadMutation.mutate()
  }

  const isStaff = isStaffRole(user.role)
  const isAdmin = isAdminRole(user.role)
  const activePlan = shellSummary?.plan

  const studentNavGroups: NavGroup[] = [
    {
      label: "Study",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        {
          href: "/preparation",
          label: "My Preparation",
          icon: ClipboardList,
          badgeCount: activePreparationCount,
          badgeTone: "accent",
        },
        {
          href: "/exams",
          label: "Live Exams",
          icon: Timer,
          badgeCount: liveExamCount,
          badgeTone: "destructive",
        },
        { href: "/quick-practice", label: "Quick Practice", icon: Zap },
        {
          href: "/practice",
          label: "Spaced Review",
          icon: Layers,
          badgeCount: dueReviewCount,
          badgeTone: "warning",
        },
        { href: "/question-bank", label: "Question Bank", icon: Database },
        { href: "/study-materials", label: "Study Materials", icon: BookOpen },
        { href: "/archive", label: "Exam Archive", icon: Archive },
        { href: "/quest", label: "Subject Quest", icon: Gamepad2 },
      ],
    },
    {
      label: "Grow",
      items: [
        { href: "/ai-tutor", label: "AI Tutor", icon: Bot },
        { href: "/challenges", label: "Battle Arena", icon: Swords },
        { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
        { href: "/analytics", label: "Analytics", icon: BarChart3 },
      ],
    },
    {
      label: "More",
      items: [
        { href: "/community", label: "Community", icon: Users },
        { href: "/messages", label: "Messages", icon: MessageSquare },
        { href: "/plans", label: "Plans", icon: Crown },
        ...(isStaff
          ? [{ href: "/admin", label: "Admin Studio", icon: Shield }]
          : []),
      ],
    },
  ]

  const navGroups: NavGroup[] = isAdminPage
    ? [
        {
          label: "Administration",
          items: [
            {
              href: "/admin",
              label: "Overview",
              icon: LayoutDashboard,
            },
            {
              href: "/admin/questions",
              label: "Questions",
              icon: FileQuestion,
            },
            { href: "/admin/exams", label: "Exams", icon: Timer },
            {
              href: "/admin/archive",
              label: "Archive Lifecycle",
              icon: Archive,
            },
            {
              href: "/admin/question-bank",
              label: "Question Bank",
              icon: Database,
            },
            {
              href: "/admin/categories",
              label: "Categories",
              icon: FolderTree,
            },
            {
              href: "/admin/curriculum",
              label: "Curriculum",
              icon: BookOpen,
            },
            ...(isAdmin
              ? [
                  { href: "/admin/users", label: "People", icon: Users },
                  {
                    href: "/admin/billing",
                    label: "Plans & Billing",
                    icon: CreditCard,
                  },
                ]
              : []),
            {
              href: "/admin/reports",
              label: "Moderation",
              icon: ClipboardCheck,
              badgeCount: pendingReportCount,
              badgeTone: "destructive",
            },
            ...(isAdmin
              ? [
                  {
                    href: "/admin/audit",
                    label: "Activity Log",
                    icon: ScrollText,
                  },
                ]
              : []),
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
  const localUnreadCount = notifications.filter((n) => !n.read).length
  const unreadCount =
    typeof notificationPoll.data?.unreadCount === "number"
      ? notificationPoll.data.unreadCount
      : (shellSummary?.unreadNotificationCount ?? localUnreadCount)
  const unreadBadgeText = formatUnreadBadge(unreadCount)
  const visibleNotifications = React.useMemo(
    () =>
      notifFilter === "UNREAD"
        ? notifications.filter((n) => !n.read)
        : notifications,
    [notifications, notifFilter]
  )
  const pageTitle =
    PAGE_TITLES[pathname] ??
    (pathname.startsWith("/exams/")
      ? "Exam Room"
      : pathname.startsWith("/question-bank/")
        ? "Question Bank"
        : pathname.startsWith("/admin/")
          ? "Admin Studio"
          : "Workspace")

  const activeCategory = React.useMemo(() => {
    if (!selectedTrack || selectedTrack.toUpperCase() === "ALL") return null
    const needle = selectedTrack.trim().toLowerCase()
    return (
      categories.find(
        (c) =>
          c.code.toLowerCase() === needle ||
          c.name.toLowerCase() === needle ||
          c.slug.toLowerCase() === needle ||
          c.id === selectedTrack
      ) ?? null
    )
  }, [categories, selectedTrack])

  const accountMenuContent = (
    <>
      {/* Compact bold identity header */}
      <DropdownMenuLabel className="px-2.5 py-2.5 font-normal">
        <div className="flex items-center gap-3">
          <Avatar className="size-10 shrink-0 rounded-full after:hidden">
            <AvatarFallback className="rounded-full bg-accent text-sm font-extrabold text-accent-text">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-display text-sm leading-tight font-extrabold tracking-tight text-foreground">
                {user.name || "Your account"}
              </p>
              <Badge variant="accent" className="shrink-0">
                {user.role === "SUPER_ADMIN"
                  ? "Super Admin"
                  : user.role === "ADMIN"
                    ? "Admin"
                    : user.role === "TEACHER"
                      ? "Teacher"
                      : user.role === "INSTRUCTOR"
                        ? "Instructor"
                        : user.role === "MODERATOR"
                          ? "Moderator"
                          : "Student"}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
              {user.email}
            </p>
            <p className="mt-0.5 font-mono text-[11px] font-bold text-accent-text">
              ID: {studentCode}
            </p>
          </div>
        </div>
      </DropdownMenuLabel>

      {!isAdminPage && (
        <>
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuGroup className="grid grid-cols-2 gap-1.5 px-0.5 py-0.5">
            <DropdownMenuItem
              asChild
              className="h-9 cursor-pointer justify-center gap-1.5 rounded-xl bg-muted/55 px-2 text-xs font-extrabold text-foreground tabular-nums transition-colors focus:bg-muted focus:text-foreground"
            >
              <Link href="/leaderboard">
                <Trophy
                  className="size-4 text-accent-text"
                  aria-hidden="true"
                />
                <span>{xp.toLocaleString()} XP</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              asChild
              className="h-9 cursor-pointer justify-center gap-1.5 rounded-xl bg-muted/55 px-2 text-xs font-extrabold text-foreground tabular-nums transition-colors focus:bg-muted focus:text-foreground"
            >
              <Link href="/analytics">
                <Flame className="size-4 text-warning" aria-hidden="true" />
                <span>{streakDays}d streak</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      )}

      {isStaff && (
        <>
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuGroup>
            <DropdownMenuItem
              asChild
              className="h-10 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-extrabold text-accent-text focus:bg-accent focus:text-accent-text"
            >
              <Link href={isAdminPage ? "/dashboard" : "/admin"}>
                {isAdminPage ? (
                  <>
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                    <span>Student Dashboard</span>
                  </>
                ) : (
                  <>
                    <Shield className="size-4" aria-hidden="true" />
                    <span>Admin Studio</span>
                  </>
                )}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      )}

      <DropdownMenuSeparator className="mx-1 my-1" />

      <DropdownMenuGroup className="flex flex-col gap-0.5">
        <DropdownMenuItem
          asChild
          className={cn(
            "h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground",
            pathname === "/profile" && "bg-muted/70 font-extrabold"
          )}
        >
          <Link
            href="/profile"
            aria-current={pathname === "/profile" ? "page" : undefined}
          >
            <User className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Profile</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem
          asChild
          className={cn(
            "h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground",
            pathname === "/settings" && "bg-muted/70 font-extrabold"
          )}
        >
          <Link
            href="/settings"
            aria-current={pathname === "/settings" ? "page" : undefined}
          >
            <ShieldCheck
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <span>Settings &amp; Security</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem
          asChild
          className={cn(
            "h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground",
            pathname === "/plans" && "bg-muted/70 font-extrabold"
          )}
        >
          <Link
            href="/plans"
            aria-current={pathname === "/plans" ? "page" : undefined}
            className="flex w-full items-center justify-between gap-2"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Crown
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="truncate">Plans &amp; Billing</span>
            </span>
            {activePlan && (
              <Badge
                variant={activePlan.tier === "FREE" ? "outline" : "accent"}
                className="max-w-20 shrink-0 truncate"
              >
                {activePlan.tier === "FREE" ? "Free" : activePlan.name}
              </Badge>
            )}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuGroup>

      {!isAdminPage && (
        <>
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuGroup className="flex flex-col gap-0.5">
            <DropdownMenuItem
              asChild
              className={cn(
                "h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground",
                pathname === "/quest" && "bg-muted/70 font-extrabold"
              )}
            >
              <Link
                href="/quest"
                aria-current={pathname === "/quest" ? "page" : undefined}
              >
                <Gamepad2
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>Subject Quest</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              asChild
              className={cn(
                "h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground",
                pathname === "/analytics" && "bg-muted/70 font-extrabold"
              )}
            >
              <Link
                href="/analytics"
                aria-current={pathname === "/analytics" ? "page" : undefined}
              >
                <BarChart3
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>Analytics</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              asChild
              className="h-9.5 cursor-pointer gap-2.5 rounded-xl px-2.5 text-sm font-bold text-foreground focus:bg-muted focus:text-foreground"
            >
              <Link href="/practice?view=saved">
                <Bookmark
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>Saved Questions</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      )}

      <DropdownMenuSeparator className="mx-1 my-1" />
      <DropdownMenuItem
        asChild
        variant="destructive"
        onSelect={(event) => event.preventDefault()}
        className="h-9.5 cursor-pointer justify-start gap-2.5 rounded-xl px-2.5 py-0 data-[variant=destructive]:text-destructive-text data-[variant=destructive]:focus:bg-destructive-subtle data-[variant=destructive]:focus:text-destructive-text data-[variant=destructive]:*:[svg]:text-destructive-text"
      >
        <SignOutButton
          variant="ghost"
          className="h-9.5 w-full justify-start gap-2.5 rounded-xl px-2.5 py-0 text-sm font-extrabold text-destructive-text transition-colors hover:bg-destructive-subtle hover:text-destructive-text"
        />
      </DropdownMenuItem>
    </>
  )

  return (
    <WorkspaceCategoryProvider
      categories={categories}
      selectedCode={activeCategory ? activeCategory.code : "ALL"}
      setSelectedCode={handleTrackChange}
      isAdminPage={isAdminPage}
    >
      <SidebarProvider
        style={
          {
            "--sidebar-width": "14.5rem",
            "--sidebar-width-icon": "3.75rem",
          } as React.CSSProperties
        }
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground focus:shadow-md"
        >
          Skip to main content
        </a>

        <WorkspaceSidebar
          isAdminPage={isAdminPage}
          pathname={pathname}
          navGroups={navGroups}
          streakDays={streakDays}
          user={user}
          planTier={activePlan?.tier}
          activeCategoryName={activeCategory?.name}
          accountMenuContent={accountMenuContent}
        />

        <SidebarInset data-student-workspace={!isAdminPage ? "true" : undefined} className="min-w-0 bg-background max-md:[&:has([data-exam-immersive=true])>header]:hidden max-md:[&:has([data-exam-immersive=true])>nav]:hidden max-md:[&:has([data-exam-immersive=true])>#main-content]:p-0">
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-1 border-b border-border/80 bg-surface-elevated px-2 transition-colors md:gap-2.5 md:px-6 lg:px-7">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger
                className="-ml-1 size-9 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Toggle sidebar"
              />
              {!isAdminPage ? (
                <button
                  type="button"
                  aria-label="Smart Search (Ctrl+K)"
                  onClick={() => setSearchOpen(true)}
                  className="hidden h-10 items-center gap-2.5 rounded-full bg-muted/85 px-3.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex md:w-72 lg:w-[340px]"
                >
                  <Search className="size-4 shrink-0" aria-hidden="true" />
                  <span className="hidden flex-1 truncate text-left md:inline">
                    Search exams, topics, questions
                  </span>
                  <kbd className="hidden rounded-md bg-surface-elevated px-2 py-0.5 font-mono text-[10.5px] font-bold text-muted-foreground shadow-2xs lg:inline-block">
                    Ctrl K
                  </kbd>
                </button>
              ) : (
                <div className="flex min-w-0 items-center gap-3">
                  <p className="truncate font-display text-base font-extrabold tracking-tight text-foreground lg:text-lg">
                    {pageTitle}
                  </p>
                  <button
                    type="button"
                    aria-label="Search users, exams, MCQs (Ctrl+K)"
                    onClick={() => setSearchOpen(true)}
                    className="hidden h-9.5 items-center gap-2 rounded-full bg-muted/85 px-3.5 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex md:w-56 lg:w-72"
                  >
                    <Search className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="flex-1 truncate text-left">
                      Search users, exams, MCQs
                    </span>
                    <kbd className="hidden rounded-md bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground shadow-2xs lg:inline-block">
                      Ctrl K
                    </kbd>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isStaff && isAdminPage && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="hidden h-10 rounded-full border-border/70 bg-muted/75 px-4 text-xs font-extrabold hover:bg-muted sm:inline-flex"
                >
                  <Link href="/dashboard">
                    <GraduationCap
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Student View
                  </Link>
                </Button>
              )}

              {/* Global Exam Category & Brand Theme Switcher */}
              <div className={cn("block", isAdminPage && "hidden")}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Select exam category"
                      className="h-10 max-w-28 gap-1 rounded-full bg-muted/85 px-2 text-[13px] font-bold text-foreground transition-colors hover:bg-muted md:max-w-none md:gap-2 md:pr-3.5 md:pl-2"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-text"
                      >
                        {activeCategory ? (
                          <CategoryBrandIcon
                            iconKey={activeCategory.brandIcon}
                            className="size-3.5"
                          />
                        ) : (
                          <Layers className="size-3.5" strokeWidth={2} />
                        )}
                      </span>
                      <span className="hidden max-w-24 truncate font-bold min-[420px]:inline-block sm:max-w-36 xl:max-w-44">
                        {activeCategory
                          ? activeCategory.name
                          : "All Categories"}
                      </span>
                      <ChevronDown
                        data-icon="inline-end"
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={6}
                    className="w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-1.5 shadow-lg"
                  >
                    <DropdownMenuLabel className="px-2.5 py-1.5 text-xs font-extrabold text-muted-foreground">
                      Select Category
                    </DropdownMenuLabel>
                    <DropdownMenuGroup className="flex flex-col gap-0.5">
                      <DropdownMenuItem
                        onClick={() => handleTrackChange("ALL")}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-2.5 rounded-md px-2.5 py-2 transition-colors",
                          !activeCategory
                            ? "bg-muted font-extrabold text-foreground"
                            : "font-bold text-foreground"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-foreground"
                          >
                            <Layers className="size-4" strokeWidth={2} />
                          </span>
                          <span className="truncate text-sm leading-snug">
                            All Categories
                          </span>
                        </span>
                        {!activeCategory && (
                          <Check
                            className="size-4 shrink-0 text-primary"
                            strokeWidth={2.4}
                          />
                        )}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator className="my-1" />
                    <DropdownMenuGroup className="flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto">
                      {categoriesError ? (
                        <DropdownMenuItem
                          onClick={() => void refetchCategories()}
                          className="cursor-pointer px-2.5 py-2 text-sm font-bold text-destructive-text"
                        >
                          Could not load categories — tap to retry
                        </DropdownMenuItem>
                      ) : categoriesLoading ? (
                        <DropdownMenuItem
                          disabled
                          className="px-2.5 py-2 text-sm font-semibold"
                        >
                          Loading categories...
                        </DropdownMenuItem>
                      ) : categories.length === 0 ? (
                        <DropdownMenuItem
                          disabled
                          className="px-2.5 py-2 text-sm font-semibold"
                        >
                          No categories available
                        </DropdownMenuItem>
                      ) : (
                        categories.map((cat) => {
                          const isSelected = activeCategory?.id === cat.id
                          const swatch = normalizeHexColor(
                            cat.brandColor,
                            DEFAULT_BRAND_COLOR
                          )
                          const swatchTokens = buildBrandColorTokens(
                            swatch,
                            resolvedTheme === "dark" ? "dark" : "light"
                          )
                          return (
                            <DropdownMenuItem
                              key={cat.id}
                              onClick={() => handleTrackChange(cat.code)}
                              className="flex cursor-pointer items-center justify-between gap-2.5 rounded-md px-2.5 py-2 transition-colors"
                              style={
                                isSelected
                                  ? { backgroundColor: swatchTokens.accent }
                                  : undefined
                              }
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="flex size-8 shrink-0 items-center justify-center rounded-md transition-colors"
                                  style={
                                    isSelected
                                      ? {
                                          backgroundColor: swatchTokens.primary,
                                          color: swatchTokens.primaryForeground,
                                        }
                                      : {
                                          backgroundColor: swatchTokens.accent,
                                          color: swatchTokens.accentForeground,
                                        }
                                  }
                                >
                                  <CategoryBrandIcon
                                    iconKey={cat.brandIcon}
                                    className="size-4"
                                    strokeWidth={2}
                                  />
                                </span>
                                <span className="flex min-w-0 flex-col">
                                  <span
                                    className={cn(
                                      "flex items-center gap-1.5 truncate text-sm leading-snug text-foreground",
                                      isSelected
                                        ? "font-extrabold"
                                        : "font-bold"
                                    )}
                                  >
                                    <span className="truncate">{cat.name}</span>
                                    {activeLiveCategorySet.has(
                                      cat.code.toUpperCase()
                                    ) && (
                                      <span
                                        title="Live exam running"
                                        className="size-2 shrink-0 rounded-full bg-destructive"
                                      />
                                    )}
                                  </span>
                                  {cat.description && (
                                    <span className="truncate text-xs font-semibold text-muted-foreground">
                                      {cat.description}
                                    </span>
                                  )}
                                </span>
                              </span>
                              {isSelected && (
                                <Check
                                  className="size-4 shrink-0"
                                  strokeWidth={2.4}
                                  style={{
                                    color: swatchTokens.accentForeground,
                                  }}
                                />
                              )}
                            </DropdownMenuItem>
                          )
                        })
                      )}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Official shadcn Popover for Notifications */}
              <Popover
                open={notifOpen}
                onOpenChange={(open) => {
                  setNotifOpen(open)
                  if (open) {
                    void queryClient.invalidateQueries({
                      queryKey: queryKeys.workspaceSummary(true),
                    })
                  }
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={
                      unreadCount > 0
                        ? `Notifications (${unreadCount} unread)`
                        : "Notifications"
                    }
                    className="relative h-10 gap-1.5 rounded-full bg-muted/85 px-3 transition-colors hover:bg-muted"
                  >
                    <Bell
                      className="size-4 text-muted-foreground"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    {unreadCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive-subtle px-1.5 text-[10.5px] leading-none font-extrabold text-destructive-text tabular-nums">
                        {unreadBadgeText}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={6}
                  className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-92 max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-popover p-0 shadow-lg ring-0"
                >
                  <div className="flex shrink-0 flex-col gap-2 px-3 pt-3 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-extrabold text-foreground">
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <Badge
                            variant="accent"
                            className="px-2 py-0 text-xs font-bold tabular-nums"
                          >
                            {unreadCount} new
                          </Badge>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          onClick={() => void handleMarkAllRead()}
                          className="h-8 px-1 text-xs font-bold"
                        >
                          Mark all read
                        </Button>
                      )}
                    </div>
                    <div
                      role="group"
                      aria-label="Notification filter"
                      className="inline-flex w-fit items-center gap-1 rounded-lg bg-muted/70 p-0.5"
                    >
                      {(["ALL", "UNREAD"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={notifFilter === mode}
                          onClick={() => setNotifFilter(mode)}
                          className={cn(
                            "min-h-8 rounded-md px-3 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                            notifFilter === mode
                              ? "bg-surface-elevated text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {mode === "ALL" ? "All" : "Unread"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Separator className="shrink-0" />
                  <div role="region" aria-label="Recent notifications" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <div className="flex flex-col divide-y divide-border/70">
                      {visibleNotifications.length === 0 ? (
                        <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">
                          <Bell
                            className="size-5 text-muted-foreground/60"
                            aria-hidden="true"
                          />
                          <p className="text-xs font-semibold text-foreground">
                            {notifFilter === "UNREAD"
                              ? "You are all caught up."
                              : "No notifications yet."}
                          </p>
                        </div>
                      ) : (
                        visibleNotifications.map((n) => {
                          const safeHref = sanitizeNotificationHref(n.href)
                          return (
                            <div
                              key={n.id}
                              className={cn(
                                "group/item flex items-start gap-2.5 px-3 py-2.5 transition-colors hover:bg-muted/50",
                                !n.read && "bg-accent/25"
                              )}
                            >
                              <NotificationIcon type={n.type} size="sm" />
                              <Link
                                href={safeHref}
                                onClick={() => {
                                  if (!n.read) {
                                    markSingleReadMutation.mutate(n.id)
                                  }
                                  setNotifOpen(false)
                                }}
                                className="flex min-w-0 flex-1 flex-col gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                <p className="line-clamp-2 text-[13px] leading-snug font-bold text-foreground">
                                  {n.title}
                                </p>
                                <p className="line-clamp-1 text-xs leading-relaxed text-muted-foreground">{n.body}</p>
                                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                  {!n.read && <span className="sr-only">Unread · </span>}
                                  {formatNotificationRelativeTime(n.createdAtMs, notifNowMs)}
                                </span>
                              </Link>
                              <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                                {!n.read && (
                                  <span
                                    aria-hidden="true"
                                    className="size-2 rounded-full bg-primary"
                                  />
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove notification: ${n.title}`}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    deleteNotificationMutation.mutate(n.id)
                                  }}
                                  className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                                >
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                  <Separator className="shrink-0" />
                  <div className="shrink-0 px-2 py-1.5">
                    <Button
                      asChild
                      variant="ghost"
                      size="xs"
                      className="h-9 w-full justify-between rounded-md text-xs font-bold text-accent-text hover:bg-accent"
                    >
                      <Link
                        href="/notifications"
                        onClick={() => setNotifOpen(false)}
                      >
                        <span>View all notifications</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>

              {/* Dual-segment Light / Dark Pill Toggle (Dashboard v3) */}
              {isAdminPage ? <ThemeSegmentedToggle /> : (
                <>
                  <ThemeSegmentedToggle className="max-md:hidden" />
                  <ThemeToggle className="size-10 rounded-full md:hidden" />
                </>
              )}

              {/* Mobile-only account menu trigger (desktop lives in sidebar footer) */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-10 rounded-full bg-muted/85 text-foreground transition-colors hover:bg-muted md:hidden"
                    aria-label="Open account menu"
                  >
                    <Avatar className="size-7 rounded-full after:hidden">
                      <AvatarFallback className="rounded-full bg-accent text-[11px] leading-none font-extrabold text-accent-text">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  className="w-68 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border bg-popover p-1.5 shadow-lg ring-0"
                >
                  {accountMenuContent}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <div
            id="main-content"
            tabIndex={-1}
            className="flex w-full min-w-0 flex-1 flex-col gap-4 p-3 pb-[calc(4rem+env(safe-area-inset-bottom,0px)+1.5rem)] outline-none md:px-6 md:py-5 md:pb-6 lg:px-7"
          >
            <PreparationSavedProvider enabled={!isAdminPage}>
              {children}
            </PreparationSavedProvider>
          </div>

          {/* Mobile-First 5-Tab Bottom Navigation Bar */}
          {!isAdminPage && (
            <nav
              aria-label="Mobile quick navigation"
              data-slot="student-bottom-nav"
              className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom,0px))] items-center justify-around border-t border-border bg-surface-elevated/95 px-[max(0.25rem,env(safe-area-inset-left,0px))] pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md md:hidden"
            >
              {(
                [
                  {
                    href: "/dashboard",
                    label: "Home",
                    icon: LayoutDashboard,
                    active: pathname === "/dashboard",
                  },
                  {
                    href: "/exams",
                    label: "Exams",
                    icon: Timer,
                    active:
                      pathname === "/exams" || pathname.startsWith("/exams/"),
                  },
                  {
                    href: "/question-bank",
                    label: "Bank",
                    icon: Database,
                    active:
                      pathname === "/question-bank" ||
                      pathname.startsWith("/question-bank/"),
                  },
                  {
                    href: "/study-materials",
                    label: "Study",
                    icon: BookOpen,
                    active:
                      pathname === "/study-materials" ||
                      pathname === "/practice",
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={tab.active ? "page" : undefined}
                    className={cn(
                      "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors",
                      tab.active
                        ? "text-accent-text font-extrabold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </Link>
                )
              })}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-bold text-muted-foreground transition-colors hover:text-foreground"
              >
                <Search className="size-5" aria-hidden="true" />
                <span>Search</span>
              </button>
            </nav>
          )}

          <SmartSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
        </SidebarInset>
      </SidebarProvider>
    </WorkspaceCategoryProvider>
  )
}
