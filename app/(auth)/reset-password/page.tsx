"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { AuthLoading } from "@/components/auth/auth-loading"

function ResetPasswordQueryContent() {
  const params = useSearchParams()
  const token = params.get("token") ?? ""
  return <ResetPasswordForm token={token} />
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <ResetPasswordQueryContent />
    </Suspense>
  )
}
