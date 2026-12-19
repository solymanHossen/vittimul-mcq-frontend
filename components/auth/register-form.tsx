"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import { registerSchema, type RegisterInput } from "@/lib/validators"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_EYEBROW_CLASS,
  AUTH_TITLE_ACCENT_CLASS,
  AUTH_TITLE_ACCENT_STYLE,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
  PasswordVisibilityToggle,
} from "@/components/auth/auth-input"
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
import { User, Mail, Lock, ArrowRight, GraduationCap } from "lucide-react"

interface RegisterResponse {
  user: SafeUser
  requiresEmailVerification: boolean
  devVerificationOtp?: string
}

export function RegisterForm() {
  const router = useRouter()
  const [serverError, setServerError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  })

  const onSubmit = async (values: RegisterInput) => {
    setServerError("")
    try {
      const { data } = await api.post<RegisterResponse>("/auth/register", {
        name: values.name,
        email: values.email,
        password: values.password,
      })

      const search = new URLSearchParams({ email: data.user.email })
      if (data.devVerificationOtp) {
        try {
          window.sessionStorage.setItem(
            "vittimul:devVerificationOtp",
            data.devVerificationOtp
          )
        } catch {
          // ignore storage restrictions
        }
      }
      router.push(`/verify-email?${search.toString()}`)
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Registration failed. Please try again.")
      }
    }
  }

  return (
    <Card className="w-full gap-6 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-2.5 p-0 text-left">
        <span className={AUTH_EYEBROW_CLASS}>
          <GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Get started for free</span>
        </span>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          Start preparing{" "}
          <span
            style={AUTH_TITLE_ACCENT_STYLE}
            className={AUTH_TITLE_ACCENT_CLASS}
          >
            today
          </span>
        </CardTitle>
        <CardDescription className="text-base leading-[1.75] text-foreground/70 sm:text-lg">
          Topic-wise practice, model tests, and smart revision—all in one place.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <CardContent className="flex flex-col gap-4.5 p-0">
          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <Label
              htmlFor="name"
              className="pl-1 text-[15px] font-bold sm:text-base"
            >
              Full name
            </Label>
            <AuthInput
              id="name"
              placeholder="Your full name"
              autoComplete="name"
              icon={<User />}
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name && (
              <p className="pl-1 text-sm text-destructive" role="alert">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label
              htmlFor="email"
              className="pl-1 text-[15px] font-bold sm:text-base"
            >
              Email address
            </Label>
            <AuthInput
              id="email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              icon={<Mail />}
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            {errors.email && (
              <p className="pl-1 text-sm text-destructive" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="flex flex-col gap-2">
              <Label
                htmlFor="password"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                Password
              </Label>
              <AuthInput
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                icon={<Lock />}
                endAdornment={
                  <PasswordVisibilityToggle
                    visible={showPassword}
                    onToggle={() => setShowPassword((prev) => !prev)}
                  />
                }
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
              {errors.password && (
                <p className="pl-1 text-sm text-destructive" role="alert">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label
                htmlFor="confirmPassword"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                Confirm password
              </Label>
              <AuthInput
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                placeholder="Re-enter your password"
                autoComplete="new-password"
                icon={<Lock />}
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="pl-1 text-sm text-destructive" role="alert">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent p-0">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating account..." : "Create account"}
            {!isSubmitting && <ArrowRight data-icon="inline-end" />}
          </Button>

          <p className="text-center text-[15px] text-muted-foreground sm:text-base">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-bold text-primary underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
