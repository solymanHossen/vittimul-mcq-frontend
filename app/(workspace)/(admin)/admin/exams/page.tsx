import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Exams · Admin" }

export default async function AdminExamsPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="exams"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
