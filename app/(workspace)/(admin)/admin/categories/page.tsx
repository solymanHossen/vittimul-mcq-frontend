import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Categories · Admin" }

export default async function AdminCategoriesPage() {
  const session = await requireServerSession()
  return (
    <AdminStudioClient
      initialTab="categories"
      pageMode
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  )
}
