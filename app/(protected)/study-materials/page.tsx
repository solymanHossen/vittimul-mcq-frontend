import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { StudyMaterialsClient } from "@/components/platform/study-materials-client"

export default async function StudyMaterialsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Study Materials
        </h1>
        <p className="text-sm text-muted-foreground">
          Browse subjects, prerequisites, video checkpoints, and chapter notes.
        </p>
      </div>
      <StudyMaterialsClient />
    </WorkspaceShell>
  )
}
