import { jwtVerify, type JWTPayload } from "jose"
import { env } from "@/lib/env"
import type { UserRole } from "@/types/auth"

export const JWT_ISSUER = "vittimul-mcq"
export const JWT_AUDIENCE = "vittimul-mcq-users"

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

export function getAccessSecret(): Uint8Array {
  const secret =
    env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    "vittimul-mcq-dev-access-secret-minimum-32-chars-key"
  return new TextEncoder().encode(secret)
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
      typeof payload.tv !== "number"
    ) {
      return null
    }

    return payload as AccessTokenPayload
  } catch {
    return null
  }
}
