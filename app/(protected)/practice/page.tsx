import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"

export default async function PracticePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1">
        <h1 className="text-2xl font-black tracking-tight">
          FSRS Spaced Repetition Deck
        </h1>
        <p className="text-xs text-muted-foreground">
          Review due questions with adaptive memory scheduling and idempotent
          event logging.
        </p>
      </div>
      <FsrsDeckClient />
    </WorkspaceShell>
  )
}
