import type { Metadata } from "next"
import { Suspense } from "react"
import { requireServerSession } from "@/auth"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

async function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const session = await requireServerSession()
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
