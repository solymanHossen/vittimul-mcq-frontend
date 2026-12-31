import "server-only"
import { randomUUID } from "node:crypto"
import type { NextRequest, NextResponse } from "next/server"
import { isAdminRole, isStaffRole } from "@/auth.config"
import { db, type StoredUser } from "./db"
import { recordAuditEvent } from "./audit"
import { apiError } from "./response"
import { sha256 } from "./crypto"
import { getClientIp } from "./rate-limit"
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
} from "./jwt"
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "./cookies"
import type { ApiErrorResponse, SessionClientType } from "@/types/auth"

export function detectClientType(
  request?: NextRequest,
  explicit?: SessionClientType
): SessionClientType {
  if (explicit === "MOBILE" || explicit === "WEB") return explicit
  const header = request?.headers.get("x-client-type")?.trim().toUpperCase()
  if (header === "MOBILE") return "MOBILE"
  return "WEB"
}

export function deriveDeviceName(
  request?: NextRequest,
  explicitName?: string | null,
  clientType: SessionClientType = "WEB"
): string {
  const custom = explicitName?.trim()
  if (custom) return custom.slice(0, 120)

  const ua = request?.headers.get("user-agent") ?? ""
  if (!ua) {
    return clientType === "MOBILE" ? "Mobile App" : "Web Browser"
  }

  let browser = "Browser"
  if (/Edg\//i.test(ua)) browser = "Edge"
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome"
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari"
  else if (/Firefox\//i.test(ua)) browser = "Firefox"
  else if (/okhttp|VittimulMobile|ReactNative|Flutter/i.test(ua))
    browser = "Vittimul App"

  let os = ""
  if (/iPhone|iPad/i.test(ua)) os = "iOS"
  else if (/Android/i.test(ua)) os = "Android"
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS"
  else if (/Windows/i.test(ua)) os = "Windows"
  else if (/Linux/i.test(ua)) os = "Linux"

  return os ? `${browser} on ${os}` : browser
}

export interface IssueTokenOptions {
  existingFamilyId?: string
  request?: NextRequest
  clientType?: SessionClientType
  deviceName?: string | null
  jti?: string
}

export async function issueTokenPair(
  user: StoredUser,
  optionsOrFamilyId?: string | IssueTokenOptions
): Promise<{
  accessToken: string
  refreshToken: string
  familyId: string
  jti: string
  sessionId: string
  clientType: SessionClientType
  expiresIn: number
}> {
  const opts: IssueTokenOptions =
    typeof optionsOrFamilyId === "string"
      ? { existingFamilyId: optionsOrFamilyId }
      : (optionsOrFamilyId ?? {})

  const jti = opts.jti ?? randomUUID()
  const familyId = opts.existingFamilyId ?? randomUUID()
  const clientType = detectClientType(opts.request, opts.clientType)
  const deviceName = deriveDeviceName(opts.request, opts.deviceName, clientType)
  const userAgent =
    opts.request?.headers.get("user-agent")?.slice(0, 255) ?? null
  const ipHash = opts.request ? sha256(getClientIp(opts.request)) : null

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      tokenVersion: user.tokenVersion,
      sessionFamilyId: familyId,
    }),
    signRefreshToken({
      userId: user.id,
      jti,
      familyId,
      tokenVersion: user.tokenVersion,
    }),
  ])

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000)
  const created = await db.refreshTokens.create({
    jti,
    familyId,
    userId: user.id,
    expiresAt,
    clientType,
    deviceName,
    userAgent,
    ipHash,
  })

  return {
    accessToken,
    refreshToken,
    familyId,
    jti,
    sessionId: created.id,
    clientType,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  }
}

export function extractAccessToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization")
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }

  return request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null
}

export function extractRefreshToken(
  request: NextRequest,
  bodyRefreshToken?: string
): string | null {
  if (bodyRefreshToken && bodyRefreshToken.trim()) {
    return bodyRefreshToken.trim()
  }
  const headerToken = request.headers.get("x-refresh-token")?.trim()
  if (headerToken) return headerToken
  return request.cookies.get(REFRESH_TOKEN_COOKIE)?.value ?? null
}

export async function authenticateRequest(
  request: NextRequest
): Promise<{ user: StoredUser; accessToken: string } | null> {
  const token = extractAccessToken(request)
  if (!token) return null

  const payload = await verifyAccessToken(token)
  if (!payload) return null

  const user = await db.users.findById(payload.sub)
  if (!user || !user.isActive) return null

  // Enforce instantaneous revocation via tokenVersion
  if (payload.tv !== user.tokenVersion) return null

  // Rotation retains the family; revoking the device invalidates its access tokens too.
  if (
    payload.sid &&
    !(await db.refreshTokens.hasActiveFamily(user.id, payload.sid))
  ) {
    return null
  }

  return { user, accessToken: token }
}

export type AuthGuardResult =
  | { ok: true; user: StoredUser; accessToken: string }
  | { ok: false; response: NextResponse<ApiErrorResponse> }

/**
 * Authenticates the request or returns a standardized 401 UNAUTHORIZED response.
 */
export async function requireAuth(
  request: NextRequest
): Promise<AuthGuardResult> {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return {
      ok: false,
      response: apiError("Authentication required.", 401, "UNAUTHORIZED"),
    }
  }
  return { ok: true, ...auth }
}

/**
 * Enforces authentication + role authorization ("admin" or "staff") with
 * automatic CRITICAL audit logging on forbidden access attempts.
 */
export async function requireRole(
  request: NextRequest,
  options: {
    roles: "admin" | "staff"
    endpoint?: string
    message?: string
  }
): Promise<AuthGuardResult> {
  const auth = await requireAuth(request)
  if (!auth.ok) return auth

  const allowed =
    options.roles === "admin"
      ? isAdminRole(auth.user.role)
      : isStaffRole(auth.user.role)

  if (!allowed) {
    await recordAuditEvent({
      request,
      action: "AUTH_FORBIDDEN_ACCESS",
      severity: "CRITICAL",
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      metadata: {
        endpoint: options.endpoint ?? request.nextUrl.pathname,
        method: request.method,
      },
    })
    return {
      ok: false,
      response: apiError(
        options.message ??
          (options.roles === "admin"
            ? "Admin privileges required."
            : "Staff privileges required."),
        403,
        "FORBIDDEN"
      ),
    }
  }

  return auth
}

/**
 * Only exposes dev OTP / reset hints in automated tests or when explicitly
 * opted in during local development (never in production or staging).
 */
export function shouldExposeDevAuthHints(): boolean {
  return (
    process.env.VITEST === "true" ||
    process.env.NODE_ENV === "test" ||
    (process.env.NODE_ENV === "development" &&
      process.env.ENABLE_DEV_AUTH_HINTS === "true")
  )
}
