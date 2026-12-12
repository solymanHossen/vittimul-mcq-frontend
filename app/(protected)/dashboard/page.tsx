import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <DashboardHubClient />
    </WorkspaceShell>
  )
}
