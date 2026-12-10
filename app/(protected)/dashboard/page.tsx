import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1">
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
          Welcome back, {session.user.name || "Aspirant"}!
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          Central Live Model Tests, FSRS Spaced Repetition, Fix-It Drills, and
          Confusion Radar — powered by Next.js REST API + Prisma MySQL.
        </p>
      </div>
      <DashboardHubClient />
    </WorkspaceShell>
  )
}
