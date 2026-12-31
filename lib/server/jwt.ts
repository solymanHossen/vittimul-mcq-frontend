import "server-only"
import { SignJWT, jwtVerify, type JWTPayload } from "jose"
import { env } from "@/lib/env"
import type { UserRole } from "@/types/auth"
import {
  getAccessSecret,
  JWT_AUDIENCE,
  JWT_ISSUER,
  verifyAccessToken,
  type AccessTokenPayload,
} from "./jwt-verify"

export { verifyAccessToken, type AccessTokenPayload }

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60 // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 days

export interface RefreshTokenPayload extends JWTPayload {
  sub: string
  jti: string
  familyId: string
  tv: number
  type: "refresh"
}

const DEV_ONLY_REFRESH_FALLBACK =
  "vittimul-mcq-dev-refresh-secret-minimum-32-chars-key"

function getRefreshSecret(): Uint8Array {
  const accessSecret =
    env.AUTH_SECRET?.trim() || process.env.AUTH_SECRET?.trim()
  const refreshSecret =
    env.AUTH_REFRESH_SECRET?.trim() || process.env.AUTH_REFRESH_SECRET?.trim()

  if (process.env.NODE_ENV === "production") {
    if (!refreshSecret || refreshSecret.length < 32) {
      throw new Error(
        "FATAL: AUTH_REFRESH_SECRET must be set to a strong 32+ character secret in production."
      )
    }
    if (accessSecret && refreshSecret === accessSecret) {
      throw new Error(
        "FATAL: AUTH_REFRESH_SECRET must be distinct from AUTH_SECRET in production."
      )
    }
    return new TextEncoder().encode(refreshSecret)
  }

  return new TextEncoder().encode(
    refreshSecret && refreshSecret.length >= 32
      ? refreshSecret
      : DEV_ONLY_REFRESH_FALLBACK
  )
}

export async function signAccessToken(payload: {
  userId: string
  email: string
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tokenVersion?: number
  sessionFamilyId?: string
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    isActive: payload.isActive,
    emailVerified: payload.emailVerified,
    tv: payload.tokenVersion ?? 0,
    ...(payload.sessionFamilyId ? { sid: payload.sessionFamilyId } : {}),
    type: "access",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getAccessSecret())
}

export async function signRefreshToken(payload: {
  userId: string
  jti: string
  familyId: string
  tokenVersion?: number
}): Promise<string> {
  return new SignJWT({
    familyId: payload.familyId,
    tv: payload.tokenVersion ?? 0,
    type: "refresh",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setJti(payload.jti)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TOKEN_TTL_SECONDS}s`)
    .sign(getRefreshSecret())
}

export async function verifyRefreshToken(
  token: string
): Promise<RefreshTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "jti", "exp", "iat"],
    })

    if (
      payload.type !== "refresh" ||
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.familyId !== "string" ||
      typeof payload.tv !== "number"
    ) {
      return null
    }

    return payload as RefreshTokenPayload
  } catch {
    return null
  }
}
