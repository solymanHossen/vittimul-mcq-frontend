"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validators"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_EYEBROW_CLASS,
  AUTH_LABEL_CLASS,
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

interface ResetPasswordFormProps {
  token: string
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token,
      password: "",
      confirmPassword: "",
    },
  })

  useEffect(() => {
    setValue("token", token)
  }, [token, setValue])

  if (!token) {
    return (
      <Card className="w-full gap-5 rounded-none border-0 bg-transparent p-0 text-left shadow-none">
        <CardHeader className="gap-2 p-0">
          <CardTitle
            role="heading"
            aria-level={1}
            style={AUTH_TITLE_BASE_STYLE}
            className={AUTH_TITLE_CLASS}
          >
            This link is no longer valid
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            This password reset link is invalid or has expired. Please request a
            new link.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-start border-0 bg-transparent p-0">
          <Button asChild size="lg" className={AUTH_BUTTON_CLASS}>
            <Link href="/forgot-password">Request a new link</Link>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError("")
    try {
      await api.post("/auth/reset-password", {
        token: values.token,
        password: values.password,
      })
      router.push("/login?reset=true")
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Password reset failed or the link has expired.")
      }
    }
  }

  return (
    <Card className="w-full gap-4 rounded-none border-0 bg-transparent p-0 shadow-none sm:gap-5">
      <CardHeader className="flex flex-col gap-1.5 p-0 text-left sm:gap-2">
        <span className={AUTH_EYEBROW_CLASS}>
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Security update</span>
        </span>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          Create a new{" "}
          <span
            style={AUTH_TITLE_ACCENT_STYLE}
            className={AUTH_TITLE_ACCENT_CLASS}
          >
            password
          </span>
        </CardTitle>
        <CardDescription className={AUTH_DESCRIPTION_CLASS}>
          Choose a strong new password to keep your account secure.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-4 sm:gap-5"
      >
        <input type="hidden" {...register("token")} />

        <CardContent className="p-0">
          <FieldGroup className="gap-3.5 sm:gap-4">
            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
              <Field
                data-invalid={Boolean(errors.password) || undefined}
                data-disabled={isSubmitting || undefined}
              >
                <FieldLabel htmlFor="password" className={AUTH_LABEL_CLASS}>
                  New password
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
                  className={AUTH_LABEL_CLASS}
                >
                  Confirm new password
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

        <CardFooter className="flex-col items-stretch gap-3 border-0 bg-transparent p-0">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting && <Spinner data-icon="inline-start" />}
            {isSubmitting ? "Updating password..." : "Save new password"}
          </Button>

          <Link
            href="/login"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground sm:text-[15px]"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Sign In
          </Link>
        </CardFooter>
      </form>
    </Card>
  )
}
