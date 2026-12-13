import { Suspense } from "react"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function ProtectedGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session) redirect("/login")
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
