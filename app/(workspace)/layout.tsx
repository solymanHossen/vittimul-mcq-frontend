import { Suspense } from "react"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }

  return <WorkspaceShell user={session.user}>{children}</WorkspaceShell>
}

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <WorkspaceGuard>{children}</WorkspaceGuard>
    </Suspense>
  )
}
