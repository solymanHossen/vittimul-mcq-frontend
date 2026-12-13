import { Suspense } from "react"
import { cookies } from "next/headers"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { isStaffRole } from "@/auth.config"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function AdminGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user) {
    const cookieStore = await cookies()
    if (cookieStore.get(ACCESS_TOKEN_COOKIE)?.value) {
      redirect("/api/v1/auth/clear-session?next=/login")
    }
    redirect("/login")
  }

  if (!isStaffRole(session.user.role)) {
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
