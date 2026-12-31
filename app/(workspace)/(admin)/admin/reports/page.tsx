import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Moderation · Admin" }

export default async function AdminReportsPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="reports"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
