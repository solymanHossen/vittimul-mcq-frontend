import { Suspense } from "react"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"
import { Card } from "@/components/ui/card"

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md animate-pulse p-6">
          <div className="mx-auto mb-4 h-10 w-10 rounded-full bg-muted" />
          <div className="mx-auto mb-2 h-6 w-48 rounded bg-muted" />
          <div className="mx-auto h-4 w-64 rounded bg-muted" />
        </Card>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  )
}
