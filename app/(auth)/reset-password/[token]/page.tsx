import type { Metadata } from "next"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Set a new password for your Vittimul MCQ account.",
}

interface ResetPasswordTokenPageProps {
  params: Promise<{ token: string }>
}

export default async function ResetPasswordTokenPage({
  params,
}: ResetPasswordTokenPageProps) {
  const { token } = await params
  return <ResetPasswordForm token={token} />
}
