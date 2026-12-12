import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AiTutorClient } from "@/components/platform/ai-tutor-client"

export default async function AiTutorPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <AiTutorClient />
    </WorkspaceShell>
  )
}
