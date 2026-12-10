import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"

export default async function PracticePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="mx-auto max-w-3xl space-y-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Review Deck
        </h1>
        <p className="text-base text-muted-foreground">
          Review your due questions and rate how easily you recalled each answer.
        </p>
      </div>
      <FsrsDeckClient />
    </WorkspaceShell>
  )
}
