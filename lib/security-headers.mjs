export function getAppCsp(isProduction = false) {
  const scriptSrc = isProduction
    ? "script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.youtube.com https://s.ytimg.com"
  const connectSrc = isProduction
    ? "connect-src 'self' https://www.youtube.com https://www.youtube-nocookie.com"
    : "connect-src 'self' https: ws: wss:"

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    connectSrc,
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join("; ")
}

export const APP_CSP = getAppCsp(process.env.NODE_ENV === "production")

/**
 * Single source of truth for application-level HTTP security headers
 * shared between next.config.mjs and proxy.ts.
 */
export function getBaseSecurityHeaders(isProduction = false) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    ...(isProduction
      ? [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ]
      : []),
  ]
}
