import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ChallengesClient } from "@/components/platform/challenges-client"

export default async function ChallengesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1">
        <h1 className="text-2xl font-black tracking-tight">
          Friend Challenges & Community Mnemonics
        </h1>
        <p className="text-xs text-muted-foreground">
          Compete on identical exam revisions and share high-retention memory
          tricks.
        </p>
      </div>
      <ChallengesClient />
    </WorkspaceShell>
  )
}
