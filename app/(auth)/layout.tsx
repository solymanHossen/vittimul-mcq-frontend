import { Suspense } from "react"
import { AuthShell } from "@/components/auth/auth-shell"
import { AuthLoading } from "@/components/auth/auth-loading"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AuthShell>{children}</AuthShell>
    </Suspense>
  )
}
