import { Suspense } from "react"
import { LoginForm } from "@/components/auth/login-form"
import { AuthLoading } from "@/components/auth/auth-loading"

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <LoginForm />
    </Suspense>
  )
}
