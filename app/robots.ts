import type { MetadataRoute } from "next"
import { authRoutes, protectedRoutes } from "@/auth.config"

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://vittimul.com"

  const disallow = Array.from(
    new Set(["/api", "/admin", ...authRoutes, ...protectedRoutes])
  )

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/pricing", "/privacy", "/terms", "/refund-policy"],
      disallow,
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
