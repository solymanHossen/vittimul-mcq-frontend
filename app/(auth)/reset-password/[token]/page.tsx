import { ResetPasswordForm } from "@/components/auth/reset-password-form"

interface ResetPasswordTokenPageProps {
  params: Promise<{ token: string }>
}

export default async function ResetPasswordTokenPage({
  params,
}: ResetPasswordTokenPageProps) {
  const { token } = await params
  return <ResetPasswordForm token={token} />
}
