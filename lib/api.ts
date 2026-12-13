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
}

async function request<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  options?: RequestOptions
): Promise<{ data: T; message?: string }> {
  const url = resolveApiUrl(path)

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  }

  if (options?.token) {
    headers["Authorization"] = `Bearer ${options.token}`
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: options?.cache ?? "no-store",
    credentials: "include",
    signal: options?.signal,
  })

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
