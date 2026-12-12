import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { CommunityClient } from "@/components/platform/community-client"

export default async function CommunityPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <CommunityClient
        currentUserId={session.user.id}
        currentUserName={session.user.name || session.user.email}
      />
    </WorkspaceShell>
  )
}
