import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Questions · Admin" }

export default async function AdminQuestionsPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="questions"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
