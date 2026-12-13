import { Suspense } from "react"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function AdminGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user) {
    redirect("/login")
  }

  const { role } = session.user
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    redirect("/dashboard")
  }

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
