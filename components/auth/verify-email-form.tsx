"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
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
  AUTH_BUTTON_CLASS,
  AUTH_CARD_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_ICON_BADGE_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_OTP_GROUP_CLASS,
  AUTH_OTP_SLOT_CLASS,
  AUTH_SUCCESS_BANNER_CLASS,
  AUTH_TITLE_CLASS,
  AuthInlineInput,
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

  // Hydrate optional dev OTP hint client-side after mount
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

  // Hydrate optional #otp=XXXXXX hash fragment client-side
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
      // Clipboard API may be unavailable on non-HTTPS origins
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
    <Card className={AUTH_CARD_CLASS}>
      <CardHeader className="flex flex-col items-start gap-3 p-0 text-left sm:gap-3.5">
        <span className={AUTH_ICON_BADGE_CLASS}>
          <MailCheck aria-hidden="true" strokeWidth={1.9} className="size-5" />
        </span>
        <div className="flex flex-col gap-1.5">
          <CardTitle role="heading" aria-level={1} className={AUTH_TITLE_CLASS}>
            Verify your email
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            Enter the 6-digit code sent to your inbox to activate your account.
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
            {devOtpHint && (
              <div className={AUTH_SUCCESS_BANNER_CLASS} role="status">
                <CheckCircle2
                  aria-hidden="true"
                  strokeWidth={1.9}
                  className="size-4 shrink-0"
                />
                <span>
                  Dev Mode OTP:{" "}
                  <span className="font-mono font-semibold">{devOtpHint}</span>
                </span>
              </div>
            )}

            {infoMessage && (
              <div className={AUTH_SUCCESS_BANNER_CLASS} role="status">
                <CheckCircle2
                  aria-hidden="true"
                  strokeWidth={1.9}
                  className="size-4 shrink-0"
                />
                <span>{infoMessage}</span>
              </div>
            )}

            {serverError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}

            <Field
              className="gap-2"
              data-invalid={Boolean(errors.email) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <FieldLabel htmlFor="email" className={AUTH_LABEL_CLASS}>
                Email address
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

            <Field
              className="gap-2.5"
              data-invalid={Boolean(errors.otp) || undefined}
              data-disabled={isSubmitting || undefined}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
                <FieldLabel htmlFor="otp" className={AUTH_LABEL_CLASS}>
                  6-digit verification code
                </FieldLabel>
                {/^\d{6}$/.test(currentOtp || devOtpHint) && (
                  <button
                    type="button"
                    onClick={handleCopyOtp}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#eef2f6] px-2.5 text-xs font-bold text-[#475569] transition-colors hover:bg-[#e3f1ff] hover:text-[#0067b2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] sm:h-7 dark:bg-[#1a2536] dark:text-[#a8b8cc] dark:hover:bg-[#163052] dark:hover:text-[#7dc1ff]"
                  >
                    {copiedOtp ? (
                      <Check
                        className="size-3.5 text-[#047857] dark:text-[#34d399]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedOtp ? "Copied!" : "Copy code"}</span>
                  </button>
                )}
              </div>
              <Controller
                name="otp"
                control={control}
                render={({ field }) => (
                  <InputOTP
                    id="otp"
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isSubmitting}
                    containerClassName="w-full"
                    aria-label="6-digit verification code"
                  >
                    <InputOTPGroup className={AUTH_OTP_GROUP_CLASS}>
                      {[0, 1, 2, 3, 4, 5].map((index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className={AUTH_OTP_SLOT_CLASS}
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                )}
              />
              <FieldError errors={[errors.otp]} className="text-center" />
            </Field>
          </FieldGroup>
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-3 border-0 bg-transparent px-0 pt-0 pb-6 sm:pb-10">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting && <Spinner data-icon="inline-start" />}
            {isSubmitting ? "Verifying..." : "Verify Email"}
          </Button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending || resendCooldownSec > 0}
            className="mx-auto inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold text-[#64748b] transition-colors hover:bg-[#eef2f6] hover:text-[#0f172a] disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-9 dark:text-[#8899ae] dark:hover:bg-[#1a2536] dark:hover:text-[#f1f5f9]"
          >
            <RefreshCw
              strokeWidth={1.9}
              className={`size-3.5 ${resending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>
              {resending
                ? "Sending new code..."
                : resendCooldownSec > 0
                  ? `Resend code in ${resendCooldownSec}s`
                  : "Resend verification code"}
            </span>
          </button>
        </CardFooter>
      </form>
    </Card>
  )
}
