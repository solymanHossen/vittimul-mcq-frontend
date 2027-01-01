"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRound, Lock, ShieldCheck } from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validators"
import { Button } from "@/components/ui/button"
import {
  AUTH_BUTTON_CLASS,
  AUTH_CARD_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_DIVIDER_CLASS,
  AUTH_FOOTER_LINK_CLASS,
  AUTH_ICON_BADGE_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_TITLE_CLASS,
  AuthInlineInput,
  AuthShowHidePill,
  PasswordPolicyPills,
  PasswordStrengthMeter,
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
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token,
      password: "",
      confirmPassword: "",
    },
  })

  const watchedPassword = useWatch({ control, name: "password" }) ?? ""

  useEffect(() => {
    setValue("token", token)
  }, [token, setValue])

  if (!token) {
    return (
      <Card className={AUTH_CARD_CLASS}>
        <CardHeader className="flex flex-col items-start gap-3 p-0 text-left sm:gap-3.5">
          <span className={AUTH_ICON_BADGE_CLASS}>
            <KeyRound aria-hidden="true" strokeWidth={1.9} className="size-5" />
          </span>
          <div className="flex flex-col gap-1.5">
            <CardTitle
              role="heading"
              aria-level={1}
              className={AUTH_TITLE_CLASS}
            >
              This link is no longer valid
            </CardTitle>
            <CardDescription className={AUTH_DESCRIPTION_CLASS}>
              This password reset link is invalid or has expired. Please request
              a new link.
            </CardDescription>
          </div>
        </CardHeader>
        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent px-0 pt-0 pb-6 sm:gap-5 sm:pb-10">
          <Button asChild size="lg" className={AUTH_BUTTON_CLASS}>
            <Link href="/forgot-password">Request a new link</Link>
          </Button>
          <div aria-hidden="true" className={AUTH_DIVIDER_CLASS} />
          <p className="text-center text-[15px] leading-[1.25] font-semibold text-[#475569] sm:text-[15.5px] dark:text-[#a8b8cc]">
            Remembered your password?{" "}
            <Link href="/login" className={AUTH_FOOTER_LINK_CLASS}>
              Sign in
            </Link>
          </p>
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
    <Card className={AUTH_CARD_CLASS}>
      <CardHeader className="flex flex-col items-start gap-3 p-0 text-left sm:gap-3.5">
        <span className={AUTH_ICON_BADGE_CLASS}>
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={1.9}
            className="size-5"
          />
        </span>
        <div className="flex flex-col gap-1.5">
          <CardTitle role="heading" aria-level={1} className={AUTH_TITLE_CLASS}>
            Create a new password
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            Choose a strong password for your account.
          </CardDescription>
        </div>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5 sm:gap-6"
      >
        <input type="hidden" {...register("token")} />

        <CardContent className="p-0">
          <FieldGroup className="gap-4">
            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <Field
              className="gap-2"
              data-invalid={Boolean(errors.password) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel htmlFor="password" className={AUTH_LABEL_CLASS}>
                New password
              </FieldLabel>
              <AuthInlineInput
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Min. 8 characters"
                autoComplete="new-password"
                disabled={isSubmitting}
                icon={<Lock />}
                endAdornment={
                  <AuthShowHidePill
                    visible={showPassword}
                    onToggle={() => setShowPassword((prev) => !prev)}
                  />
                }
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
              <FieldError errors={[errors.password]} className="pl-0.5" />
            </Field>

            <Field
              className="gap-2"
              data-invalid={Boolean(errors.confirmPassword) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel
                htmlFor="confirmPassword"
                className={AUTH_LABEL_CLASS}
              >
                Confirm new password
              </FieldLabel>
              <AuthInlineInput
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                placeholder="Re-enter password"
                autoComplete="new-password"
                disabled={isSubmitting}
                icon={<Lock />}
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
              <FieldError
                errors={[errors.confirmPassword]}
                className="pl-0.5"
              />
            </Field>

            <PasswordStrengthMeter password={watchedPassword} />
            <PasswordPolicyPills password={watchedPassword} />
          </FieldGroup>
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent px-0 pt-0 pb-6 sm:gap-5 sm:pb-10">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting && <Spinner data-icon="inline-start" />}
            {isSubmitting ? "Updating password..." : "Save New Password"}
          </Button>

          <div aria-hidden="true" className={AUTH_DIVIDER_CLASS} />

          <p className="text-center text-[15px] leading-[1.25] font-semibold text-[#475569] sm:text-[15.5px] dark:text-[#a8b8cc]">
            Link expired?{" "}
            <Link href="/forgot-password" className={AUTH_FOOTER_LINK_CLASS}>
              Request a new link
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
