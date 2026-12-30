import type { SafeUser } from "@/types/auth"

export class ApiError extends Error {
  statusCode: number
  code?: string
  errors?: Record<string, string[]>
  response?: {
    data?: unknown
    status: number
  }

  constructor(
    message: string,
    statusCode: number,
    data?: unknown,
    code?: string,
    errors?: Record<string, string[]>
  ) {
    super(message)
    this.name = "ApiError"
    this.statusCode = statusCode
    this.code = code
    this.errors = errors
    this.response = {
      data,
      status: statusCode,
    }
  }
}

const NON_REFRESHABLE_AUTH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/otp/request",
  "/auth/otp/verify",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/verify-email",
  "/auth/resend-verification",
])

let inFlightSessionRefresh: Promise<SafeUser | null> | null = null

/**
 * Single-flight silent refresh mutex shared across all API requests and AuthProvider.
 * Guarantees at most one concurrent POST /api/v1/auth/refresh call per tab so
 * refresh-token rotation never triggers false reuse-detection revocations.
 */
export async function refreshAuthSession(): Promise<SafeUser | null> {
  if (typeof window === "undefined") return null
  if (inFlightSessionRefresh) {
    return inFlightSessionRefresh
  }

  inFlightSessionRefresh = (async () => {
    try {
      const response = await fetch(resolveApiUrl("/auth/refresh"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        cache: "no-store",
        credentials: "include",
      })
      if (!response.ok) return null
      const json = (await response.json().catch(() => null)) as
        | { data?: { user?: SafeUser } }
        | null
      return json?.data?.user ?? null
    } catch {
      return null
    } finally {
      inFlightSessionRefresh = null
    }
  })()

  return inFlightSessionRefresh
}

function resolveApiUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  // Browser calls hit same-origin Next.js REST API routes directly
  if (typeof window !== "undefined") {
    return `/api/v1${cleanPath}`
  }
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3006"
  )
    .trim()
    .replace(/\/+$/, "")
  return `${baseUrl}/api/v1${cleanPath}`
}

function extractErrorDetails(
  data: unknown,
  fallback: string
): { message: string; code?: string; errors?: Record<string, string[]> } {
  if (!data || typeof data !== "object") return { message: fallback }

  const record = data as Record<string, unknown>
  let message = fallback

  if (typeof record.message === "string" && record.message.trim().length > 0) {
    message = record.message
  } else if (Array.isArray(record.message) && record.message.length > 0) {
    message = record.message.filter(Boolean).join(". ")
  } else if (typeof record.error === "string") {
    message = record.error
  }

  const code = typeof record.code === "string" ? record.code : undefined
  const errors =
    record.errors && typeof record.errors === "object"
      ? (record.errors as Record<string, string[]>)
      : undefined

  return { message, code, errors }
}

interface RequestOptions extends RequestInit {
  token?: string
  skipAuthRefresh?: boolean
}

async function request<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  options?: RequestOptions
): Promise<{ data: T; message?: string }> {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  const pathWithoutQuery = cleanPath.split("?")[0] ?? cleanPath
  const url = resolveApiUrl(cleanPath)

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  }

  if (options?.token) {
    headers["Authorization"] = `Bearer ${options.token}`
  }

  const executeFetch = () =>
    fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: options?.cache ?? "no-store",
      credentials: "include",
      signal: options?.signal,
    })

  let response = await executeFetch()

  // Transparently refresh expired 15-minute access cookie and replay once
  if (
    response.status === 401 &&
    typeof window !== "undefined" &&
    !options?.skipAuthRefresh &&
    !options?.token &&
    !NON_REFRESHABLE_AUTH_PATHS.has(pathWithoutQuery)
  ) {
    const refreshedUser = await refreshAuthSession()
    if (refreshedUser && !options?.signal?.aborted) {
      response = await executeFetch()
    }
  }

  const json = await response.json().catch(() => null)

  if (!response.ok) {
    const details = extractErrorDetails(json, `HTTP Error ${response.status}`)
    throw new ApiError(
      details.message,
      response.status,
      json,
      details.code,
      details.errors
    )
  }

  if (json && typeof json === "object" && "data" in json) {
    return {
      data: json.data as T,
      message: typeof json.message === "string" ? json.message : undefined,
    }
  }

  return { data: json as T }
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>("GET", path, undefined, options),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("POST", path, body, options),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("PUT", path, body, options),

  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("PATCH", path, body, options),

  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>("DELETE", path, undefined, options),
}

export default api
