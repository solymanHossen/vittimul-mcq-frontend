"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  RefreshCw,
  User,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import {
  loginSchema,
  mobileOnboardingSchema,
  mobileOtpRequestSchema,
  mobileOtpVerifySchema,
  type LoginInput,
  type MobileOnboardingInput,
  type MobileOtpRequestInput,
  type MobileOtpVerifyInput,
} from "@/lib/validators"
import { normalizePhoneNumber } from "@/lib/phone"
import { sanitizeCallbackUrl } from "@/lib/security"
import { getDefaultWorkspaceRoute } from "@/auth.config"
import { useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"
import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_LABEL_CLASS,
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

interface LoginResponse {
  user: SafeUser
  accessToken: string
  isNewUser?: boolean
  requiresOnboarding?: boolean
}

interface OtpRequestResponse {
  phone: string
  maskedPhone?: string
  expiresInSeconds: number
  resendAfterSeconds?: number
  devOtp?: string
}

type AuthTab = "mobile" | "password"

const TARGET_TRACK_OPTIONS = [
  { value: "BCS", label: "BCS Preliminary" },
  { value: "BANK", label: "Bank Job" },
  { value: "NTRCA", label: "NTRCA" },
  { value: "PRIMARY", label: "Primary Teacher" },
  { value: "GENERAL", label: "General / Admission" },
] as const

export function LoginForm({ smsEnabled = true }: { smsEnabled?: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const { setUser } = useAuth()

  const isRegistered = params.get("registered") === "true"
  const isVerified = params.get("verified") === "true"
  const isReset = params.get("reset") === "true"
  const prefilledEmail = params.get("email") ?? ""
  const rawCallbackUrl = params.get("callbackUrl")

  // Default to Email & Password so users land on the verified primary sign-in method
  const initialTab: AuthTab = "password"

  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab)
  const [serverError, setServerError] = useState("")
  const [unverifiedEmail, setUnverifiedEmail] = useState("")
  const [sendingVerifyOtp, setSendingVerifyOtp] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const [dialCode, setDialCode] = useState("+880")
  const [rawPhone, setRawPhone] = useState("")
  const [otpStep, setOtpStep] = useState<"phone" | "otp" | "onboarding">("phone")
  const [verifiedPhone, setVerifiedPhone] = useState("")
  const [maskedPhone, setMaskedPhone] = useState("")
  const [devOtp, setDevOtp] = useState("")
  const [resendingOtp, setResendingOtp] = useState(false)
  const [resendCooldownSec, setResendCooldownSec] = useState(0)
  const [pendingUserRole, setPendingUserRole] = useState<string | null>(null)

  useEffect(() => {
    if (resendCooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldownSec])

  const resolveDestination = (role?: string | null) => {
    const defaultRoute = getDefaultWorkspaceRoute(role)
    return rawCallbackUrl
      ? sanitizeCallbackUrl(rawCallbackUrl, defaultRoute)
      : defaultRoute
  }

  const passwordForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: prefilledEmail,
      password: "",
    },
  })

  const phoneForm = useForm<MobileOtpRequestInput>({
    resolver: zodResolver(mobileOtpRequestSchema),
    defaultValues: {
      phone: "",
    },
  })

  const otpForm = useForm<MobileOtpVerifyInput>({
    resolver: zodResolver(mobileOtpVerifySchema),
    defaultValues: {
      phone: "",
      otp: "",
    },
  })

  const onboardingForm = useForm<MobileOnboardingInput>({
    resolver: zodResolver(mobileOnboardingSchema),
    defaultValues: {
      name: "",
      targetTrack: "BCS",
      email: "",
      password: "",
    },
  })

  const onPasswordSubmit = async (values: LoginInput) => {
    setServerError("")
    setUnverifiedEmail("")
    try {
      const { data } = await api.post<LoginResponse>("/auth/login", values)
      setUser(data.user)
      router.push(resolveDestination(data.user.role))
      router.refresh()
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
        if (error.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(values.email.trim())
        }
      } else {
        setServerError("Unable to sign in right now. Please try again.")
      }
    }
  }

  const handleSendVerificationAndRedirect = async () => {
    if (!unverifiedEmail || sendingVerifyOtp) return
    setSendingVerifyOtp(true)
    setServerError("")
    try {
      const { data } = await api.post<{ devVerificationOtp?: string }>(
        "/auth/resend-verification",
        { email: unverifiedEmail }
      )
      if (data?.devVerificationOtp) {
        try {
          window.sessionStorage.setItem(
            "vittimul:devVerificationOtp",
            data.devVerificationOtp
          )
        } catch {
          // ignore storage restrictions
        }
      }
      router.push(
        `/verify-email?email=${encodeURIComponent(unverifiedEmail)}&sent=true`
      )
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Could not send a verification code right now. Please try again."
      )
    } finally {
      setSendingVerifyOtp(false)
    }
  }

  const onRequestOtp = async (values: MobileOtpRequestInput) => {
    setServerError("")
    try {
      const { data } = await api.post<OtpRequestResponse>(
        "/auth/otp/request",
        values
      )
      setVerifiedPhone(data.phone)
      setMaskedPhone(data.maskedPhone ?? data.phone)
      setDevOtp(data.devOtp ?? "")
      setResendCooldownSec(data.resendAfterSeconds ?? 60)
      otpForm.setValue("phone", data.phone)
      otpForm.setValue("otp", "")
      setOtpStep("otp")
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to send OTP right now. Please try again.")
      }
    }
  }

  const onVerifyOtp = async (values: MobileOtpVerifyInput) => {
    setServerError("")
    try {
      const { data } = await api.post<LoginResponse>("/auth/otp/verify", values)
      setUser(data.user)
      if (data.requiresOnboarding) {
        setPendingUserRole(data.user.role)
        onboardingForm.setValue(
          "name",
          data.user.name && !data.user.name.startsWith("Aspirant ")
            ? data.user.name
            : ""
        )
        setOtpStep("onboarding")
        return
      }
      router.push(resolveDestination(data.user.role))
      router.refresh()
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to verify OTP right now. Please try again.")
      }
    }
  }

  const onCompleteOnboarding = async (values: MobileOnboardingInput) => {
    setServerError("")
    try {
      const { data } = await api.post<{ user: SafeUser }>("/auth/onboarding", {
        name: values.name,
        targetTrack: values.targetTrack,
        ...(values.email?.trim() ? { email: values.email.trim() } : {}),
        ...(values.password?.trim() ? { password: values.password } : {}),
      })
      setUser(data.user)
      router.push(resolveDestination(data.user.role))
      router.refresh()
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Could not save your profile right now.")
      }
    }
  }

  const handleResendOtp = async () => {
    if (!verifiedPhone || resendingOtp || resendCooldownSec > 0) return
    setServerError("")
    setResendingOtp(true)
    try {
      const { data } = await api.post<OtpRequestResponse>("/auth/otp/request", {
        phone: verifiedPhone,
      })
      setDevOtp(data.devOtp ?? "")
      setResendCooldownSec(data.resendAfterSeconds ?? 60)
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to resend OTP right now.")
      }
    } finally {
      setResendingOtp(false)
    }
  }

  return (
    <Card className="w-full gap-4 rounded-none border-0 bg-transparent p-0 shadow-none sm:gap-5">
      <CardHeader className="flex flex-col items-center gap-1.5 p-0 text-center sm:gap-2">
        <Link
          href="/"
          aria-label="Vittimul MCQ Home"
          className="mb-1 inline-flex rounded-xl transition-opacity duration-200 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <BrandLogo size="md" className="sm:hidden" />
          <BrandLogo size="lg" className="hidden sm:inline-flex" />
        </Link>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          {otpStep === "onboarding" ? "Complete your profile" : "Welcome back"}
        </CardTitle>
        <CardDescription className={AUTH_DESCRIPTION_CLASS}>
          {otpStep === "onboarding"
            ? "Tell us your name and target exam so we can personalize your study plan."
            : "Sign in to continue your preparation."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3.5 p-0 sm:gap-4">
        {isRegistered && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-bold">
              Account created successfully! You can now log in.
            </AlertDescription>
          </Alert>
        )}

        {isVerified && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-bold">
              Email verified successfully! Sign in to access your dashboard.
            </AlertDescription>
          </Alert>
        )}

        {isReset && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-bold">
              Password reset successfully! Please sign in with your new
              password.
            </AlertDescription>
          </Alert>
        )}

        {serverError && (
          <Alert variant="destructive" role="alert" className="flex flex-col gap-3">
            <AlertDescription>{serverError}</AlertDescription>
            {unverifiedEmail && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSendVerificationAndRedirect}
                  disabled={sendingVerifyOtp}
                  className="bg-primary font-bold text-primary-foreground hover:bg-primary/90"
                >
                  {sendingVerifyOtp && <Spinner data-icon="inline-start" />}
                  {sendingVerifyOtp
                    ? "Sending OTP..."
                    : "Send OTP & Verify Email"}
                  {!sendingVerifyOtp && <ArrowRight data-icon="inline-end" />}
                </Button>
                <Button
                  asChild
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-border bg-background font-semibold text-foreground hover:bg-muted"
                >
                  <Link
                    href={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
                  >
                    I already have a code
                  </Link>
                </Button>
              </div>
            )}
          </Alert>
        )}

        {otpStep === "onboarding" ? (
          <form
            onSubmit={onboardingForm.handleSubmit(onCompleteOnboarding)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                data-invalid={
                  Boolean(onboardingForm.formState.errors.name) || undefined
                }
                data-disabled={
                  onboardingForm.formState.isSubmitting || undefined
                }
              >
                <FieldLabel htmlFor="onboarding-name" className={AUTH_LABEL_CLASS}>
                  Full name
                </FieldLabel>
                <AuthInput
                  id="onboarding-name"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  disabled={onboardingForm.formState.isSubmitting}
                  icon={<User aria-hidden="true" />}
                  aria-invalid={Boolean(onboardingForm.formState.errors.name)}
                  {...onboardingForm.register("name")}
                />
                <FieldError
                  errors={[onboardingForm.formState.errors.name]}
                  className="pl-1"
                />
              </Field>

              <Field>
                <FieldLabel
                  htmlFor="onboarding-track"
                  className={AUTH_LABEL_CLASS}
                >
                  Target exam
                </FieldLabel>
                <select
                  id="onboarding-track"
                  disabled={onboardingForm.formState.isSubmitting}
                  {...onboardingForm.register("targetTrack")}
                  className="h-13 w-full rounded-xl border border-border bg-background px-3.5 text-base font-medium text-foreground outline-none transition-colors focus:border-primary focus:ring-3 focus:ring-ring/20 sm:h-14"
                >
                  {TARGET_TRACK_OPTIONS.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="bg-popover text-popover-foreground"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                data-invalid={
                  Boolean(onboardingForm.formState.errors.email) || undefined
                }
              >
                <FieldLabel
                  htmlFor="onboarding-email"
                  className={AUTH_LABEL_CLASS}
                >
                  Email address{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </FieldLabel>
                <AuthInput
                  id="onboarding-email"
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                  disabled={onboardingForm.formState.isSubmitting}
                  icon={<Mail aria-hidden="true" />}
                  aria-invalid={Boolean(onboardingForm.formState.errors.email)}
                  {...onboardingForm.register("email")}
                />
                <FieldError
                  errors={[onboardingForm.formState.errors.email]}
                  className="pl-1"
                />
              </Field>
            </FieldGroup>

            <Button
              type="submit"
              size="lg"
              className={AUTH_BUTTON_CLASS}
              disabled={onboardingForm.formState.isSubmitting}
            >
              {onboardingForm.formState.isSubmitting && (
                <Spinner data-icon="inline-start" />
              )}
              {onboardingForm.formState.isSubmitting
                ? "Saving profile..."
                : "Continue to Dashboard"}
              {!onboardingForm.formState.isSubmitting && (
                <ArrowRight data-icon="inline-end" />
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mx-auto text-sm font-semibold text-muted-foreground"
              onClick={() => {
                router.push(resolveDestination(pendingUserRole))
                router.refresh()
              }}
            >
              Skip for now
            </Button>
          </form>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(val) => {
              setActiveTab(val as AuthTab)
              setServerError("")
              setUnverifiedEmail("")
            }}
            className="flex flex-col gap-3.5 sm:gap-4"
          >
            <TabsList className="grid min-h-12 w-full grid-cols-2 rounded-xl bg-accent/55 p-1 sm:min-h-13">
              <TabsTrigger
                value="password"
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

            <TabsContent value="mobile" className="mt-0">
              {!smsEnabled ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-4 text-center">
                  <p className="text-sm font-semibold text-foreground">
                    Mobile SMS OTP is currently unavailable
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Please sign in with your Email &amp; Password to access your
                    account immediately.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab("password")}
                    className="mx-auto font-bold"
                  >
                    Use Email &amp; Password
                    <ArrowRight data-icon="inline-end" />
                  </Button>
                </div>
              ) : otpStep === "phone" ? (
                <form
                  onSubmit={phoneForm.handleSubmit(onRequestOtp)}
                  noValidate
                  className="flex flex-col gap-3.5 sm:gap-4"
                >
                  <FieldGroup className="gap-3.5 sm:gap-4">
                    <Field
                      data-invalid={
                        Boolean(phoneForm.formState.errors.phone) || undefined
                      }
                      data-disabled={
                        phoneForm.formState.isSubmitting || undefined
                      }
                    >
                      <FieldLabel htmlFor="phone" className={AUTH_LABEL_CLASS}>
                        Mobile number
                      </FieldLabel>
                      <PhoneInput
                        id="phone"
                        dialCode={dialCode}
                        onDialCodeChange={setDialCode}
                        value={rawPhone}
                        disabled={phoneForm.formState.isSubmitting}
                        aria-invalid={Boolean(phoneForm.formState.errors.phone)}
                        onValueChange={(raw, normalized) => {
                          setRawPhone(raw)
                          phoneForm.setValue(
                            "phone",
                            normalized || normalizePhoneNumber(raw, dialCode),
                            { shouldValidate: phoneForm.formState.isSubmitted }
                          )
                        }}
                      />
                      <FieldError
                        errors={[phoneForm.formState.errors.phone]}
                        className="pl-1"
                      />
                    </Field>
                  </FieldGroup>

                  <Button
                    type="submit"
                    size="lg"
                    className={AUTH_BUTTON_CLASS}
                    disabled={phoneForm.formState.isSubmitting}
                  >
                    {phoneForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {phoneForm.formState.isSubmitting
                      ? "Sending OTP..."
                      : "Send OTP"}
                    {!phoneForm.formState.isSubmitting && (
                      <ArrowRight data-icon="inline-end" />
                    )}
                  </Button>
                </form>
              ) : (
                <form
                  onSubmit={otpForm.handleSubmit(onVerifyOtp)}
                  noValidate
                  className="flex flex-col gap-3.5 sm:gap-4"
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
                        setOtpStep("phone")
                        setServerError("")
                        setDevOtp("")
                        setResendCooldownSec(0)
                      }}
                      className="h-auto p-0 text-xs font-semibold sm:text-sm"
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
                          otpForm.setValue("otp", devOtp, {
                            shouldValidate: true,
                          })
                        }
                        className="h-auto p-0 text-xs font-semibold"
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}

                  <FieldGroup className="gap-3.5 sm:gap-4">
                    <Field
                      data-invalid={
                        Boolean(otpForm.formState.errors.otp) || undefined
                      }
                      data-disabled={otpForm.formState.isSubmitting || undefined}
                    >
                      <div className="flex items-center justify-between px-0.5">
                        <FieldLabel htmlFor="otp" className={AUTH_LABEL_CLASS}>
                          6-Digit OTP
                        </FieldLabel>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={handleResendOtp}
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
                              : "Resend OTP"}
                        </Button>
                      </div>
                      <div className="flex justify-center pt-1">
                        <Controller
                          name="otp"
                          control={otpForm.control}
                          render={({ field }) => (
                            <InputOTP
                              id="otp"
                              maxLength={6}
                              value={field.value}
                              onChange={field.onChange}
                              disabled={otpForm.formState.isSubmitting}
                              aria-label="6-Digit OTP"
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
                        errors={[otpForm.formState.errors.otp]}
                        className="text-center"
                      />
                    </Field>
                  </FieldGroup>

                  <Button
                    type="submit"
                    size="lg"
                    className={AUTH_BUTTON_CLASS}
                    disabled={otpForm.formState.isSubmitting}
                  >
                    {otpForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {otpForm.formState.isSubmitting
                      ? "Verifying..."
                      : "Verify & Sign In"}
                    {!otpForm.formState.isSubmitting && (
                      <ArrowRight data-icon="inline-end" />
                    )}
                  </Button>
                </form>
              )}
            </TabsContent>

            <TabsContent value="password" className="mt-0">
              <form
                onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}
                noValidate
                className="flex flex-col gap-3.5 sm:gap-4"
              >
                <FieldGroup className="gap-3.5 sm:gap-4">
                  <Field
                    data-invalid={
                      Boolean(passwordForm.formState.errors.email) || undefined
                    }
                    data-disabled={
                      passwordForm.formState.isSubmitting || undefined
                    }
                  >
                    <FieldLabel htmlFor="email" className={AUTH_LABEL_CLASS}>
                      Email Address
                    </FieldLabel>
                    <AuthInput
                      id="email"
                      type="email"
                      placeholder="student@vittimul.com"
                      autoComplete="email"
                      disabled={passwordForm.formState.isSubmitting}
                      icon={<Mail aria-hidden="true" />}
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.email
                      )}
                      {...passwordForm.register("email")}
                    />
                    <FieldError
                      errors={[passwordForm.formState.errors.email]}
                      className="pl-1"
                    />
                  </Field>

                  <Field
                    data-invalid={
                      Boolean(passwordForm.formState.errors.password) ||
                      undefined
                    }
                    data-disabled={
                      passwordForm.formState.isSubmitting || undefined
                    }
                  >
                    <div className="flex items-center justify-between px-0.5">
                      <FieldLabel
                        htmlFor="password"
                        className={AUTH_LABEL_CLASS}
                      >
                        Password
                      </FieldLabel>
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-muted-foreground hover:text-primary hover:underline sm:text-sm"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <AuthInput
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      disabled={passwordForm.formState.isSubmitting}
                      icon={<Lock aria-hidden="true" />}
                      endAdornment={
                        <PasswordVisibilityToggle
                          visible={showPassword}
                          onToggle={() => setShowPassword((prev) => !prev)}
                        />
                      }
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.password
                      )}
                      {...passwordForm.register("password")}
                    />
                    <FieldError
                      errors={[passwordForm.formState.errors.password]}
                      className="pl-1"
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  size="lg"
                  className={AUTH_BUTTON_CLASS}
                  disabled={passwordForm.formState.isSubmitting}
                >
                  {passwordForm.formState.isSubmitting && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {passwordForm.formState.isSubmitting
                    ? "Signing in..."
                    : "Sign In"}
                  {!passwordForm.formState.isSubmitting && (
                    <ArrowRight data-icon="inline-end" />
                  )}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </CardContent>

      {otpStep !== "onboarding" && (
        <CardFooter className="flex-col items-stretch gap-2 border-0 bg-transparent p-0 text-center">
          <p className="text-sm text-muted-foreground sm:text-[15px]">
            New to Vittimul?{" "}
            <Link
              href="/register"
              className="font-bold text-primary underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
        </CardFooter>
      )}
    </Card>
  )
}
