import { Suspense } from "react"
import { cookies } from "next/headers"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function ProtectedGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session) {
    const cookieStore = await cookies()
    if (cookieStore.get(ACCESS_TOKEN_COOKIE)?.value) {
      redirect("/api/v1/auth/clear-session?next=/login")
    }
    redirect("/login")
  }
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
