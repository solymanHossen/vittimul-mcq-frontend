import { Suspense } from "react"
import { requireServerSession } from "@/auth"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function AdminGuard({ children }: { children: React.ReactNode }) {
  await requireServerSession({ requireStaff: true })
  return <>{children}</>
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  )
}
