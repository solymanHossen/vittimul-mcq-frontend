"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight, Lock, Mail, RefreshCw, User } from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  registerMobileRequestFormSchema,
  type RegisterMobileRequestFormValues,
} from "@/lib/validators/forms"
import {
  mobileOtpVerifySchema,
  registerSchema,
  type MobileOtpVerifyInput,
  type RegisterInput,
} from "@/lib/validators"
import { normalizePhoneNumber } from "@/lib/phone"
import { getDefaultWorkspaceRoute } from "@/auth.config"
import { useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_TITLE_ACCENT_CLASS,
  AUTH_TITLE_ACCENT_STYLE,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
  PasswordVisibilityToggle,
} from "@/components/auth/auth-input"
import { PhoneInput } from "@/components/auth/phone-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Spinner } from "@/components/ui/spinner"

interface RegisterResponse {
  user: SafeUser
  requiresEmailVerification: boolean
  emailSent?: boolean
  devVerificationOtp?: string
}

interface MobileOtpRequestResponse {
  phone: string
  maskedPhone?: string
  expiresInSeconds: number
  resendAfterSeconds?: number
  devOtp?: string
}

interface MobileVerifyResponse {
  user: SafeUser
  accessToken: string
}

type RegisterTab = "email" | "mobile"

export function RegisterForm({
  smsEnabled = true,
}: {
  smsEnabled?: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const referralCode = (searchParams.get("ref") ?? "").trim().slice(0, 24)
  const { setUser } = useAuth()
  const [activeTab, setActiveTab] = useState<RegisterTab>("email")
  const [serverError, setServerError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  // Mobile signup flow state
  const [mobileStep, setMobileStep] = useState<"details" | "otp">("details")
  const [verifiedPhone, setVerifiedPhone] = useState("")
  const [maskedPhone, setMaskedPhone] = useState("")
  const [devOtp, setDevOtp] = useState("")
  const [resendCooldownSec, setResendCooldownSec] = useState(0)
  const [resendingOtp, setResendingOtp] = useState(false)

  useEffect(() => {
    if (resendCooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldownSec])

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

  const mobileRequestForm = useZodForm<RegisterMobileRequestFormValues>(
    registerMobileRequestFormSchema,
    {
      defaultValues: { name: "", dialCode: "+880", rawPhone: "" },
    }
  )
  const watchedDialCode = useWatch({
    control: mobileRequestForm.control,
    name: "dialCode",
  })

  const mobileVerifyForm = useForm<MobileOtpVerifyInput>({
    resolver: zodResolver(mobileOtpVerifySchema),
    defaultValues: { phone: "", otp: "", name: "" },
  })

  const onSubmit = async (values: RegisterInput) => {
    setServerError("")
    try {
      const { data } = await api.post<RegisterResponse>("/auth/register", {
        name: values.name,
        email: values.email,
        password: values.password,
        ...(referralCode ? { referralCode } : {}),
      })

      const search = new URLSearchParams({ email: data.user.email })
      if (data.emailSent === false) {
        search.set("deliveryFailed", "true")
      }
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

  const onMobileRequestOtp = async (
    values: RegisterMobileRequestFormValues
  ) => {
    setServerError("")
    const normalizedPhone = normalizePhoneNumber(
      values.rawPhone,
      values.dialCode
    )
    if (!normalizedPhone) {
      mobileRequestForm.setError("rawPhone", {
        type: "manual",
        message: "Please enter a valid mobile number.",
      })
      return
    }
    try {
      const { data } = await api.post<MobileOtpRequestResponse>(
        "/auth/otp/request",
        { phone: normalizedPhone, purpose: "REGISTER" }
      )
      setVerifiedPhone(data.phone)
      setMaskedPhone(data.maskedPhone ?? data.phone)
      setDevOtp(data.devOtp ?? "")
      setResendCooldownSec(data.resendAfterSeconds ?? 60)
      mobileVerifyForm.setValue("phone", data.phone)
      mobileVerifyForm.setValue("name", values.name.trim())
      mobileVerifyForm.setValue("otp", "")
      setMobileStep("otp")
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Could not send verification code right now."
      )
    }
  }

  const onMobileVerifyOtp = async (values: MobileOtpVerifyInput) => {
    setServerError("")
    try {
      const { data } = await api.post<MobileVerifyResponse>("/auth/otp/verify", {
        phone: values.phone,
        otp: values.otp,
        name: (values.name || mobileRequestForm.getValues("name")).trim(),
      })
      setUser(data.user)
      router.push(getDefaultWorkspaceRoute(data.user.role))
      router.refresh()
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Verification failed. Please try again."
      )
    }
  }

  const handleResendMobileOtp = async () => {
    if (!verifiedPhone || resendingOtp || resendCooldownSec > 0) return
    setServerError("")
    setResendingOtp(true)
    try {
      const { data } = await api.post<MobileOtpRequestResponse>(
        "/auth/otp/request",
        { phone: verifiedPhone, purpose: "REGISTER" }
      )
      setDevOtp(data.devOtp ?? "")
      setResendCooldownSec(data.resendAfterSeconds ?? 60)
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : "Could not resend OTP."
      )
    } finally {
      setResendingOtp(false)
    }
  }

  return (
    <Card className="w-full gap-4 rounded-none border-0 bg-transparent p-0 shadow-none sm:gap-5">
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
        <CardDescription className={AUTH_DESCRIPTION_CLASS}>
          Topic-wise practice, model tests, and smart revision.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 p-0">
        {serverError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as RegisterTab)
            setServerError("")
          }}
          className="flex flex-col gap-4"
        >
          <TabsList className="grid min-h-12 w-full grid-cols-2 rounded-xl bg-accent/55 p-1 sm:min-h-13">
            <TabsTrigger
              value="email"
              className="min-h-10 rounded-lg text-sm font-bold text-foreground/65 transition-colors duration-200 data-[state=active]:border data-[state=active]:border-primary/60 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm sm:min-h-11 sm:text-[15px]"
            >
              Email &amp; Password
            </TabsTrigger>
            <TabsTrigger
              value="mobile"
              className="min-h-10 rounded-lg text-sm font-bold text-foreground/65 transition-colors duration-200 data-[state=active]:border data-[state=active]:border-primary/60 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm sm:min-h-11 sm:text-[15px]"
            >
              Mobile OTP
            </TabsTrigger>
          </TabsList>

          <TabsContent value="email" className="mt-0">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="flex flex-col gap-4 sm:gap-5"
            >
              <FieldGroup className="gap-3.5 sm:gap-4">
                <Field
                  data-invalid={Boolean(errors.name) || undefined}
                  data-disabled={isSubmitting || undefined}
                >
                  <FieldLabel htmlFor="name" className={AUTH_LABEL_CLASS}>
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

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
                  <Field
                    data-invalid={Boolean(errors.password) || undefined}
                    data-disabled={isSubmitting || undefined}
                  >
                    <FieldLabel htmlFor="password" className={AUTH_LABEL_CLASS}>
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
                      className={AUTH_LABEL_CLASS}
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
            </form>
          </TabsContent>

          <TabsContent value="mobile" className="mt-0">
            {!smsEnabled ? (
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-4 text-center">
                <p className="text-sm font-semibold text-foreground">
                  Mobile SMS OTP is currently unavailable
                </p>
                <p className="text-xs text-muted-foreground">
                  Create your account with Email &amp; Password — you will
                  receive your 6-digit verification code right away.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveTab("email")}
                  className="mx-auto font-bold"
                >
                  Use Email &amp; Password
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </div>
            ) : mobileStep === "details" ? (
              <form
                onSubmit={mobileRequestForm.handleSubmit(onMobileRequestOtp)}
                noValidate
                className="flex flex-col gap-4"
              >
                <FieldGroup className="gap-3.5 sm:gap-4">
                  <Field
                    data-invalid={
                      Boolean(mobileRequestForm.formState.errors.name) ||
                      undefined
                    }
                  >
                    <FieldLabel
                      htmlFor="register-mobile-name"
                      className={AUTH_LABEL_CLASS}
                    >
                      Your name
                    </FieldLabel>
                    <AuthInput
                      id="register-mobile-name"
                      placeholder="Your full name"
                      autoComplete="name"
                      aria-invalid={
                        Boolean(mobileRequestForm.formState.errors.name) ||
                        undefined
                      }
                      disabled={mobileRequestForm.formState.isSubmitting}
                      icon={<User aria-hidden="true" />}
                      {...mobileRequestForm.register("name")}
                    />
                    <FieldError
                      errors={[mobileRequestForm.formState.errors.name]}
                      className="pl-1"
                    />
                  </Field>

                  <Field
                    data-invalid={
                      Boolean(mobileRequestForm.formState.errors.rawPhone) ||
                      undefined
                    }
                  >
                    <FieldLabel
                      htmlFor="register-phone"
                      className={AUTH_LABEL_CLASS}
                    >
                      Mobile number
                    </FieldLabel>
                    <Controller
                      control={mobileRequestForm.control}
                      name="rawPhone"
                      render={({ field }) => (
                        <PhoneInput
                          id="register-phone"
                          dialCode={watchedDialCode || "+880"}
                          onDialCodeChange={(code) =>
                            mobileRequestForm.setValue("dialCode", code, {
                              shouldValidate:
                                mobileRequestForm.formState.isSubmitted,
                            })
                          }
                          value={field.value}
                          disabled={mobileRequestForm.formState.isSubmitting}
                          aria-invalid={Boolean(
                            mobileRequestForm.formState.errors.rawPhone
                          )}
                          onValueChange={(raw) => {
                            field.onChange(raw)
                          }}
                        />
                      )}
                    />
                    <FieldError
                      errors={[mobileRequestForm.formState.errors.rawPhone]}
                      className="pl-1"
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  size="lg"
                  className={AUTH_BUTTON_CLASS}
                  disabled={mobileRequestForm.formState.isSubmitting}
                >
                  {mobileRequestForm.formState.isSubmitting && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {mobileRequestForm.formState.isSubmitting
                    ? "Sending code..."
                    : "Send verification code"}
                  {!mobileRequestForm.formState.isSubmitting && (
                    <ArrowRight data-icon="inline-end" />
                  )}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={mobileVerifyForm.handleSubmit(onMobileVerifyOtp)}
                noValidate
                className="flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs sm:text-sm">
                  <span className="text-muted-foreground">
                    Code sent to{" "}
                    <strong className="font-semibold text-foreground">
                      {maskedPhone || verifiedPhone}
                    </strong>
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setMobileStep("details")
                      setServerError("")
                      setDevOtp("")
                    }}
                    className="h-auto p-0 text-xs font-semibold"
                  >
                    Change
                  </Button>
                </div>

                {devOtp && (
                  <Alert className="flex flex-wrap items-center justify-between gap-2 bg-accent/50 py-2.5 text-sm">
                    <span>
                      Dev OTP:{" "}
                      <strong className="font-mono font-semibold">
                        {devOtp}
                      </strong>
                    </span>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() =>
                        mobileVerifyForm.setValue("otp", devOtp, {
                          shouldValidate: true,
                        })
                      }
                      className="h-auto p-0 text-xs font-semibold"
                    >
                      Fill OTP
                    </Button>
                  </Alert>
                )}

                <Field
                  data-invalid={
                    Boolean(mobileVerifyForm.formState.errors.otp) || undefined
                  }
                >
                  <div className="flex items-center justify-between px-0.5">
                    <FieldLabel
                      htmlFor="register-otp"
                      className={AUTH_LABEL_CLASS}
                    >
                      6-digit verification code
                    </FieldLabel>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={handleResendMobileOtp}
                      disabled={resendingOtp || resendCooldownSec > 0}
                      className="h-auto gap-1 p-0 text-xs font-semibold text-muted-foreground hover:text-primary"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        className={`size-3.5 ${resendingOtp ? "animate-spin" : ""}`}
                      />
                      {resendingOtp
                        ? "Sending..."
                        : resendCooldownSec > 0
                          ? `Resend in ${resendCooldownSec}s`
                          : "Resend"}
                    </Button>
                  </div>
                  <div className="flex justify-center pt-1">
                    <Controller
                      name="otp"
                      control={mobileVerifyForm.control}
                      render={({ field }) => (
                        <InputOTP
                          id="register-otp"
                          maxLength={6}
                          value={field.value}
                          onChange={field.onChange}
                          disabled={mobileVerifyForm.formState.isSubmitting}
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
                  <FieldError
                    errors={[mobileVerifyForm.formState.errors.otp]}
                    className="text-center"
                  />
                </Field>

                <Button
                  type="submit"
                  size="lg"
                  className={AUTH_BUTTON_CLASS}
                  disabled={mobileVerifyForm.formState.isSubmitting}
                >
                  {mobileVerifyForm.formState.isSubmitting && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {mobileVerifyForm.formState.isSubmitting
                    ? "Creating account..."
                    : "Verify & Create Account"}
                  {!mobileVerifyForm.formState.isSubmitting && (
                    <ArrowRight data-icon="inline-end" />
                  )}
                </Button>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-3 border-0 bg-transparent p-0">
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          By creating an account, you agree to our{" "}
          <Link
            href="/terms"
            className="font-semibold text-foreground underline underline-offset-4 hover:text-primary"
          >
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="font-semibold text-foreground underline underline-offset-4 hover:text-primary"
          >
            Privacy Policy
          </Link>
          .
        </p>
        <p className="text-center text-sm text-muted-foreground sm:text-[15px]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-bold text-primary underline underline-offset-4 hover:text-primary/85"
          >
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  )
}
