import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

async function handleGetNotifications(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await hubDb.notifications.list(auth.user.id)
  return apiSuccess(result, "Notifications retrieved.")
}

async function handleMarkNotificationsRead(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const result = await hubDb.notifications.markAllRead(auth.user.id)
  return apiSuccess(result, "All notifications marked as read.")
}

export const GET = withApiGuard(handleGetNotifications, {
  rateLimit: { scope: "notifications-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handleMarkNotificationsRead, {
  rateLimit: { scope: "notifications-write", ...RATE_LIMIT_POLICIES.mutation },
})
