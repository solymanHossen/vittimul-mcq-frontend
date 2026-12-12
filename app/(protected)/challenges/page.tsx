import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ChallengesClient } from "@/components/platform/challenges-client"

export default async function ChallengesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <ChallengesClient
        currentUserName={session.user.name || session.user.email}
      />
    </WorkspaceShell>
  )
}
