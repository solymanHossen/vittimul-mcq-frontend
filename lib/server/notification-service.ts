import "server-only"
import { prisma } from "@/lib/server/prisma"
import {
  getUserNotifications,
  pushUserNotification,
} from "@/lib/server/hub-store"
import {
  getNotificationCategory,
  getNotificationTypesForCategory,
  parseNotificationBigIntId,
  sanitizeNotificationHref,
} from "@/lib/notifications"
import type {
  NotificationCategory,
  WorkspaceNotification,
} from "@/types/domain"

function isMemoryMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

export interface NotificationSummaryResult {
  unreadCount: number
  latestId: string | null
  latestNotification: WorkspaceNotification | null
  etag: string
}

export interface NotificationListOptions {
  filter?: "ALL" | "UNREAD"
  category?: "ALL" | NotificationCategory
  limit?: number
  cursor?: string | null
}

export interface NotificationListResult {
  notifications: WorkspaceNotification[]
  unreadCount: number
  nextCursor: string | null
  hasMore: boolean
  etag: string
}

function mapPrismaNotification(row: {
  id: bigint
  type: string
  title: string
  body: string
  data: unknown
  readAt: Date | null
  createdAt: Date
}): WorkspaceNotification {
  const rawHref =
    row.data && typeof row.data === "object" && "href" in row.data
      ? (row.data as Record<string, unknown>).href
      : "/dashboard"
  return {
    id: row.id.toString(),
    type: row.type,
    category: getNotificationCategory(row.type),
    title: row.title,
    body: row.body,
    href: sanitizeNotificationHref(rawHref),
    read: Boolean(row.readAt),
    readAtMs: row.readAt ? row.readAt.getTime() : null,
    createdAtMs: row.createdAt.getTime(),
  }
}

export function buildNotificationsEtag(
  unreadCount: number,
  latestId: string | null
): string {
  return `W/"ntf-${unreadCount}-${latestId ?? "0"}"`
}

async function ensureStarterRowsPrisma(userId: string): Promise<void> {
  const existing = await prisma.notification.findFirst({
    where: { userId },
    select: { id: true },
  })
  if (existing) return
  await prisma.notification.createMany({
    data: [
      {
        userId,
        type: "REVIEW_DUE",
        title: "Spaced Review Cards Ready",
        body: "Open your FSRS review deck to lock in today's high-yield MCQs.",
        data: { href: "/practice" },
      },
      {
        userId,
        type: "LIVE_EXAM",
        title: "47th BCS Live Model Test Open",
        body: "Join the timed model test with negative-marking & confidence diagnostics.",
        data: { href: "/exams" },
      },
    ],
  })
}

export async function notifyUser(
  userId: string,
  input: {
    type?: string
    title: string
    body: string
    href: string
    meta?: Record<string, unknown>
  }
): Promise<void> {
  const safeHref = sanitizeNotificationHref(input.href)
  const safeType = (input.type ?? "SYSTEM").trim().toUpperCase().slice(0, 64)
  const safeTitle = input.title.trim().slice(0, 200)
  const safeBody = input.body.trim().slice(0, 1000)

  if (!userId || !safeTitle) return

  if (isMemoryMode()) {
    pushUserNotification(userId, {
      type: safeType,
      title: safeTitle,
      body: safeBody,
      href: safeHref,
    })
    return
  }

  await prisma.notification
    .create({
      data: {
        userId,
        type: safeType,
        title: safeTitle,
        body: safeBody,
        data: { ...(input.meta ?? {}), href: safeHref },
      },
    })
    .catch(() => {})
}

/**
 * Lightweight, shared-server-friendly unread summary hitting only the
 * `[userId, readAt, createdAt]` composite index (zero full-list scans).
 */
export async function getNotificationSummary(
  userId: string
): Promise<NotificationSummaryResult> {
  if (isMemoryMode()) {
    const list = getUserNotifications(userId)
    const unread = list.filter((n) => !n.read)
    const latest = unread[0] ?? list[0] ?? null
    return {
      unreadCount: unread.length,
      latestId: latest?.id ?? null,
      latestNotification: latest,
      etag: buildNotificationsEtag(unread.length, latest?.id ?? null),
    }
  }

  const [unreadCount, latestRow] = await Promise.all([
    prisma.notification.count({
      where: { userId, readAt: null },
    }),
    prisma.notification.findFirst({
      where: { userId, readAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  ])

  const latestNotification = latestRow
    ? mapPrismaNotification(latestRow)
    : null
  const latestId = latestRow ? latestRow.id.toString() : null

  return {
    unreadCount,
    latestId,
    latestNotification,
    etag: buildNotificationsEtag(unreadCount, latestId),
  }
}

export async function listNotifications(
  userId: string,
  options: NotificationListOptions = {}
): Promise<NotificationListResult> {
  const filter = options.filter === "UNREAD" ? "UNREAD" : "ALL"
  const category = options.category ?? "ALL"
  const limit = Math.min(50, Math.max(1, Number(options.limit ?? 25) || 25))

  if (isMemoryMode()) {
    let items = [...getUserNotifications(userId)]
    const unreadCount = items.filter((n) => !n.read).length
    if (filter === "UNREAD") {
      items = items.filter((n) => !n.read)
    }
    if (category !== "ALL") {
      items = items.filter((n) => n.category === category)
    }
    if (options.cursor) {
      const idx = items.findIndex((n) => n.id === options.cursor)
      if (idx >= 0) items = items.slice(idx + 1)
    }
    const page = items.slice(0, limit)
    const hasMore = items.length > limit
    const nextCursor = hasMore ? (page[page.length - 1]?.id ?? null) : null
    const latestId = getUserNotifications(userId)[0]?.id ?? null
    return {
      notifications: page,
      unreadCount,
      nextCursor,
      hasMore,
      etag: buildNotificationsEtag(unreadCount, latestId),
    }
  }

  await ensureStarterRowsPrisma(userId)

  const cursorId = options.cursor
    ? parseNotificationBigIntId(options.cursor)
    : null

  const where = {
    userId,
    ...(filter === "UNREAD" ? { readAt: null } : {}),
    ...(category !== "ALL"
      ? { type: { in: [...getNotificationTypesForCategory(category)] } }
      : {}),
    ...(cursorId ? { id: { lt: cursorId } } : {}),
  }

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    }),
    prisma.notification.count({
      where: { userId, readAt: null },
    }),
  ])

  const hasMore = rows.length > limit
  const sliced = hasMore ? rows.slice(0, limit) : rows
  const notifications = sliced.map(mapPrismaNotification)
  const nextCursor = hasMore
    ? (notifications[notifications.length - 1]?.id ?? null)
    : null
  const latestId = notifications[0]?.id ?? null

  return {
    notifications,
    unreadCount,
    nextCursor,
    hasMore,
    etag: buildNotificationsEtag(unreadCount, latestId),
  }
}

export async function markSingleNotificationRead(
  userId: string,
  rawId: string,
  read = true
): Promise<
  | { ok: true; notification: WorkspaceNotification; unreadCount: number }
  | { ok: false; status: number; code: string; message: string }
> {
  if (isMemoryMode()) {
    const list = getUserNotifications(userId)
    const found = list.find((n) => n.id === rawId)
    if (!found) {
      return {
        ok: false,
        status: 404,
        code: "NOTIFICATION_NOT_FOUND",
        message: "Notification not found.",
      }
    }
    found.read = read
    found.readAtMs = read ? Date.now() : null
    return {
      ok: true,
      notification: { ...found },
      unreadCount: list.filter((n) => !n.read).length,
    }
  }

  const id = parseNotificationBigIntId(rawId)
  if (!id) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_NOTIFICATION_ID",
      message: "Invalid notification identifier.",
    }
  }

  const existing = await prisma.notification.findFirst({
    where: { id, userId },
  })
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOTIFICATION_NOT_FOUND",
      message: "Notification not found.",
    }
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { readAt: read ? (existing.readAt ?? new Date()) : null },
  })

  const unreadCount = await prisma.notification.count({
    where: { userId, readAt: null },
  })

  return {
    ok: true,
    notification: mapPrismaNotification(updated),
    unreadCount,
  }
}

export async function markAllNotificationsRead(userId: string) {
  if (isMemoryMode()) {
    const list = getUserNotifications(userId)
    const now = Date.now()
    for (const n of list) {
      n.read = true
      n.readAtMs = n.readAtMs ?? now
    }
    return { notifications: list, unreadCount: 0 }
  }

  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  })
  const result = await listNotifications(userId, { limit: 25 })
  return {
    notifications: result.notifications,
    unreadCount: 0,
  }
}

export async function deleteSingleNotification(
  userId: string,
  rawId: string
): Promise<
  | { ok: true; deletedId: string; unreadCount: number }
  | { ok: false; status: number; code: string; message: string }
> {
  if (isMemoryMode()) {
    const list = getUserNotifications(userId)
    const idx = list.findIndex((n) => n.id === rawId)
    if (idx === -1) {
      return {
        ok: false,
        status: 404,
        code: "NOTIFICATION_NOT_FOUND",
        message: "Notification not found.",
      }
    }
    list.splice(idx, 1)
    return {
      ok: true,
      deletedId: rawId,
      unreadCount: list.filter((n) => !n.read).length,
    }
  }

  const id = parseNotificationBigIntId(rawId)
  if (!id) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_NOTIFICATION_ID",
      message: "Invalid notification identifier.",
    }
  }

  const deleted = await prisma.notification.deleteMany({
    where: { id, userId },
  })
  if (deleted.count === 0) {
    return {
      ok: false,
      status: 404,
      code: "NOTIFICATION_NOT_FOUND",
      message: "Notification not found.",
    }
  }

  const unreadCount = await prisma.notification.count({
    where: { userId, readAt: null },
  })

  return { ok: true, deletedId: rawId, unreadCount }
}

export async function clearReadNotifications(userId: string): Promise<{
  removedCount: number
  unreadCount: number
}> {
  if (isMemoryMode()) {
    const list = getUserNotifications(userId)
    const before = list.length
    const remaining = list.filter((n) => !n.read)
    list.splice(0, list.length, ...remaining)
    return {
      removedCount: before - remaining.length,
      unreadCount: remaining.length,
    }
  }

  const res = await prisma.notification.deleteMany({
    where: { userId, readAt: { not: null } },
  })
  const unreadCount = await prisma.notification.count({
    where: { userId, readAt: null },
  })
  return { removedCount: res.count, unreadCount }
}
