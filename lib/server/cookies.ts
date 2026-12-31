import "server-only"
import type { NextResponse } from "next/server"
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
} from "./jwt"

export const ACCESS_TOKEN_COOKIE = "vittimul_access_token"
export const REFRESH_TOKEN_COOKIE = "vittimul_refresh_token"
export const SESSION_HINT_COOKIE = "vittimul_session_hint"

const isProduction = process.env.NODE_ENV === "production"

export function setAuthCookies(
  response: NextResponse,
  tokens: { accessToken: string; refreshToken: string }
): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  })

  response.cookies.set(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/api/v1/auth",
    maxAge: REFRESH_TOKEN_TTL_SECONDS,
  })

  // Lightweight non-HttpOnly boolean hint so AuthProvider avoids firing guaranteed 401s for guests.
  response.cookies.set(SESSION_HINT_COOKIE, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: REFRESH_TOKEN_TTL_SECONDS,
  })
}

export function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 0,
  })

  response.cookies.set(REFRESH_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/api/v1/auth",
    maxAge: 0,
  })

  // Also clear legacy root-scoped refresh cookies from pre-hardening sessions.
  response.headers.append(
    "Set-Cookie",
    `${REFRESH_TOKEN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${isProduction ? "; Secure" : ""}`
  )

  response.cookies.set(SESSION_HINT_COOKIE, "", {
    httpOnly: false,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 0,
  })
}
