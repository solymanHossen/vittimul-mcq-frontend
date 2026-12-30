import type { Metadata } from "next"
import { RegisterForm } from "@/components/auth/register-form"

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Create your free Vittimul MCQ account for BCS, Bank, NTRCA, and Primary exam preparation.",
}

export default function RegisterPage() {
  const smsProvider = (process.env.SMS_PROVIDER ?? "").trim().toLowerCase()
  const smsEnabled =
    (smsProvider.length > 0 && smsProvider !== "mock") ||
    process.env.ALLOW_MOCK_SMS === "true" ||
    process.env.NODE_ENV !== "production"

  return <RegisterForm smsEnabled={smsEnabled} />
}
