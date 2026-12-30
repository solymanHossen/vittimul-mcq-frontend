import type { Metadata } from "next"
import { Suspense } from "react"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"
import { AuthLoading } from "@/components/auth/auth-loading"

export const metadata: Metadata = {
  title: "Verify Email",
  description: "Enter your 6-digit OTP to verify your Vittimul MCQ account.",
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <VerifyEmailForm />
    </Suspense>
  )
}
