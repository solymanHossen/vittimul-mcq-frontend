import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Curriculum · Admin" }

export default async function AdminCurriculumPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="curriculum"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
