"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight, Lock, Mail, User } from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { registerSchema, type RegisterInput } from "@/lib/validators"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_TITLE_ACCENT_CLASS,
  AUTH_TITLE_ACCENT_STYLE,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
  PasswordVisibilityToggle,
} from "@/components/auth/auth-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"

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
    <Card className="w-full gap-5 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-1.5 p-0 text-center">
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
        <CardDescription className="text-base leading-relaxed text-muted-foreground sm:text-lg">
          Topic-wise practice, model tests, and smart revision.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <CardContent className="p-0">
          <FieldGroup className="gap-4">
            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <Field
              data-invalid={Boolean(errors.name) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel
                htmlFor="name"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                Full name
              </FieldLabel>
              <AuthInput
                id="name"
                placeholder="Your full name"
                autoComplete="name"
                disabled={isSubmitting}
                icon={<User aria-hidden="true" />}
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              <FieldError errors={[errors.name]} className="pl-1" />
            </Field>

            <Field
              data-invalid={Boolean(errors.email) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel
                htmlFor="email"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                Email address
              </FieldLabel>
              <AuthInput
                id="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                disabled={isSubmitting}
                icon={<Mail aria-hidden="true" />}
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              <FieldError errors={[errors.email]} className="pl-1" />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                data-invalid={Boolean(errors.password) || undefined}
                data-disabled={isSubmitting || undefined}
              >
                <FieldLabel
                  htmlFor="password"
                  className="pl-1 text-[15px] font-bold sm:text-base"
                >
                  Password
                </FieldLabel>
                <AuthInput
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  icon={<Lock aria-hidden="true" />}
                  endAdornment={
                    <PasswordVisibilityToggle
                      visible={showPassword}
                      onToggle={() => setShowPassword((prev) => !prev)}
                    />
                  }
                  aria-invalid={Boolean(errors.password)}
                  {...register("password")}
                />
                <FieldError errors={[errors.password]} className="pl-1" />
              </Field>

              <Field
                data-invalid={Boolean(errors.confirmPassword) || undefined}
                data-disabled={isSubmitting || undefined}
              >
                <FieldLabel
                  htmlFor="confirmPassword"
                  className="pl-1 text-[15px] font-bold sm:text-base"
                >
                  Confirm password
                </FieldLabel>
                <AuthInput
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  icon={<Lock aria-hidden="true" />}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  {...register("confirmPassword")}
                />
                <FieldError
                  errors={[errors.confirmPassword]}
                  className="pl-1"
                />
              </Field>
            </div>
          </FieldGroup>
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-3.5 border-0 bg-transparent p-0">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting && <Spinner data-icon="inline-start" />}
            {isSubmitting ? "Creating account..." : "Create account"}
            {!isSubmitting && <ArrowRight data-icon="inline-end" />}
          </Button>

          <p className="text-center text-[15px] text-muted-foreground sm:text-base">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-bold text-primary underline underline-offset-4 hover:text-primary/85"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
