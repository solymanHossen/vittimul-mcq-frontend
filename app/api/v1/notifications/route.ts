import { NextResponse, type NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  clearReadNotifications,
  getNotificationSummary,
  listNotifications,
  markAllNotificationsRead,
} from "@/lib/server/notification-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"
import type { NotificationCategory } from "@/types/domain"

const VALID_CATEGORIES = new Set<NotificationCategory>([
  "EXAMS",
  "STUDY",
  "SOCIAL",
  "SYSTEM",
])

async function handleGetNotifications(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const sp = request.nextUrl.searchParams
  const ifNoneMatch = request.headers.get("if-none-match")

  // Ultra-lightweight polling endpoint: uses only the covering index and returns 304 when unchanged.
  if (sp.get("summary") === "1") {
    const summary = await getNotificationSummary(auth.user.id)
    if (ifNoneMatch && ifNoneMatch === summary.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: summary.etag,
          "Cache-Control": "private, no-cache",
        },
      })
    }
    const response = apiSuccess(
      {
        unreadCount: summary.unreadCount,
        latestId: summary.latestId,
        latestNotification: summary.latestNotification,
      },
      "Notification summary retrieved."
    )
    response.headers.set("ETag", summary.etag)
    response.headers.set("Cache-Control", "private, no-cache")
    return response
  }

  const rawFilter = (sp.get("filter") ?? "ALL").toUpperCase()
  const filter = rawFilter === "UNREAD" ? "UNREAD" : "ALL"
  const rawCategory = (sp.get("category") ?? "ALL").toUpperCase()
  const category = VALID_CATEGORIES.has(rawCategory as NotificationCategory)
    ? (rawCategory as NotificationCategory)
    : "ALL"
  const rawLimit = Number(sp.get("limit") ?? 25)
  const limit = Number.isFinite(rawLimit) ? rawLimit : 25
  const cursor = sp.get("cursor")

  const result = await listNotifications(auth.user.id, {
    filter,
    category,
    limit,
    cursor,
  })
  const response = apiSuccess(
    {
      notifications: result.notifications,
      unreadCount: result.unreadCount,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    },
    "Notifications retrieved."
  )
  response.headers.set("ETag", result.etag)
  response.headers.set("Cache-Control", "private, no-cache")
  return response
}

async function handleMarkNotificationsRead(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await markAllNotificationsRead(auth.user.id)
  return apiSuccess(result, "All notifications marked as read.")
}

async function handleClearReadNotifications(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await clearReadNotifications(auth.user.id)
  return apiSuccess(result, "Read notifications cleared.")
}

export const GET = withApiGuard(handleGetNotifications, {
  rateLimit: { scope: "notifications-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleMarkNotificationsRead, {
  rateLimit: { scope: "notifications-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const DELETE = withApiGuard(handleClearReadNotifications, {
  rateLimit: { scope: "notifications-write", ...RATE_LIMIT_POLICIES.mutation },
})
