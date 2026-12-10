import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { LeaderboardClient } from "@/components/platform/leaderboard-client"

export default async function LeaderboardPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Leaderboard
        </h1>
        <p className="text-sm text-muted-foreground">
          Track top performers globally and across BCS, DU Science, Medical, and
          Bank tracks.
        </p>
      </div>
      <LeaderboardClient />
    </WorkspaceShell>
  )
}
