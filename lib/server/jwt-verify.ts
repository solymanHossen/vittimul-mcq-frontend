import "server-only"
import { jwtVerify, type JWTPayload } from "jose"
import { env } from "@/lib/env"
import type { UserRole } from "@/types/auth"

export const JWT_ISSUER = "vittimul-mcq"
export const JWT_AUDIENCE = "vittimul-mcq-users"

const DEV_ONLY_ACCESS_FALLBACK =
  "vittimul-mcq-dev-access-secret-minimum-32-chars-key"

export interface AccessTokenPayload extends JWTPayload {
  sub: string
  email: string
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tv: number
  sid?: string
  type: "access"
}

export function getAccessSecret(): Uint8Array {
  const secret = env.AUTH_SECRET?.trim() || process.env.AUTH_SECRET?.trim()
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error(
        "FATAL: AUTH_SECRET must be set to a strong 32+ character secret in production."
      )
    }
    return new TextEncoder().encode(secret)
  }

  return new TextEncoder().encode(
    secret && secret.length >= 32 ? secret : DEV_ONLY_ACCESS_FALLBACK
  )
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp", "iat"],
    })

    if (
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.tv !== "number" ||
      (payload.sid !== undefined && typeof payload.sid !== "string")
    ) {
      return null
    }

    return payload as AccessTokenPayload
  } catch {
    return null
  }
}
