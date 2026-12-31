"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MailCheck,
  RefreshCw,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { verifyEmailSchema, type VerifyEmailInput } from "@/lib/validators"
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
} from "@/components/auth/auth-input"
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
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"

interface ResendResponse {
  sent: boolean
  devVerificationOtp?: string
}

export function VerifyEmailForm() {
  const router = useRouter()
  const params = useSearchParams()
  const initialEmail = params.get("email") ?? ""
  const initialSent = params.get("sent") === "true"
  const deliveryFailed = params.get("deliveryFailed") === "true"

  const [serverError, setServerError] = useState(
    deliveryFailed
      ? "We could not send the verification email right now. Please tap Resend verification code below."
      : ""
  )
  const [infoMessage, setInfoMessage] = useState(
    initialSent
      ? "A 6-digit verification code has been sent to your email. Please check your inbox and Spam folder."
      : ""
  )
  const [resendCooldownSec, setResendCooldownSec] = useState(0)

  useEffect(() => {
    if (resendCooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldownSec])
  const [devOtpHint, setDevOtpHint] = useState("")
  const [copiedOtp, setCopiedOtp] = useState(false)
  const [resending, setResending] = useState(false)

  // Hydrate optional dev OTP hint client-side after mount (avoids SSR mismatch & StrictMode double-init removal)
  useEffect(() => {
    if (typeof window === "undefined") return
    const timer = window.setTimeout(() => {
      try {
        const stored = window.sessionStorage.getItem(
          "vittimul:devVerificationOtp"
        )
        if (stored) {
          window.sessionStorage.removeItem("vittimul:devVerificationOtp")
          setDevOtpHint(stored)
        }
      } catch {
        // ignore storage errors
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerifyEmailInput>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: {
      email: initialEmail,
      otp: "",
    },
  })

  const currentOtp = useWatch({ control, name: "otp" }) ?? ""

  // Hydrate optional #otp=XXXXXX hash fragment client-side (avoids SSR mismatch & never sends OTP to server logs).
  useEffect(() => {
    if (typeof window === "undefined") return
    const rawHash = window.location.hash
    if (!rawHash) return
    const hashParams = new URLSearchParams(rawHash.replace(/^#/, ""))
    const hashOtp = hashParams.get("otp")?.trim() ?? ""
    if (!/^\d{6}$/.test(hashOtp)) return

    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search
    )
    const id = window.setTimeout(() => {
      setValue("otp", hashOtp, { shouldValidate: true })
      setInfoMessage(
        "Verification code loaded from your email. Click Verify email or Copy code."
      )
    }, 0)
    return () => window.clearTimeout(id)
  }, [setValue])

  const handleCopyOtp = async () => {
    const code = (currentOtp || devOtpHint).trim()
    if (!/^\d{6}$/.test(code)) return
    try {
      await navigator.clipboard.writeText(code)
      setCopiedOtp(true)
      window.setTimeout(() => setCopiedOtp(false), 2000)
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins; keep graceful no-op
    }
  }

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
    if (resending || resendCooldownSec > 0) return
    const email = getValues("email").trim()
    if (!email) {
      setServerError("Please enter your email address first.")
      return
    }

    setServerError("")
    setInfoMessage("")
    setResending(true)
    try {
      const { data } = await api.post<ResendResponse>(
        "/auth/resend-verification",
        { email }
      )
      setInfoMessage(
        "A new 6-digit verification code has been sent to your email. Check your inbox and Spam folder."
      )
      setResendCooldownSec(60)
      if (data.devVerificationOtp) {
        setDevOtpHint(data.devVerificationOtp)
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Could not send a new code. Please try again.")
      }
    } finally {
      setResending(false)
    }
  }

  return (
    <Card className="w-full gap-4 rounded-none border-0 bg-transparent p-0 shadow-none sm:gap-5">
      <CardHeader className="flex flex-col gap-1.5 p-0 text-left sm:gap-2">
        <span className={AUTH_EYEBROW_CLASS}>
          <MailCheck className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Email verification</span>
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
        <CardDescription className={AUTH_DESCRIPTION_CLASS}>
          Enter the 6-digit verification code sent to your email to finish
          creating your account.
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-4 sm:gap-5"
      >
        <CardContent className="p-0">
          <FieldGroup className="gap-3.5 sm:gap-4">
            {devOtpHint && (
              <Alert className="border-border bg-success-subtle text-success">
                <CheckCircle2 className="size-4" />
                <AlertDescription className="text-sm font-bold">
                  Dev Mode OTP:{" "}
                  <span className="font-mono font-semibold">{devOtpHint}</span>
                </AlertDescription>
              </Alert>
            )}

            {infoMessage && (
              <Alert className="border-border bg-success-subtle text-success">
                <CheckCircle2 className="size-4" />
                <AlertDescription className="text-sm font-bold">
                  {infoMessage}
                </AlertDescription>
              </Alert>
            )}

            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <Field
              data-invalid={Boolean(errors.email) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel htmlFor="email" className={AUTH_LABEL_CLASS}>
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

            <Field
              data-invalid={Boolean(errors.otp) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="otp" className={AUTH_LABEL_CLASS}>
                  6-digit verification code
                </FieldLabel>
                {/^\d{6}$/.test(currentOtp || devOtpHint) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyOtp}
                    className="h-7 gap-1.5 rounded-lg px-2.5 text-xs font-bold"
                  >
                    {copiedOtp ? (
                      <Check
                        className="size-3.5 text-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedOtp ? "Copied!" : "Copy code"}
                  </Button>
                )}
              </div>
              <div className="flex justify-center pt-0.5">
                <Controller
                  name="otp"
                  control={control}
                  render={({ field }) => (
                    <InputOTP
                      id="otp"
                      maxLength={6}
                      value={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      aria-label="6-digit verification code"
                    >
                      <InputOTPGroup className="gap-1.5 sm:gap-2">
                        {[0, 1, 2, 3, 4, 5].map((index) => (
                          <InputOTPSlot
                            key={index}
                            index={index}
                            className="h-12 w-10 rounded-lg border border-border bg-background text-lg font-bold text-foreground transition-colors first:rounded-l-lg last:rounded-r-lg data-[active=true]:border-primary data-[active=true]:ring-3 data-[active=true]:ring-ring/20 sm:h-13 sm:w-12"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  )}
                />
              </div>
              <FieldError errors={[errors.otp]} className="text-center" />
            </Field>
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
            {isSubmitting ? "Verifying..." : "Verify email"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResend}
            disabled={resending || resendCooldownSec > 0}
          >
            <RefreshCw
              className={`size-4 ${resending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {resending
              ? "Sending new code..."
              : resendCooldownSec > 0
                ? `Resend code in ${resendCooldownSec}s`
                : "Resend verification code"}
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
