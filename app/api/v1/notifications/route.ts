import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getUserNotifications } from "@/lib/server/hub-store"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const notifications = getUserNotifications(auth.user.id)
  return apiSuccess(
    {
      notifications,
      unreadCount: notifications.filter((n) => !n.read).length,
    },
    "Notifications retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const notifications = getUserNotifications(auth.user.id)
  for (const n of notifications) {
    n.read = true
  }

  return apiSuccess(
    {
      notifications,
      unreadCount: 0,
    },
    "All notifications marked as read."
  )
}
