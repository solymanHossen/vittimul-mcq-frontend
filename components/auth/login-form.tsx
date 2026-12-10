"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import { loginSchema, type LoginInput } from "@/lib/validators"
import { sanitizeCallbackUrl } from "@/lib/security"
import { useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Eye, EyeOff, Lock, Mail, ArrowRight, CheckCircle2 } from "lucide-react"

interface LoginResponse {
  user: SafeUser
  accessToken: string
}

export function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { setUser } = useAuth()
  const [serverError, setServerError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const isRegistered = params.get("registered") === "true"
  const isVerified = params.get("verified") === "true"
  const isReset = params.get("reset") === "true"
  const prefilledEmail = params.get("email") ?? ""
  const callbackUrl = sanitizeCallbackUrl(
    params.get("callbackUrl"),
    "/dashboard"
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: prefilledEmail,
      password: "",
    },
  })

  const onSubmit = async (values: LoginInput) => {
    setServerError("")
    try {
      const { data } = await api.post<LoginResponse>("/auth/login", values)
      setUser(data.user)
      router.push(callbackUrl)
      router.refresh()
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to sign in right now. Please try again.")
      }
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          Sign in to your account
        </CardTitle>
        <CardDescription>
          Enter your email and password to continue.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <CardContent className="space-y-5">
          {isRegistered && (
            <Alert className="border-border bg-secondary text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-sm font-medium">
                Account created successfully! You can now log in.
              </AlertDescription>
            </Alert>
          )}

          {isVerified && (
            <Alert className="border-border bg-secondary text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-sm font-medium">
                Email verified successfully! Sign in to access your dashboard.
              </AlertDescription>
            </Alert>
          )}

          {isReset && (
            <Alert className="border-border bg-secondary text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-sm font-medium">
                Password reset successfully! Please sign in with your new
                password.
              </AlertDescription>
            </Alert>
          )}

          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-medium">
              Email Address
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="aspirant@example.com"
                autoComplete="email"
                className="pl-10"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
            </div>
            {errors.email && (
              <p className="text-xs text-destructive" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-sm font-medium">
                Password
              </Label>
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                autoComplete="current-password"
                className="pr-10 pl-10"
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive" role="alert">
                {errors.password.message}
              </p>
            )}
          </div>
        </CardContent>

        <CardFooter className="flex-col gap-4 pt-6">
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Signing in..." : "Sign In"}
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account yet?{" "}
            <Link
              href="/register"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Register now
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
