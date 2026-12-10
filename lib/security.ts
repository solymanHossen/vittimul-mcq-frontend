/**
 * Prevents Open Redirect vulnerabilities (e.g. `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:...`).
 * Only allows safe same-origin relative paths and blocks redirect loops back to auth pages.
 */
export function sanitizeCallbackUrl(
  raw: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!raw || typeof raw !== "string") return fallback

  const trimmed = raw.trim()
  if (!trimmed.startsWith("/")) return fallback
  // Block protocol-relative URLs (//evil.com) and backslash tricks (/\evil.com)
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback
  // Block control characters / CR / LF header injection
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback

  try {
    const parsed = new URL(trimmed, "http://localhost")
    if (parsed.origin !== "http://localhost") return fallback
    // Prevent redirect loops back to auth routes
    const authPrefixes = [
      "/login",
      "/register",
      "/forgot-password",
      "/reset-password",
      "/verify-email",
    ]
    if (
      authPrefixes.some(
        (prefix) =>
          parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
      )
    ) {
      return fallback
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}
