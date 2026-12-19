"use client"

import { useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validators"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_EYEBROW_CLASS,
  AUTH_TITLE_ACCENT_CLASS,
  AUTH_TITLE_ACCENT_STYLE,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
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
import { Mail, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react"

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
        "এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড বদলের লিংক পাঠানো হয়েছে।"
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
    <Card className="w-full gap-6 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-2.5 p-0 text-left">
        <span className={AUTH_EYEBROW_CLASS}>
          <KeyRound className="size-3.5 shrink-0" aria-hidden="true" />
          <span>অ্যাকাউন্ট পুনরুদ্ধার</span>
        </span>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          অ্যাকাউন্টে{" "}
          <span
            style={AUTH_TITLE_ACCENT_STYLE}
            className={AUTH_TITLE_ACCENT_CLASS}
          >
            ফিরে আসুন
          </span>
        </CardTitle>
        <CardDescription className="text-base leading-[1.75] text-foreground/70 sm:text-lg">
          নিবন্ধিত ইমেইল ঠিকানাটি লিখুন। আমরা সেখানে পাসওয়ার্ড বদলের লিংক পাঠাব।
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <CardContent className="flex flex-col gap-5 p-0">
          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          {successMessage && (
            <Alert className="border-border bg-success-subtle text-success">
              <CheckCircle2 className="size-4" />
              <AlertDescription className="flex flex-col gap-1 text-sm font-bold">
                <p>{successMessage}</p>
                {devResetUrl && (
                  <p>
                    <Link
                      href={devResetUrl}
                      className="underline underline-offset-4"
                    >
                      পাসওয়ার্ড বদলের লিংক খুলুন
                    </Link>
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <Label
              htmlFor="email"
              className="pl-1 text-[15px] font-bold sm:text-base"
            >
              নিবন্ধিত ইমেইল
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
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent p-0">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting ? "লিংক পাঠানো হচ্ছে..." : "রিসেট লিংক পাঠান"}
          </Button>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground sm:text-base"
          >
            <ArrowLeft className="size-4" />
            লগ ইন পাতায় ফিরে যান
          </Link>
        </CardFooter>
      </form>
    </Card>
  )
}
