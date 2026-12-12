import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"

export default async function PracticePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <FsrsDeckClient />
    </WorkspaceShell>
  )
}
