import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { RegisterForm } from "@/components/auth/register-form"
import { AuthLoading } from "@/components/auth/auth-loading"

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Create your free Vittimul MCQ account for BCS, Bank, NTRCA, and Primary exam preparation.",
}

export default async function RegisterPage() {
  await connection()
  const smsProvider = (process.env.SMS_PROVIDER ?? "").trim().toLowerCase()
  const smsEnabled =
    (smsProvider.length > 0 && smsProvider !== "mock") ||
    process.env.ALLOW_MOCK_SMS === "true" ||
    process.env.NODE_ENV !== "production"

  return (
    <Suspense fallback={<AuthLoading />}>
      <RegisterForm smsEnabled={smsEnabled} />
    </Suspense>
  )
}
