import { Suspense } from "react"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"
import { AuthLoading } from "@/components/auth/auth-loading"

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <VerifyEmailForm />
    </Suspense>
  )
}
