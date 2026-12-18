"use client"

import * as React from "react"
import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { isAdminRole, isStaffRole } from "@/auth.config"
import { BrandLogoMark } from "@/components/brand-logo"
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
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { WorkspaceCategoryProvider } from "@/components/platform/workspace-category-context"
import { cn, getInitials } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import type { ExamCategory, WorkspaceNotification } from "@/types/domain"
import {
  LayoutDashboard,
  BookOpen,
  Timer,
  Zap,
  Database,
  Layers,
  Star,
  Swords,
  Bot,
  Users,
  MessageSquare,
  Trophy,
  BarChart3,
  Shield,
  Bell,
  Flame,
  ChevronDown,
  Check,
  GraduationCap,
  FolderTree,
  FileQuestion,
  ClipboardCheck,
  ScrollText,
  Crown,
  CreditCard,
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
  }>
}

interface ShellSummaryResponse {
  xp: number
  streakDays: number
  notifications: WorkspaceNotification[]
  plan?: {
    code: string
    name: string
    tier: "FREE" | "PRO" | "ULTIMATE"
  }
}

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/study-materials": "Study Materials",
  "/exams": "Live Exams",
  "/quick-practice": "Quick Practice",
  "/question-bank": "Question Bank",
  "/practice": "Spaced Review",
  "/favorites": "Favorites",
  "/challenges": "Battle Arena",
  "/ai-tutor": "AI Tutor",
  "/community": "Community",
  "/messages": "Messages",
  "/leaderboard": "Leaderboard",
  "/analytics": "Analytics",
  "/plans": "Plans & Billing",
  "/profile": "Profile",
  "/settings": "Settings",
  "/admin": "Admin Studio",
}

const ADMIN_SECTION_TITLES: Record<string, string> = {
  overview: "Admin Overview",
  questions: "Questions",
  exams: "Exams",
  "question-bank": "Question Bank",
  categories: "Categories",
  curriculum: "Curriculum",
  users: "People",
  billing: "Plans & Billing",
  reports: "Moderation",
  audit: "Activity Log",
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

function WorkspaceSidebar({
  isAdminPage,
  adminTab,
  pathname,
  navGroups,
  streakDays,
}: {
  isAdminPage: boolean
  adminTab: string
  pathname: string
  navGroups: NavGroup[]
  streakDays: number
}) {
  const { setOpenMobile } = useSidebar()
  const closeMobile = () => setOpenMobile(false)

  return (
    <Sidebar
      collapsible="icon"
      variant="sidebar"
      className="border-r border-border/60"
    >
      <SidebarHeader className="h-[76px] justify-center border-b border-border/50 px-3 group-data-[collapsible=icon]:px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip={isAdminPage ? "Vittimul Admin" : "Vittimul MCQ"}
              className="h-11 rounded-2xl px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! hover:bg-secondary/70"
            >
              <Link
                href={isAdminPage ? "/admin" : "/dashboard"}
                onClick={closeMobile}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/40">
                  {isAdminPage ? (
                    <Shield
                      className="size-4 text-accent-foreground"
                      aria-hidden="true"
                    />
                  ) : (
                    <BrandLogoMark className="size-7.5" />
                  )}
                </span>
                <span className="flex min-w-0 items-center gap-2 group-data-[collapsible=icon]:hidden">
                  <span className="truncate text-base font-bold tracking-tight text-[#081c59] dark:text-foreground">
                    Vittimul
                    <span className="text-[#0057ff] dark:text-primary">
                      MCQ
                    </span>
                  </span>
                  {isAdminPage && (
                    <Badge
                      variant="secondary"
                      className="rounded-full px-2 py-0 text-[10px]"
                    >
                      Admin
                    </Badge>
                  )}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-1 px-2 py-3 group-data-[collapsible=icon]:px-1.5">
        {navGroups.map((group) => (
          <SidebarGroup
            key={group.label}
            className="border-b border-sidebar-border px-1 py-2.5 last:border-b-0"
          >
            <SidebarGroupLabel className="px-3 text-xs font-semibold tracking-wide text-muted-foreground/85 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active =
                    isAdminPage && item.href.startsWith("/admin?")
                      ? adminTab === item.href.split("tab=")[1]
                      : pathname === item.href ||
                        (item.href !== "/dashboard" &&
                          pathname.startsWith(`${item.href}/`))

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className="h-11 gap-3 rounded-xl px-3 text-base font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground data-[active=true]:bg-accent data-[active=true]:font-bold data-[active=true]:text-accent-foreground [&>svg]:size-5"
                      >
                        <Link
                          href={item.href}
                          onClick={closeMobile}
                          aria-current={active ? "page" : undefined}
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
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

      <SidebarFooter className="border-t border-border/50 p-3 group-data-[collapsible=icon]:p-2">
        <Button
          asChild
          variant="outline"
          className="h-12 w-full rounded-full border-border bg-card text-base font-bold shadow-sm group-data-[collapsible=icon]:hidden"
        >
          <Link
            href={isAdminPage ? "/admin?tab=reports" : "/practice"}
            onClick={closeMobile}
          >
            {isAdminPage ? "Review reports" : "Start a review"}
          </Link>
        </Button>

        <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip={
                isAdminPage
                  ? "Review moderation reports"
                  : `${streakDays} day streak · Start a review`
              }
              className="justify-center rounded-xl bg-secondary/60 text-primary hover:bg-accent"
            >
              <Link
                href={isAdminPage ? "/admin?tab=reports" : "/practice"}
                onClick={closeMobile}
              >
                <Layers aria-hidden="true" />
                <span>{isAdminPage ? "Review reports" : "Start a review"}</span>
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
  const isAdminPage = pathname === "/admin"
  const queryClient = useQueryClient()
  const adminTab = useSyncExternalStore(
    subscribeAdminLocation,
    getAdminTab,
    () => "overview"
  )
  const [notifOpen, setNotifOpen] = useState(false)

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

  const { data: categories = [] } = useQuery({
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
  const notifications = Array.isArray(shellSummary?.notifications)
    ? shellSummary.notifications
    : []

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
            prev ? { ...prev, notifications: nextNotifications } : prev
        )
      }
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
      label: "Learn",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/study-materials", label: "Study Materials", icon: BookOpen },
        { href: "/exams", label: "Live Exams", icon: Timer },
        { href: "/quick-practice", label: "Quick Practice", icon: Zap },
        { href: "/question-bank", label: "Question Bank", icon: Database },
        { href: "/practice", label: "Spaced Review", icon: Layers },
        { href: "/favorites", label: "Favorites", icon: Star },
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
      label: "Community & Plans",
      items: [
        { href: "/community", label: "Community", icon: Users },
        { href: "/messages", label: "Messages", icon: MessageSquare },
        { href: "/plans", label: "Plans & Billing", icon: Crown },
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
            ...(isAdmin
              ? [
                  {
                    href: "/admin?tab=billing",
                    label: "Plans & Billing",
                    icon: CreditCard,
                  },
                ]
              : []),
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
            "--sidebar-width": "16.5rem",
            "--sidebar-width-icon": "3.75rem",
            "--radius": isAdminPage ? "1.3rem" : "0.65rem",
            "--workspace-card-padding": isAdminPage ? "1.75rem" : "1.25rem",
          } as React.CSSProperties
        }
      >
        <WorkspaceSidebar
          isAdminPage={isAdminPage}
          adminTab={adminTab}
          pathname={pathname}
          navGroups={navGroups}
          streakDays={streakDays}
        />

        <SidebarInset
          className={cn(
            "min-w-0 bg-background",
            !isAdminPage && "workspace-design"
          )}
        >
          <header
            className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card px-4 transition-colors sm:px-6"
            style={
              !isAdminPage && activeCategory
                ? {
                    borderBottomColor: `${normalizeHexColor(activeCategory.brandColor, DEFAULT_BRAND_COLOR)}45`,
                  }
                : undefined
            }
          >
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger
                className="-ml-1 size-9 rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Toggle sidebar"
              />
              <Separator
                orientation="vertical"
                className="mx-1 hidden h-5 sm:block"
              />
              <p className="truncate text-base font-bold tracking-tight text-foreground sm:text-xl">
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
                        <GraduationCap
                          className="size-3.5"
                          aria-hidden="true"
                        />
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

              {/* Global Exam Category & Brand Theme Switcher */}
              <div className={cn("block", isAdminPage && "hidden")}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Select exam category"
                      className="h-11 gap-2.5 rounded-full border-border/80 bg-card pr-3.5 pl-2 text-sm font-bold text-foreground shadow-xs transition-colors hover:bg-secondary/60"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-6 shrink-0 items-center justify-center rounded-full text-white"
                        style={{
                          backgroundColor: activeCategory
                            ? normalizeHexColor(
                                activeCategory.brandColor,
                                DEFAULT_BRAND_COLOR
                              )
                            : DEFAULT_BRAND_COLOR,
                        }}
                      >
                        {activeCategory ? (
                          <CategoryBrandIcon
                            iconKey={activeCategory.brandIcon}
                            className="size-3.5"
                          />
                        ) : (
                          <Layers className="size-3.5" strokeWidth={1.9} />
                        )}
                      </span>
                      <span className="max-w-[130px] truncate text-base font-bold sm:max-w-[190px]">
                        {activeCategory
                          ? activeCategory.name
                          : "All Categories"}
                      </span>
                      <ChevronDown className="size-4 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={8}
                    className="w-80 rounded-2xl border border-border/80 bg-popover p-2 shadow-xl"
                  >
                    <DropdownMenuLabel className="px-3 py-2 text-xs font-medium text-muted-foreground">
                      Select Category
                    </DropdownMenuLabel>
                    <DropdownMenuGroup className="flex flex-col gap-0.5">
                      <DropdownMenuItem
                        onClick={() => handleTrackChange("ALL")}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors",
                          !activeCategory
                            ? "bg-secondary/80 font-semibold text-foreground"
                            : "font-medium text-foreground"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground"
                          >
                            <Layers className="size-4" strokeWidth={1.85} />
                          </span>
                          <span className="truncate text-[15px] leading-snug">
                            All Categories
                          </span>
                        </span>
                        {!activeCategory && (
                          <Check
                            className="size-4 shrink-0 text-primary"
                            strokeWidth={2.25}
                          />
                        )}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator className="my-1.5" />
                    <DropdownMenuGroup className="flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto">
                      {categories.length === 0 ? (
                        <DropdownMenuItem
                          disabled
                          className="px-3 py-2.5 text-sm"
                        >
                          Loading categories...
                        </DropdownMenuItem>
                      ) : (
                        categories.map((cat) => {
                          const isSelected = activeCategory?.id === cat.id
                          const swatch = normalizeHexColor(
                            cat.brandColor,
                            DEFAULT_BRAND_COLOR
                          )
                          return (
                            <DropdownMenuItem
                              key={cat.id}
                              onClick={() => handleTrackChange(cat.code)}
                              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors"
                              style={
                                isSelected
                                  ? { backgroundColor: `${swatch}14` }
                                  : undefined
                              }
                            >
                              <span className="flex min-w-0 items-center gap-3">
                                <span
                                  aria-hidden="true"
                                  className="flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors"
                                  style={
                                    isSelected
                                      ? {
                                          backgroundColor: swatch,
                                          color: "#ffffff",
                                        }
                                      : {
                                          backgroundColor: `${swatch}16`,
                                          color: swatch,
                                        }
                                  }
                                >
                                  <CategoryBrandIcon
                                    iconKey={cat.brandIcon}
                                    className="size-4"
                                    strokeWidth={1.9}
                                  />
                                </span>
                                <span className="flex min-w-0 flex-col">
                                  <span
                                    className={cn(
                                      "truncate text-[15px] leading-snug text-foreground",
                                      isSelected
                                        ? "font-semibold"
                                        : "font-medium"
                                    )}
                                  >
                                    {cat.name}
                                  </span>
                                  {cat.description && (
                                    <span className="truncate text-xs text-muted-foreground">
                                      {cat.description}
                                    </span>
                                  )}
                                </span>
                              </span>
                              {isSelected && (
                                <Check
                                  className="size-4 shrink-0"
                                  strokeWidth={2.25}
                                  style={{ color: swatch }}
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

              {/* Plan Pill */}
              {!isAdminPage && activePlan && (
                <Button
                  asChild
                  variant={activePlan.tier === "FREE" ? "outline" : "secondary"}
                  size="sm"
                  className="hidden h-11 rounded-full px-3 text-sm font-bold lg:inline-flex"
                >
                  <Link href="/plans" title="Manage subscription plan">
                    <Crown
                      className="size-3.5 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      {activePlan.tier === "FREE" ? "Upgrade" : activePlan.tier}
                    </span>
                  </Link>
                </Button>
              )}

              {/* XP Pill */}
              <Button
                asChild
                variant="outline"
                size="sm"
                className={cn(
                  "hidden h-11 rounded-full bg-card px-3 text-sm font-bold xl:inline-flex",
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
                    className="relative rounded-full"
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
                    className="rounded-full"
                    aria-label="Open account menu"
                  >
                    <Avatar className="size-9">
                      <AvatarFallback className="bg-accent text-sm font-medium text-accent-foreground">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-72 rounded-3xl p-3"
                >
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
                    <DropdownMenuItem asChild>
                      <Link href="/profile">
                        <Users />
                        Profile &amp; Settings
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

          <div className="workspace-content landing-container flex min-w-0 flex-1 flex-col gap-6 py-5">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </WorkspaceCategoryProvider>
  )
}
