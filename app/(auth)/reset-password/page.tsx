"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { Card } from "@/components/ui/card"

function ResetPasswordQueryContent() {
  const params = useSearchParams()
  const token = params.get("token") ?? ""
  return <ResetPasswordForm token={token} />
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md animate-pulse p-6">
          <div className="mx-auto mb-4 h-8 w-40 rounded bg-muted" />
          <div className="space-y-4">
            <div className="h-10 w-full rounded bg-muted" />
            <div className="h-10 w-full rounded bg-muted" />
          </div>
        </Card>
      }
    >
      <ResetPasswordQueryContent />
    </Suspense>
  )
}
