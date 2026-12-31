import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { LoginForm } from "@/components/auth/login-form"
import { AuthLoading } from "@/components/auth/auth-loading"

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Vittimul MCQ account to continue preparing.",
}

export default async function LoginPage() {
  await connection()
  const smsProvider = (process.env.SMS_PROVIDER ?? "").trim().toLowerCase()
  const smsEnabled =
    (smsProvider.length > 0 && smsProvider !== "mock") ||
    process.env.ALLOW_MOCK_SMS === "true" ||
    process.env.NODE_ENV !== "production"

  return (
    <Suspense fallback={<AuthLoading />}>
      <LoginForm smsEnabled={smsEnabled} />
    </Suspense>
  )
}
