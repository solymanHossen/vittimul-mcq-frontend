import type { Metadata } from "next"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Admin Overview" }

const LEGACY_TAB_ROUTES: Record<string, string> = {
  questions: "/admin/questions",
  exams: "/admin/exams",
  archive: "/admin/archive",
  "question-bank": "/admin/question-bank",
  categories: "/admin/categories",
  curriculum: "/admin/curriculum",
  users: "/admin/users",
  billing: "/admin/billing",
  reports: "/admin/reports",
  audit: "/admin/audit",
}

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const query = await searchParams
  const legacyTab =
    typeof query.tab === "string" ? query.tab.trim().toLowerCase() : ""
  if (legacyTab && LEGACY_TAB_ROUTES[legacyTab]) {
    redirect(LEGACY_TAB_ROUTES[legacyTab]!)
  }

  return (
    <AdminStudioClient
      initialTab="overview"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
