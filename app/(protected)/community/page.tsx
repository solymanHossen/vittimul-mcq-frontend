import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { CommunityClient } from "@/components/platform/community-client"

export default async function CommunityPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Community
        </h1>
        <p className="text-sm text-muted-foreground">
          Share study notes, bite-sized study reels, and connect with top
          aspirants.
        </p>
      </div>
      <CommunityClient
        currentUserId={session.user.id}
        currentUserName={session.user.name || session.user.email}
      />
    </WorkspaceShell>
  )
}
