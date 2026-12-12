import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AnalyticsClient } from "@/components/platform/analytics-client"

export default async function AnalyticsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <AnalyticsClient />
    </WorkspaceShell>
  )
}
