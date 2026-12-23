import type { Metadata } from "next"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Questions · Admin" }

export default async function AdminQuestionsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")
  return (
    <AdminStudioClient
      initialTab="questions"
      pageMode
      currentUserId={session.user.id}
    />
  )
}
