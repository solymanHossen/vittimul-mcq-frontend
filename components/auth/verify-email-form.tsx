"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import { verifyEmailSchema, type VerifyEmailInput } from "@/lib/validators"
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
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  MailCheck,
} from "lucide-react"

interface ResendResponse {
  sent: boolean
  devVerificationOtp?: string
}

export function VerifyEmailForm() {
  const router = useRouter()
  const params = useSearchParams()
  const initialEmail = params.get("email") ?? ""

  const [serverError, setServerError] = useState("")
  const [infoMessage, setInfoMessage] = useState("")
  const [devOtpHint, setDevOtpHint] = useState(() => {
    if (typeof window === "undefined") return ""
    try {
      const stored = window.sessionStorage.getItem(
        "vittimul:devVerificationOtp"
      )
      if (stored) {
        window.sessionStorage.removeItem("vittimul:devVerificationOtp")
        return stored
      }
    } catch {
      // ignore storage errors
    }
    return ""
  })
  const [resending, setResending] = useState(false)

  const {
    register,
    handleSubmit,
    control,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<VerifyEmailInput>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: {
      email: initialEmail,
      otp: "",
    },
  })

  const onSubmit = async (values: VerifyEmailInput) => {
    setServerError("")
    setInfoMessage("")
    try {
      await api.post("/auth/verify-email", values)
      router.push(
        `/login?verified=true&email=${encodeURIComponent(values.email)}`
      )
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Verification failed. Please try again.")
      }
    }
  }

  const handleResend = async () => {
    const email = getValues("email").trim()
    if (!email) {
      setServerError("Please enter your email address first.")
      return
    }

    setServerError("")
    setInfoMessage("")
    setResending(true)
    try {
      const { data, message } = await api.post<ResendResponse>(
        "/auth/resend-verification",
        { email }
      )
      setInfoMessage(
        message ?? "A new 6-digit verification code has been sent."
      )
      if (data.devVerificationOtp) {
        setDevOtpHint(data.devVerificationOtp)
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Could not resend verification code.")
      }
    } finally {
      setResending(false)
    }
  }

  return (
    <Card className="w-full gap-6 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-2.5 p-0 text-left">
        <span className={AUTH_EYEBROW_CLASS}>
          <MailCheck className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Email Verification</span>
        </span>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          Verify your{" "}
          <span
            style={AUTH_TITLE_ACCENT_STYLE}
            className={AUTH_TITLE_ACCENT_CLASS}
          >
            email
          </span>
        </CardTitle>
        <CardDescription className="text-[15.5px] leading-relaxed text-[#475569] sm:text-[16.5px] dark:text-muted-foreground">
          Enter the 6-digit verification code sent to your email.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <CardContent className="flex flex-col gap-5 p-0">
          {devOtpHint && (
            <Alert className="border-border bg-success-subtle text-success">
              <CheckCircle2 className="size-4" />
              <AlertDescription className="text-sm font-medium">
                Dev Mode OTP:{" "}
                <span className="font-mono font-semibold">{devOtpHint}</span>
              </AlertDescription>
            </Alert>
          )}

          {infoMessage && (
            <Alert className="border-border bg-success-subtle text-success">
              <CheckCircle2 className="size-4" />
              <AlertDescription className="text-sm font-medium">
                {infoMessage}
              </AlertDescription>
            </Alert>
          )}

          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="pl-1 text-sm font-medium">
              Email Address
            </Label>
            <AuthInput
              id="email"
              type="email"
              placeholder="aspirant@example.com"
              autoComplete="email"
              icon={<Mail />}
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            {errors.email && (
              <p className="pl-1 text-xs text-destructive" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="otp" className="pl-1 text-sm font-medium">
              6-Digit Verification Code
            </Label>
            <div className="flex justify-center pt-1">
              <Controller
                name="otp"
                control={control}
                render={({ field }) => (
                  <InputOTP
                    id="otp"
                    maxLength={6}
                    value={field.value}
                    onChange={field.onChange}
                    aria-label="6-digit verification code"
                  >
                    <InputOTPGroup className="gap-2 sm:gap-2.5">
                      {[0, 1, 2, 3, 4, 5].map((index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="h-13 w-11 rounded-2xl border border-transparent bg-[#f4f7fc] text-lg font-semibold text-[#0f172a] transition-all duration-200 first:rounded-l-2xl last:rounded-r-2xl data-[active=true]:border-[#1d6ef0] data-[active=true]:bg-card data-[active=true]:ring-4 data-[active=true]:ring-[#1d6ef0]/14 sm:h-14 sm:w-13 dark:bg-secondary/55 dark:text-foreground dark:data-[active=true]:border-primary dark:data-[active=true]:bg-card dark:data-[active=true]:ring-primary/15"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                )}
              />
            </div>
            {errors.otp && (
              <p className="text-center text-xs text-destructive" role="alert">
                {errors.otp.message}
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
            {isSubmitting ? "Verifying..." : "Verify Email Address"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResend}
            disabled={resending}
          >
            <RefreshCw
              className={`size-4 ${resending ? "animate-spin" : ""}`}
            />
            {resending ? "Sending new code..." : "Resend verification code"}
          </Button>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to Sign In
          </Link>
        </CardFooter>
      </form>
    </Card>
  )
}
