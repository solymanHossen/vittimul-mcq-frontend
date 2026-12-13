import { Suspense } from "react"
import { cookies } from "next/headers"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { ACCESS_TOKEN_COOKIE } from "@/lib/server/cookies"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

async function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) {
    const cookieStore = await cookies()
    if (cookieStore.get(ACCESS_TOKEN_COOKIE)?.value) {
      redirect("/api/v1/auth/clear-session?next=/login")
    }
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
