import { Suspense } from "react"
import { LoginForm } from "@/components/auth/login-form"
import { Card } from "@/components/ui/card"

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md animate-pulse p-8">
          <div className="mx-auto mb-3 h-8 w-48 rounded bg-muted" />
          <div className="mx-auto mb-8 h-4 w-64 rounded bg-muted" />
          <div className="mb-6 h-11 w-full rounded-full bg-muted" />
          <div className="space-y-4">
            <div className="h-12 w-full rounded-full bg-muted" />
            <div className="h-12 w-full rounded-full bg-muted" />
          </div>
        </Card>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
