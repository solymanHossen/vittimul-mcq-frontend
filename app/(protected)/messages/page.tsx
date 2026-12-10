import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { MessagesClient } from "@/components/platform/messages-client"

export default async function MessagesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Discussions / Study Chats
        </h1>
        <p className="text-sm text-muted-foreground">
          Chat with peers, share notes, and solve doubts together.
        </p>
      </div>
      <MessagesClient
        currentUserId={session.user.id}
        currentUserName={session.user.name || session.user.email}
      />
    </WorkspaceShell>
  )
}
