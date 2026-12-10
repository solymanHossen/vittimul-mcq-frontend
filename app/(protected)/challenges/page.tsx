import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ChallengesClient } from "@/components/platform/challenges-client"

export default async function ChallengesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Challenges
        </h1>
        <p className="text-base text-muted-foreground">
          Join a friend&apos;s room, host a new challenge, or browse shared memory notes.
        </p>
      </div>
      <ChallengesClient />
    </WorkspaceShell>
  )
}
