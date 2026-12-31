export const authConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
} as const

/** Routes reserved for guests (unauthenticated users). Authenticated users are redirected to /dashboard. */
export const authRoutes = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
] as const

/** Routes requiring authentication. */
export const protectedRoutes = [
  "/dashboard",
  "/quest",
  "/study-materials",
  "/exams",
  "/archive",
  "/quick-practice",
  "/question-bank",
  "/practice",
  "/favorites",
  "/challenges",
  "/ai-tutor",
  "/community",
  "/messages",
  "/notifications",
  "/leaderboard",
  "/analytics",
  "/plans",
  "/profile",
  "/settings",
] as const

export function isAuthRoute(pathname: string): boolean {
  return authRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
}

export function isProtectedRoute(pathname: string): boolean {
  return (
    protectedRoutes.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    ) || pathname.startsWith("/admin")
  )
}

export function isAdminRole(role?: string | null): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

export function isStaffRole(role?: string | null): boolean {
  return (
    isAdminRole(role) ||
    role === "TEACHER" ||
    role === "INSTRUCTOR" ||
    role === "MODERATOR"
  )
}

export function getDefaultWorkspaceRoute(role?: string | null): string {
  return isStaffRole(role) ? "/admin" : "/dashboard"
}

export function isAdminRoute(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/")
}
