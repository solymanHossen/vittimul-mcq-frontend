import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { LeaderboardClient } from "@/components/platform/leaderboard-client"

export default async function LeaderboardPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <LeaderboardClient />
    </WorkspaceShell>
  )
}
