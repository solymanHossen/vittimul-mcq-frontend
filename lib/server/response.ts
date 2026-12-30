import "server-only"
import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import type { ZodError, ZodType } from "zod"
import type { ApiErrorResponse, ApiSuccessResponse } from "@/types/auth"

const MAX_JSON_BYTES = 64 * 1024 // 64 KB cap for auth/API payloads

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Permitted-Cross-Domain-Policies": "none",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
}

function withSecurityHeaders<T>(
  response: NextResponse<T>,
  extraHeaders?: HeadersInit
): NextResponse<T> {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(key)) {
      response.headers.set(key, value)
    }
  }
  if (!response.headers.has("X-Request-Id")) {
    response.headers.set("X-Request-Id", randomUUID())
  }
  if (extraHeaders) {
    const normalized = new Headers(extraHeaders)
    normalized.forEach((value, key) => {
      response.headers.set(key, value)
    })
  }
  return response
}

function normalizeBigInt<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) =>
      typeof v === "bigint" ? v.toString() : v
    )
  ) as T
}

export function apiSuccess<T>(
  data: T,
  message = "Success",
  status = 200,
  headers?: HeadersInit
): NextResponse<ApiSuccessResponse<T>> {
  const response = NextResponse.json(
    {
      success: true as const,
      message,
      data: normalizeBigInt(data),
    },
    { status }
  )
  return withSecurityHeaders(response, headers)
}

export function apiError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  errors?: Record<string, string[]>,
  headers?: HeadersInit
): NextResponse<ApiErrorResponse> {
  const response = NextResponse.json(
    {
      success: false as const,
      message,
      code,
      ...(errors ? { errors } : {}),
    },
    { status }
  )
  return withSecurityHeaders(response, headers)
}

export function apiValidationError(
  zodError: ZodError,
  message = "Validation failed"
): NextResponse<ApiErrorResponse> {
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of zodError.issues) {
    const field = issue.path.length > 0 ? issue.path.join(".") : "_root"
    if (!fieldErrors[field]) {
      fieldErrors[field] = []
    }
    fieldErrors[field].push(issue.message)
  }

  const firstMessage = zodError.issues[0]?.message ?? message
  return apiError(firstMessage, 400, "VALIDATION_ERROR", fieldErrors)
}

export async function parseJsonBody(
  request: Request
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | {
      ok: false
      reason: "PAYLOAD_TOO_LARGE" | "INVALID_JSON" | "UNSUPPORTED_MEDIA_TYPE"
    }
> {
  const contentType = request.headers.get("content-type")
  if (
    contentType &&
    !contentType.toLowerCase().includes("application/json")
  ) {
    return { ok: false, reason: "UNSUPPORTED_MEDIA_TYPE" }
  }

  try {
    const text = await request.text()
    if (Buffer.byteLength(text, "utf8") > MAX_JSON_BYTES) {
      return { ok: false, reason: "PAYLOAD_TOO_LARGE" }
    }
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, reason: "INVALID_JSON" }
    }
    return { ok: true, data: parsed as Record<string, unknown> }
  } catch {
    return { ok: false, reason: "INVALID_JSON" }
  }
}

/**
 * Parses and validates a JSON request body against a Zod schema, returning a
 * ready-to-send error response on oversized, malformed, or invalid payloads.
 */
export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<
  | { ok: true; data: T }
  | { ok: false; response: NextResponse<ApiErrorResponse> }
> {
  const body = await parseJsonBody(request)
  if (!body.ok) {
    if (body.reason === "UNSUPPORTED_MEDIA_TYPE") {
      return {
        ok: false,
        response: apiError(
          "Content-Type must be application/json.",
          415,
          "UNSUPPORTED_MEDIA_TYPE"
        ),
      }
    }
    return {
      ok: false,
      response:
        body.reason === "PAYLOAD_TOO_LARGE"
          ? apiError("Request payload is too large.", 413, "PAYLOAD_TOO_LARGE")
          : apiError("Invalid JSON request body.", 400, "INVALID_JSON"),
    }
  }

  const parsed = schema.safeParse(body.data)
  if (!parsed.success) {
    return { ok: false, response: apiValidationError(parsed.error) }
  }

  return { ok: true, data: parsed.data }
}

/**
 * Parses an optional JSON request body while enforcing the same 64 KB cap.
 * Empty bodies resolve to `{ ok: true, data: {} }`.
 */
export async function parseOptionalJsonBody(
  request: Request
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse<ApiErrorResponse> }
> {
  try {
    const text = await request.text()
    if (!text.trim()) {
      return { ok: true, data: {} }
    }
    if (Buffer.byteLength(text, "utf8") > MAX_JSON_BYTES) {
      return {
        ok: false,
        response: apiError(
          "Request payload is too large.",
          413,
          "PAYLOAD_TOO_LARGE"
        ),
      }
    }
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: apiError("Invalid JSON request body.", 400, "INVALID_JSON"),
      }
    }
    return { ok: true, data: parsed as Record<string, unknown> }
  } catch {
    return {
      ok: false,
      response: apiError("Invalid JSON request body.", 400, "INVALID_JSON"),
    }
  }
}
