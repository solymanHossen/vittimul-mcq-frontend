import type { Metadata } from "next"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export const metadata: Metadata = { title: "Admin Studio" }

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/login")
  const query = await searchParams
  const tab = typeof query.tab === "string" ? query.tab : "overview"

  return <AdminStudioClient initialTab={tab} currentUserId={session.user.id} />
}
