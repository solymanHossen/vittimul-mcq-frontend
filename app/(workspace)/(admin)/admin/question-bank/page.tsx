import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Question Bank · Admin" }

export default async function AdminQuestionBankPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="question-bank"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
