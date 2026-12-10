import { NextResponse } from "next/server"
import type { ZodError } from "zod"
import type { ApiErrorResponse, ApiSuccessResponse } from "@/types/auth"

export function apiSuccess<T>(
  data: T,
  message = "Success",
  status = 200
): NextResponse<ApiSuccessResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      message,
      data,
    },
    { status }
  )
}

export function apiError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  errors?: Record<string, string[]>,
  headers?: HeadersInit
): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      message,
      code,
      ...(errors ? { errors } : {}),
    },
    { status, headers }
  )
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
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const data = await request.json()
    return { ok: true, data }
  } catch {
    return { ok: false }
  }
}
