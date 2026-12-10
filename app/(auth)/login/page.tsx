import { Suspense } from "react"
import { LoginForm } from "@/components/auth/login-form"
import { Card } from "@/components/ui/card"

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md animate-pulse p-6">
          <div className="mx-auto mb-4 h-8 w-40 rounded bg-muted" />
          <div className="mx-auto mb-8 h-4 w-60 rounded bg-muted" />
          <div className="space-y-4">
            <div className="h-10 w-full rounded bg-muted" />
            <div className="h-10 w-full rounded bg-muted" />
            <div className="h-10 w-full rounded bg-muted" />
          </div>
        </Card>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
