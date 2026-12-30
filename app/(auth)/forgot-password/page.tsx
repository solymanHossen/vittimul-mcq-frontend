import type { Metadata } from "next"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Reset your Vittimul MCQ password using your email address.",
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
