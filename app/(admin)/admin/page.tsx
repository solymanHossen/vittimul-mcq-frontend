import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export default async function AdminPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1">
        <h1 className="text-2xl font-black tracking-tight">
          Admin & Content Governance Studio
        </h1>
        <p className="text-xs text-muted-foreground">
          Immutable question publishing, report moderation, and real-time
          security audit logs.
        </p>
      </div>
      <AdminStudioClient />
    </WorkspaceShell>
  )
}
