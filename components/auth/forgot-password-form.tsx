"use client"

import { useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react"
import api, { ApiError } from "@/lib/api"
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validators"
import { Button } from "@/components/ui/button"
import {
  AUTH_BUTTON_CLASS,
  AUTH_CARD_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_DIVIDER_CLASS,
  AUTH_FOOTER_LINK_CLASS,
  AUTH_ICON_BADGE_CLASS,
  AUTH_INFO_BANNER_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_SUCCESS_BANNER_CLASS,
  AUTH_TITLE_CLASS,
  AuthInlineInput,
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

interface ForgotPasswordResponse {
  sent: boolean
  devResetToken?: string
  devResetUrl?: string
}

export function ForgotPasswordForm() {
  const [serverError, setServerError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")
  const [devResetUrl, setDevResetUrl] = useState("")

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  })

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError("")
    setSuccessMessage("")
    setDevResetUrl("")
    try {
      const { data } = await api.post<ForgotPasswordResponse>(
        "/auth/forgot-password",
        values
      )
      setSuccessMessage(
        "If an account exists for this email, a password reset link has been sent."
      )
      if (data.devResetUrl) {
        setDevResetUrl(data.devResetUrl)
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to process reset request. Please try again.")
      }
    }
  }

  return (
    <Card className={AUTH_CARD_CLASS}>
      <CardHeader className="flex flex-col items-start gap-3 p-0 text-left sm:gap-3.5">
        <span className={AUTH_ICON_BADGE_CLASS}>
          <KeyRound aria-hidden="true" strokeWidth={1.9} className="size-5" />
        </span>
        <div className="flex flex-col gap-1.5">
          <CardTitle role="heading" aria-level={1} className={AUTH_TITLE_CLASS}>
            Recover your account
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            Enter your registered email address and we will send a password
            reset link.
          </CardDescription>
        </div>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5 sm:gap-6"
      >
        <CardContent className="p-0">
          <FieldGroup className="gap-4 sm:gap-5">
            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            {successMessage && (
              <div className={AUTH_SUCCESS_BANNER_CLASS} role="status">
                <CheckCircle2
                  aria-hidden="true"
                  strokeWidth={1.9}
                  className="size-4 shrink-0"
                />
                <div className="flex flex-col gap-1">
                  <p>{successMessage}</p>
                  {devResetUrl && (
                    <Link
                      href={devResetUrl}
                      className="underline underline-offset-4"
                    >
                      Open password reset link
                    </Link>
                  )}
                </div>
              </div>
            )}

            <Field
              className="gap-2"
              data-invalid={Boolean(errors.email) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel htmlFor="email" className={AUTH_LABEL_CLASS}>
                Registered email
              </FieldLabel>
              <AuthInlineInput
                id="email"
                type="email"
                placeholder="student@vittimul.com"
                autoComplete="email"
                disabled={isSubmitting}
                icon={<Mail />}
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              <FieldError errors={[errors.email]} className="pl-0.5" />
            </Field>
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
            {isSubmitting ? "Sending link..." : "Send Reset Link"}
          </Button>

          <div className={AUTH_INFO_BANNER_CLASS}>
            <ShieldCheck
              aria-hidden="true"
              strokeWidth={1.85}
              className="size-[17px] shrink-0"
            />
            <span>Reset links expire automatically for your security.</span>
          </div>

          <div aria-hidden="true" className={AUTH_DIVIDER_CLASS} />

          <p className="text-center text-[15px] leading-[1.25] font-semibold text-[#475569] sm:text-[15.5px] dark:text-[#a8b8cc]">
            Remembered your password?{" "}
            <Link href="/login" className={AUTH_FOOTER_LINK_CLASS}>
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
