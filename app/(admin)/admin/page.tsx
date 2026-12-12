import type { Metadata } from "next"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"
import { PageHeader } from "@/components/ui/page-header"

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

  return (
    <WorkspaceShell user={session.user}>
      <PageHeader
        eyebrow="Administration"
        title="A great learning experience starts here."
        description="Create useful content, support your learners, and keep your platform running smoothly."
      />
      <AdminStudioClient initialTab={tab} currentUserId={session.user.id} />
    </WorkspaceShell>
  )
}
