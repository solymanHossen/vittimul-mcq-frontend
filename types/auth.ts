export type UserRole =
  | "USER"
  | "STUDENT"
  | "TEACHER"
  | "INSTRUCTOR"
  | "MODERATOR"
  | "ADMIN"
  | "SUPER_ADMIN"

export interface SafeUser {
  id: string
  email: string
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export interface AuthSession {
  user: SafeUser
  accessToken: string
}

export interface ApiSuccessResponse<T = unknown> {
  success: true
  message: string
  data: T
}

export interface ApiErrorResponse {
  success: false
  message: string
  code: string
  errors?: Record<string, string[]>
}

export type ApiResponse<T = unknown> = ApiSuccessResponse<T> | ApiErrorResponse
