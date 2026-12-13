import { Suspense } from "react"
import { requireServerSession } from "@/auth"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function ProtectedGuard({ children }: { children: React.ReactNode }) {
  await requireServerSession()
  return <>{children}</>
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <ProtectedGuard>{children}</ProtectedGuard>
    </Suspense>
  )
}
