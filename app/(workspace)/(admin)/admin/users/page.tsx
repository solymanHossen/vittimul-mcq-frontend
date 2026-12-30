import type { Metadata } from "next"
import { auth } from "@/auth"
import { isAdminRole } from "@/auth.config"
import { redirect } from "next/navigation"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "People · Admin" }

export default async function AdminUsersPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")
  if (!isAdminRole(session.user.role)) redirect("/admin")
  return (
    <AdminStudioClient
      initialTab="users"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
