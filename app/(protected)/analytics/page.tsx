import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AnalyticsClient } from "@/components/platform/analytics-client"

export default async function AnalyticsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Analytics
        </h1>
        <p className="text-sm text-muted-foreground">
          Deep breakdown of your daily output, accuracy, guessing penalties, and
          topic mastery.
        </p>
      </div>
      <AnalyticsClient />
    </WorkspaceShell>
  )
}
