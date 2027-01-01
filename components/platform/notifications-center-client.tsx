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
  groupNotificationsByDay,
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
import { Card, CardContent } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

interface NotificationPagePayload {
  notifications: WorkspaceNotification[]
  unreadCount: number
  nextCursor: string | null
  hasMore: boolean
}

const FILTER_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "UNREAD", label: "Unread" },
] as const

const CATEGORY_OPTIONS: Array<{
  value: "ALL" | NotificationCategory
  label: string
}> = [
  { value: "ALL", label: "All types" },
  { value: "EXAMS", label: "Exams" },
  { value: "STUDY", label: "Study" },
  { value: "SOCIAL", label: "Social" },
  { value: "SYSTEM", label: "System" },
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
  const grouped = useMemo(
    () => groupNotificationsByDay(allNotifications, mountNowMs),
    [allNotifications, mountNowMs]
  )

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
            <Bell className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <Badge variant="accent" className="font-bold tabular-nums">
                  {unreadCount} unread
                </Badge>
              )}
            </div>
            <p className="text-xs font-medium text-muted-foreground sm:text-sm">
              Exam reminders, results, spaced reviews, battles, and system
              updates.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            <RefreshCw
              data-icon="inline-start"
              aria-hidden="true"
              className={cn(listQuery.isFetching && "animate-spin")}
            />
            Refresh
          </Button>
          {unreadCount > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
            >
              {markAllReadMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <CheckCheck data-icon="inline-start" aria-hidden="true" />
              )}
              Mark all read
            </Button>
          )}
          {hasReadItems && (
            <Button
              type="button"
              variant="outline"
              size="sm"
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
        </div>
      </div>

      {/* Filters */}
      <div
        className={cn(
          CARD_SURFACE_CLASS,
          "flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
        )}
      >
        <div
          role="group"
          aria-label="Filter notifications by read state"
          className="inline-flex w-fit items-center gap-1 rounded-lg bg-muted/70 p-1"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(opt.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-bold transition-colors",
                  active
                    ? "bg-surface-elevated text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
                {opt.value === "UNREAD" && unreadCount > 0
                  ? ` (${unreadCount})`
                  : ""}
              </button>
            )
          })}
        </div>

        <div
          role="group"
          aria-label="Filter notifications by category"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORY_OPTIONS.map((opt) => {
            const active = category === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(opt.value)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-bold transition-colors",
                  active
                    ? "border-primary/40 bg-accent text-accent-text"
                    : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Error State */}
      {listQuery.isError && (
        <Alert variant="destructive">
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
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <Card className="rounded-2xl border-border bg-surface-elevated">
          <CardContent className="p-8">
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
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {grouped.map((group) => (
            <section
              key={group.label}
              aria-label={group.label}
              className="flex flex-col gap-2"
            >
              <h2 className="px-1 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                {group.label}
              </h2>
              <div
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex flex-col divide-y divide-border overflow-hidden"
                )}
              >
                {group.items.map((item) => {
                  const meta = getNotificationMeta(item.type)
                  const safeHref = sanitizeNotificationHref(item.href)
                  const relTime = formatNotificationRelativeTime(
                    item.createdAtMs,
                    mountNowMs
                  )
                  const exactTime = new Date(item.createdAtMs).toLocaleString()
                  return (
                    <article
                      key={item.id}
                      className={cn(
                        "group flex items-start gap-3 p-4 transition-colors hover:bg-muted/40",
                        !item.read && "bg-accent/25"
                      )}
                    >
                      <NotificationIcon type={item.type} size="md" />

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
                        className="flex min-w-0 flex-1 flex-col gap-1 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm leading-snug font-bold text-foreground">
                            {item.title}
                          </h3>
                          {!item.read && (
                            <span
                              aria-label="Unread"
                              className="size-2 shrink-0 rounded-full bg-primary"
                            />
                          )}
                          <Badge
                            variant="outline"
                            className="rounded-sm px-1.5 py-0 text-[11px] font-semibold"
                          >
                            {meta.label}
                          </Badge>
                        </div>
                        <p className="text-xs leading-relaxed font-medium text-muted-foreground sm:text-sm">
                          {item.body}
                        </p>
                        <time
                          dateTime={new Date(item.createdAtMs).toISOString()}
                          title={exactTime}
                          className="text-xs font-medium text-muted-foreground/90 tabular-nums"
                        >
                          {relTime}
                        </time>
                      </Link>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={
                            item.read ? "Mark as unread" : "Mark as read"
                          }
                          title={item.read ? "Mark as unread" : "Mark as read"}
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
                    </article>
                  )
                })}
              </div>
            </section>
          ))}

          {listQuery.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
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
