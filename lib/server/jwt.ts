import { SignJWT, jwtVerify, type JWTPayload } from "jose"
import type { UserRole } from "@/types/auth"

const ISSUER = "vittimul-mcq"
const AUDIENCE = "vittimul-mcq-users"

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60 // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 days

export interface AccessTokenPayload extends JWTPayload {
  sub: string
  email: string
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tv: number
  type: "access"
}

export interface RefreshTokenPayload extends JWTPayload {
  sub: string
  jti: string
  familyId: string
  tv: number
  type: "refresh"
}

function getAccessSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    "vittimul-mcq-dev-access-secret-minimum-32-chars-key"
  return new TextEncoder().encode(secret)
}

function getRefreshSecret(): Uint8Array {
  const secret =
    process.env.AUTH_REFRESH_SECRET ??
    process.env.AUTH_SECRET ??
    "vittimul-mcq-dev-refresh-secret-minimum-32-chars-key"
  return new TextEncoder().encode(secret)
}

export async function signAccessToken(payload: {
  userId: string
  email: string
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tokenVersion?: number
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    isActive: payload.isActive,
    emailVerified: payload.emailVerified,
    tv: payload.tokenVersion ?? 0,
    type: "access",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getAccessSecret())
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret(), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp", "iat"],
    })

    if (
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.tv !== "number"
    ) {
      return null
    }

    return payload as AccessTokenPayload
  } catch {
    return null
  }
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
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TOKEN_TTL_SECONDS}s`)
    .sign(getRefreshSecret())
}

export async function verifyRefreshToken(
  token: string
): Promise<RefreshTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret(), {
      issuer: ISSUER,
      audience: AUDIENCE,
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
