import type { NextRequest } from "next/server"
import { authenticateRequest, extractRefreshToken } from "@/lib/server/auth-service"
import { db } from "@/lib/server/db"
import { verifyRefreshToken } from "@/lib/server/jwt"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"
import type { ActiveSessionInfo } from "@/types/auth"

async function handleListSessions(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const currentRefreshToken = extractRefreshToken(request)
  const currentPayload = currentRefreshToken
    ? await verifyRefreshToken(currentRefreshToken)
    : null
  const currentFamilyId = currentPayload?.familyId ?? null

  const activeTokens = await db.refreshTokens.listActiveForUser(auth.user.id)

  // Collapse to one active session entry per device family
  const byFamily = new Map<string, ActiveSessionInfo>()
  for (const token of activeTokens) {
    if (byFamily.has(token.familyId)) continue
    byFamily.set(token.familyId, {
      id: token.id,
      familyId: token.familyId,
      clientType: token.clientType,
      deviceName:
        token.deviceName ??
        (token.clientType === "MOBILE" ? "Mobile App" : "Web Browser"),
      userAgent: token.userAgent,
      createdAt: token.createdAt,
      lastUsedAt: token.lastUsedAt,
      expiresAt: token.expiresAt,
      isCurrent: Boolean(currentFamilyId && token.familyId === currentFamilyId),
    })
  }

  return apiSuccess(
    { sessions: Array.from(byFamily.values()) },
    "Active sessions retrieved."
  )
}

export const GET = withApiGuard(handleListSessions, {
  rateLimit: { scope: "auth-sessions-read", ...RATE_LIMIT_POLICIES.read },
})
