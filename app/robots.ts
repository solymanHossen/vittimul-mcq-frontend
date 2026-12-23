import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://vittimul.com"

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/pricing", "/privacy", "/terms", "/refund-policy"],
      disallow: [
        "/api/",
        "/admin/",
        "/reset-password/",
        "/verify-email/",
        "/dashboard/",
        "/exams/",
        "/quest/",
        "/settings/",
        "/profile/",
        "/plans/",
        "/messages/",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
