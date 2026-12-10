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
import {
  ShieldCheck,
  Mail,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
} from "lucide-react"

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
      setInfoMessage(message ?? "A new 6-digit verification code has been sent.")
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
    <Card className="w-full max-w-md border border-border/60 bg-card/80 shadow-2xl backdrop-blur-xl">
      <CardHeader className="space-y-2 pb-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <CardTitle className="text-2xl font-black tracking-tight">
          Verify Your Email
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Enter the 6-digit verification code sent to your email address.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-4">
          {devOtpHint && (
            <Alert className="border-primary/40 bg-primary/10 text-primary">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-xs font-medium">
                Dev Mode OTP: <span className="font-mono font-bold">{devOtpHint}</span>
              </AlertDescription>
            </Alert>
          )}

          {infoMessage && (
            <Alert className="border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription className="text-xs font-semibold">
                {infoMessage}
              </AlertDescription>
            </Alert>
          )}

          {serverError && (
            <Alert variant="destructive" className="text-xs" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-semibold">
              Email Address
            </Label>
            <div className="relative">
              <Mail className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="aspirant@example.com"
                autoComplete="email"
                className="pl-9 text-sm"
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
            <Label htmlFor="otp" className="text-xs font-semibold">
              6-Digit Verification Code
            </Label>
            <div className="flex justify-center">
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
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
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

        <CardFooter className="flex-col gap-3 pt-2">
          <Button
            type="submit"
            className="w-full gap-2 py-5 font-bold shadow-md shadow-primary/20"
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
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
            {resending ? "Sending new code..." : "Resend verification code"}
          </Button>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </CardFooter>
      </form>
    </Card>
  )
}
