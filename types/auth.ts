export type UserRole =
  | "USER"
  | "STUDENT"
  | "TEACHER"
  | "INSTRUCTOR"
  | "MODERATOR"
  | "ADMIN"
  | "SUPER_ADMIN"

export type SessionClientType = "WEB" | "MOBILE"

export interface SafeUser {
  id: string
  email: string
  phone?: string | null
  phoneVerified?: boolean
  phoneVerifiedAt?: string | null
  hasPassword?: boolean
  onboardingCompleted?: boolean
  isSyntheticEmail?: boolean
  targetTrack?: string
  categoryId?: string | null
  studentCode?: string | null
  referralCode?: string | null
  name: string | null
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export interface ActiveSessionInfo {
  id: string
  familyId: string
  clientType: SessionClientType
  deviceName: string
  userAgent: string | null
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string
  isCurrent: boolean
}

export interface AuthSession {
  user: SafeUser
  accessToken: string
  refreshToken?: string
  expiresIn?: number
  isNewUser?: boolean
  requiresOnboarding?: boolean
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
