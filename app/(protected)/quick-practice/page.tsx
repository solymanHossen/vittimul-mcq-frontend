import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { QuickPracticeClient } from "@/components/platform/quick-practice-client"

export default async function QuickPracticePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <QuickPracticeClient />
    </WorkspaceShell>
  )
}
