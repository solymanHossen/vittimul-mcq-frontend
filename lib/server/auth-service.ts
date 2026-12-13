import "server-only"
import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { db, type StoredUser } from "./db"
import {
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
} from "./jwt"
import { ACCESS_TOKEN_COOKIE } from "./cookies"

export async function issueTokenPair(
  user: StoredUser,
  existingFamilyId?: string
): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
  const jti = randomUUID()
  const familyId = existingFamilyId ?? randomUUID()

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      tokenVersion: user.tokenVersion,
    }),
    signRefreshToken({
      userId: user.id,
      jti,
      familyId,
      tokenVersion: user.tokenVersion,
    }),
  ])

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000)
  await db.refreshTokens.create({
    jti,
    familyId,
    userId: user.id,
    expiresAt,
  })

  return { accessToken, refreshToken, familyId }
}

export function extractAccessToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization")
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }

  return request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null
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

  return { user, accessToken: token }
}
