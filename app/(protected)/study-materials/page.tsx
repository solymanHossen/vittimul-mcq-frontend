import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { StudyMaterialsClient } from "@/components/platform/study-materials-client"

export default async function StudyMaterialsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <StudyMaterialsClient />
    </WorkspaceShell>
  )
}
