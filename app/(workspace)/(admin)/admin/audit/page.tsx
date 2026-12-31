import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { isAdminRole } from "@/auth.config"
import { redirect } from "next/navigation"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Activity Log · Admin" }

export default async function AdminAuditPage() {
  const session = await requireServerSession()
  if (!isAdminRole(session.user.role)) redirect("/admin")
  return (
    <AdminStudioClient
      initialTab="audit"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
