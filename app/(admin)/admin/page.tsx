import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

export default async function AdminPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Admin Studio
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Manage dynamic exam categories, curriculum, reusable questions,
          hierarchical question banks, live exams, users, reports, and security
          audit trails.
        </p>
      </div>
      <AdminStudioClient />
    </WorkspaceShell>
  )
}
