"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import { verifyEmailSchema, type VerifyEmailInput } from "@/lib/validators"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import { Mail, ArrowLeft, CheckCircle2, RefreshCw } from "lucide-react"

interface ResendResponse {
  sent: boolean
  devVerificationOtp?: string
}

export function VerifyEmailForm() {
  const router = useRouter()
  const params = useSearchParams()
  const initialEmail = params.get("email") ?? ""
  const initialDevOtp = params.get("devOtp") ?? ""

  const [serverError, setServerError] = useState("")
  const [infoMessage, setInfoMessage] = useState("")
  const [devOtpHint, setDevOtpHint] = useState(initialDevOtp)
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
      <CardHeader className="gap-2 p-0 text-left">
        <CardTitle
          role="heading"
          aria-level={1}
          className="text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          Verify your email
        </CardTitle>
        <CardDescription className="text-sm leading-relaxed sm:text-base">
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
            <Label htmlFor="email" className="text-sm font-medium">
              Email Address
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="aspirant@example.com"
                autoComplete="email"
                className="h-11 rounded-[12px] pl-10 text-base"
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

          <div className="flex flex-col gap-2">
            <Label htmlFor="otp" className="text-sm font-medium">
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
                    <InputOTPGroup>
                      <InputOTPSlot
                        index={0}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
                      <InputOTPSlot
                        index={1}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
                      <InputOTPSlot
                        index={2}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
                      <InputOTPSlot
                        index={3}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
                      <InputOTPSlot
                        index={4}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
                      <InputOTPSlot
                        index={5}
                        className="size-11 text-base font-semibold sm:size-12"
                      />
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
            className="h-12 w-full rounded-full px-4 text-sm font-medium sm:px-6 sm:text-base"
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
