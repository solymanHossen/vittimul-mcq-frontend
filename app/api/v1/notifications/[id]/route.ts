import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  deleteSingleNotification,
  markSingleNotificationRead,
} from "@/lib/server/notification-service"
import { updateNotificationSchema } from "@/lib/validators/platform"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import {
  apiError,
  apiSuccess,
  parseValidatedBody,
} from "@/lib/server/response"

interface RouteContext {
  params: Promise<{ id: string }>
}

async function handlePatchNotification(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseValidatedBody(request, updateNotificationSchema)
  if (!body.ok) return body.response

  const { id } = await context.params
  const result = await markSingleNotificationRead(
    auth.user.id,
    id,
    body.data.read
  )
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    { notification: result.notification, unreadCount: result.unreadCount },
    body.data.read
      ? "Notification marked as read."
      : "Notification marked as unread."
  )
}

async function handleDeleteNotification(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const { id } = await context.params
  const result = await deleteSingleNotification(auth.user.id, id)
  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    { deletedId: result.deletedId, unreadCount: result.unreadCount },
    "Notification removed."
  )
}

export const PATCH = withApiGuard(handlePatchNotification, {
  rateLimit: { scope: "notifications-write", ...RATE_LIMIT_POLICIES.mutation },
})

export const DELETE = withApiGuard(handleDeleteNotification, {
  rateLimit: { scope: "notifications-write", ...RATE_LIMIT_POLICIES.mutation },
})
