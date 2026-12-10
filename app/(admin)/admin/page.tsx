import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export default async function AdminPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Admin
        </h1>
        <p className="text-base text-muted-foreground">
          Manage questions, review student reports, and inspect security logs.
        </p>
      </div>
      <AdminStudioClient />
    </WorkspaceShell>
  )
}
