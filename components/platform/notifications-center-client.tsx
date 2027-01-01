"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Bell,
  CheckCheck,
  MailCheck,
  MailOpen,
  RefreshCw,
  Trash2,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  formatNotificationRelativeTime,
  getNotificationMeta,
  sanitizeNotificationHref,
} from "@/lib/notifications"
import { NotificationIcon } from "@/components/platform/notification-icon"
import type {
  NotificationCategory,
  WorkspaceNotification,
} from "@/types/domain"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { PageHeader } from "@/components/ui/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

interface NotificationPagePayload {
  notifications: WorkspaceNotification[]
  unreadCount: number
  nextCursor: string | null
  hasMore: boolean
}

const PRIMARY_FILTERS: Array<{
  key: string
  label: string
  filter: "ALL" | "UNREAD"
  category: "ALL" | NotificationCategory
}> = [
  { key: "ALL", label: "All", filter: "ALL", category: "ALL" },
  { key: "UNREAD", label: "Unread", filter: "UNREAD", category: "ALL" },
  { key: "EXAMS", label: "Exams", filter: "ALL", category: "EXAMS" },
  { key: "STUDY", label: "Study", filter: "ALL", category: "STUDY" },
  { key: "SOCIAL", label: "Social", filter: "ALL", category: "SOCIAL" },
  { key: "SYSTEM", label: "System", filter: "ALL", category: "SYSTEM" },
]

export function NotificationsCenterClient() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL")
  const [category, setCategory] = useState<"ALL" | NotificationCategory>("ALL")
  const [mountNowMs] = useState(() => Date.now())

  const listQuery = useInfiniteQuery({
    queryKey: queryKeys.notifications.list({ filter, category, limit: 20 }),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }): Promise<NotificationPagePayload> => {
      const params = new URLSearchParams({
        filter,
        category,
        limit: "20",
      })
      if (pageParam) params.set("cursor", pageParam)
      const res = await api.get<NotificationPagePayload>(
        `/notifications?${params.toString()}`,
        { signal }
      )
      return res.data
    },
    getNextPageParam: (lastPage: NotificationPagePayload) =>
      lastPage.hasMore ? lastPage.nextCursor : undefined,
  })

  const syncGlobalCaches = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all })
    void queryClient.invalidateQueries({
      queryKey: queryKeys.workspaceSummary(true),
    })
  }

  const toggleReadMutation = useMutation({
    mutationFn: async ({ id, read }: { id: string; read: boolean }) => {
      await api.patch(`/notifications/${encodeURIComponent(id)}`, { read })
    },
    onSuccess: () => syncGlobalCaches(),
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not update notification status."
      )
    },
  })

  const deleteOneMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/notifications/${encodeURIComponent(id)}`)
    },
    onSuccess: () => {
      syncGlobalCaches()
      toast.success("Notification removed.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not remove notification."
      )
    },
  })

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await api.post("/notifications")
    },
    onSuccess: () => {
      syncGlobalCaches()
      toast.success("All notifications marked as read.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not mark notifications as read."
      )
    },
  })

  const clearReadMutation = useMutation({
    mutationFn: async () => {
      const res = await api.delete<{ removedCount: number }>("/notifications")
      return res.data.removedCount
    },
    onSuccess: (removedCount) => {
      syncGlobalCaches()
      toast.success(
        removedCount > 0
          ? `Cleared ${removedCount} read notification${removedCount === 1 ? "" : "s"}.`
          : "No read notifications to clear."
      )
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not clear read notifications."
      )
    },
  })

  const allNotifications = useMemo(() => {
    const seen = new Set<string>()
    const merged: WorkspaceNotification[] = []
    for (const page of listQuery.data?.pages ?? []) {
      for (const item of page.notifications) {
        if (!seen.has(item.id)) {
          seen.add(item.id)
          merged.push(item)
        }
      }
    }
    return merged
  }, [listQuery.data?.pages])

  const unreadCount = listQuery.data?.pages[0]?.unreadCount ?? 0
  const hasReadItems = allNotifications.some((n) => n.read)
  const grouped = useMemo(() => {
    const now = new Date(mountNowMs)
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime()
    const today: WorkspaceNotification[] = []
    const earlier: WorkspaceNotification[] = []
    for (const item of allNotifications) {
      if (item.createdAtMs >= startOfToday) today.push(item)
      else earlier.push(item)
    }
    const groups: Array<{ label: string; items: WorkspaceNotification[] }> = []
    if (today.length > 0) groups.push({ label: "Today", items: today })
    if (earlier.length > 0) groups.push({ label: "Earlier", items: earlier })
    return groups
  }, [allNotifications, mountNowMs])

  const activeFilterKey =
    filter === "UNREAD" ? "UNREAD" : category === "ALL" ? "ALL" : category

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Header with inline pill filters & Mark all read */}
      <PageHeader
        title="Notifications"
        subtitle="Stay updated on live exams, FSRS reviews, and battle invites."
        actions={
          <>
            <div
              role="group"
              aria-label="Filter notifications"
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-[14px] border border-border/70 bg-muted/75 p-1 sm:rounded-full"
            >
              {PRIMARY_FILTERS.map((opt) => {
                const active = activeFilterKey === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(opt.filter)
                      setCategory(opt.category)
                    }}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors sm:text-[13px]",
                      active
                        ? "bg-surface-elevated font-extrabold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {opt.label}
                    {opt.key === "UNREAD" && unreadCount > 0
                      ? ` (${unreadCount})`
                      : ""}
                  </button>
                )
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl border-border/70 bg-muted/70 font-bold hover:bg-muted"
              disabled={markAllReadMutation.isPending || unreadCount === 0}
              onClick={() => markAllReadMutation.mutate()}
            >
              {markAllReadMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <CheckCheck data-icon="inline-start" aria-hidden="true" />
              )}
              Mark all read
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Refresh notifications"
              title="Refresh notifications"
              onClick={() => void listQuery.refetch()}
              disabled={listQuery.isFetching}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn(listQuery.isFetching && "animate-spin")}
              />
            </Button>

            {hasReadItems && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl font-bold"
                disabled={clearReadMutation.isPending}
                onClick={() => clearReadMutation.mutate()}
              >
                {clearReadMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                )}
                Clear read
              </Button>
            )}
          </>
        }
      />

      {/* Error State */}
      {listQuery.isError && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>Unable to load notifications right now.</span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void listQuery.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Loading State */}
      {listQuery.isLoading ? (
        <div
          className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-4 sm:p-5")}
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-18 w-full rounded-[14px]" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className={cn(CARD_SURFACE_CLASS, "p-8")}>
          <EmptyState
            icon={<Bell aria-hidden="true" />}
            title={
              filter === "UNREAD"
                ? "All caught up!"
                : "No notifications found"
            }
            description={
              filter === "UNREAD" || category !== "ALL"
                ? "Try clearing your filters to see earlier updates."
                : "Exam alerts, results, and study reminders will appear here."
            }
            className="border-0 bg-transparent"
            action={
              filter !== "ALL" || category !== "ALL" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilter("ALL")
                    setCategory("ALL")
                  }}
                >
                  Show all notifications
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-5 p-4 sm:p-5"
            )}
          >
            {grouped.map((group) => (
              <section
                key={group.label}
                aria-label={group.label}
                className="flex flex-col gap-2.5"
              >
                <h2 className="px-1 text-xs font-extrabold tracking-wide text-muted-foreground">
                  {group.label}
                </h2>
                <div className="flex flex-col gap-2.5">
                  {group.items.map((item) => {
                    const meta = getNotificationMeta(item.type)
                    const safeHref = sanitizeNotificationHref(item.href)
                    const relTime = formatNotificationRelativeTime(
                      item.createdAtMs,
                      mountNowMs
                    )
                    const exactTime = new Date(
                      item.createdAtMs
                    ).toLocaleString()
                    return (
                      <article
                        key={item.id}
                        className={cn(
                          "group flex flex-col gap-3 rounded-[14px] px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:gap-3.5",
                          item.read
                            ? "bg-muted/40 hover:bg-muted/65"
                            : "bg-accent/40 hover:bg-accent/60"
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <NotificationIcon
                            type={item.type}
                            size="md"
                            className="rounded-xl"
                          />

                          <Link
                            href={safeHref}
                            onClick={() => {
                              if (!item.read) {
                                toggleReadMutation.mutate({
                                  id: item.id,
                                  read: true,
                                })
                              }
                            }}
                            className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[15px] leading-snug font-extrabold text-foreground">
                                {item.title}
                              </h3>
                              {!item.read && (
                                <span
                                  aria-label="Unread"
                                  className="size-2 shrink-0 rounded-full bg-primary"
                                />
                              )}
                              <Badge variant="outline" className="text-[11px]">
                                {meta.label}
                              </Badge>
                            </div>
                            <p className="text-[13px] leading-relaxed font-medium text-muted-foreground">
                              {item.body}
                            </p>
                          </Link>
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-2 sm:pl-2">
                          <time
                            dateTime={new Date(item.createdAtMs).toISOString()}
                            title={exactTime}
                            className="text-xs font-semibold whitespace-nowrap text-muted-foreground tabular-nums"
                          >
                            {relTime}
                          </time>

                          <Button
                            asChild
                            variant={item.read ? "outline" : "default"}
                            size="xs"
                            className="h-8 rounded-xl px-3.5 font-bold"
                          >
                            <Link
                              href={safeHref}
                              onClick={() => {
                                if (!item.read) {
                                  toggleReadMutation.mutate({
                                    id: item.id,
                                    read: true,
                                  })
                                }
                              }}
                            >
                              View
                            </Link>
                          </Button>

                          <div className="flex items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={
                                item.read ? "Mark as unread" : "Mark as read"
                              }
                              title={
                                item.read ? "Mark as unread" : "Mark as read"
                              }
                              disabled={toggleReadMutation.isPending}
                              onClick={() =>
                                toggleReadMutation.mutate({
                                  id: item.id,
                                  read: !item.read,
                                })
                              }
                            >
                              {item.read ? (
                                <MailOpen aria-hidden="true" />
                              ) : (
                                <MailCheck aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Remove notification"
                              title="Remove notification"
                              className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                              disabled={deleteOneMutation.isPending}
                              onClick={() => deleteOneMutation.mutate(item.id)}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>

          {listQuery.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl font-bold"
                disabled={listQuery.isFetchingNextPage}
                onClick={() => void listQuery.fetchNextPage()}
              >
                {listQuery.isFetchingNextPage && (
                  <Spinner data-icon="inline-start" />
                )}
                {listQuery.isFetchingNextPage ? "Loading..." : "Load earlier"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
