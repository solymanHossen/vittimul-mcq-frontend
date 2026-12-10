import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ChallengesClient } from "@/components/platform/challenges-client"

export default async function ChallengesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Battle Arena
        </h1>
        <p className="text-sm text-muted-foreground">
          Challenge your peers in 1v1 matchmaking, host private exam rooms, and
          explore community mnemonics.
        </p>
      </div>
      <ChallengesClient
        currentUserName={session.user.name || session.user.email}
      />
    </WorkspaceShell>
  )
}
