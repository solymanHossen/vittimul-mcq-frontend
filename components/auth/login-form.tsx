"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  CheckCircle2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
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
import { useSyncAuthShowcase } from "@/components/auth/auth-shell"
import type { SafeUser } from "@/types/auth"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  AUTH_BUTTON_CLASS,
  AUTH_CARD_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_FOOTER_LINK_CLASS,
  AUTH_INFO_BANNER_CLASS,
  AUTH_INPUT_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_OTP_GROUP_CLASS,
  AUTH_OTP_SLOT_CLASS,
  AUTH_PHONE_INPUT_CLASS,
  AUTH_TAB_LIST_CLASS,
  AUTH_TAB_TRIGGER_CLASS,
  AUTH_TITLE_CLASS,
  AuthCardLogoMark,
  AuthInlineInput,
  AuthShowHidePill,
} from "@/components/auth/auth-input"
import { PhoneInput } from "@/components/auth/phone-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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

  const isMobileOtpVerify = activeTab === "mobile" && otpStep === "otp"
  useSyncAuthShowcase(isMobileOtpVerify ? "login-otp" : null)

  return (
    <Card className={AUTH_CARD_CLASS}>
      <CardHeader className="flex flex-col items-start gap-2.5 p-0 text-left sm:gap-3.5">
        <AuthCardLogoMark />
        <div className="flex flex-col gap-1 sm:gap-1.5">
          <CardTitle role="heading" aria-level={1} className={AUTH_TITLE_CLASS}>
            {otpStep === "onboarding"
              ? "Complete your profile"
              : isMobileOtpVerify
                ? "Enter 6-digit code"
                : "Welcome back"}
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            {otpStep === "onboarding"
              ? "Tell us your name and target exam so we can personalize your study plan."
              : isMobileOtpVerify
                ? "Verify your mobile number to sign in securely."
                : "Sign in to continue your exam preparation."}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-5 p-0 sm:gap-6">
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
            className="flex flex-col gap-5"
          >
            <FieldGroup className="gap-4">
              <Field
                data-invalid={
                  Boolean(onboardingForm.formState.errors.name) || undefined
                }
                data-disabled={
                  onboardingForm.formState.isSubmitting || undefined
                }
              >
                <FieldLabel
                  htmlFor="onboarding-name"
                  className={AUTH_LABEL_CLASS}
                >
                  Full name
                </FieldLabel>
                <AuthInlineInput
                  id="onboarding-name"
                  type="text"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  disabled={onboardingForm.formState.isSubmitting}
                  aria-invalid={Boolean(onboardingForm.formState.errors.name)}
                  {...onboardingForm.register("name")}
                />
                <FieldError
                  errors={[onboardingForm.formState.errors.name]}
                  className="pl-0.5"
                />
              </Field>

              <Field>
                <FieldLabel
                  htmlFor="onboarding-track"
                  className={AUTH_LABEL_CLASS}
                >
                  Target exam
                </FieldLabel>
                <Controller
                  name="targetTrack"
                  control={onboardingForm.control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={onboardingForm.formState.isSubmitting}
                    >
                      <SelectTrigger
                        id="onboarding-track"
                        className={cn(
                          AUTH_INPUT_CLASS,
                          "data-[size=default]:h-13 sm:data-[size=default]:h-14"
                        )}
                      >
                        <SelectValue placeholder="Select target exam" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {TARGET_TRACK_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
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
                  <span className="font-semibold text-muted-foreground">
                    (optional)
                  </span>
                </FieldLabel>
                <AuthInlineInput
                  id="onboarding-email"
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                  icon={<Mail />}
                  disabled={onboardingForm.formState.isSubmitting}
                  aria-invalid={Boolean(onboardingForm.formState.errors.email)}
                  {...onboardingForm.register("email")}
                />
                <FieldError
                  errors={[onboardingForm.formState.errors.email]}
                  className="pl-0.5"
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
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mx-auto text-[15px] font-bold text-muted-foreground hover:text-foreground"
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
            className="flex flex-col gap-5 sm:gap-6"
          >
            {!isMobileOtpVerify && (
              <TabsList className={AUTH_TAB_LIST_CLASS}>
                <TabsTrigger value="password" className={AUTH_TAB_TRIGGER_CLASS}>
                  <Mail
                    aria-hidden="true"
                    strokeWidth={1.9}
                    className="size-3.5 shrink-0 text-muted-foreground transition-colors group-data-[state=active]:text-primary sm:size-4"
                  />
                  <span>
                    Email
                    <span className="sr-only min-[400px]:not-sr-only">
                      {" "}
                      &amp; Password
                    </span>
                  </span>
                </TabsTrigger>
                <TabsTrigger value="mobile" className={AUTH_TAB_TRIGGER_CLASS}>
                  <Smartphone
                    aria-hidden="true"
                    strokeWidth={1.8}
                    className="size-3.5 shrink-0 text-muted-foreground transition-colors group-data-[state=active]:text-primary sm:size-4"
                  />
                  <span>Mobile OTP</span>
                </TabsTrigger>
              </TabsList>
            )}

            <TabsContent value="mobile" className="mt-0">
              {!smsEnabled ? (
                <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-muted/40 p-5 text-center">
                  <p className="text-[15.5px] font-bold text-foreground">
                    Mobile SMS OTP is currently unavailable
                  </p>
                  <p className="text-sm font-medium text-muted-foreground">
                    Please sign in with your Email &amp; Password to access your
                    account immediately.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab("password")}
                    className="mx-auto h-10 rounded-[10px] px-4 font-bold"
                  >
                    Use Email &amp; Password
                  </Button>
                </div>
              ) : otpStep === "phone" ? (
                <form
                  onSubmit={phoneForm.handleSubmit(onRequestOtp)}
                  noValidate
                  className="flex flex-col gap-5"
                >
                  <FieldGroup className="gap-5">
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
                        className={AUTH_PHONE_INPUT_CLASS}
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
                        className="pl-0.5"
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
                  </Button>
                </form>
              ) : (
                <form
                  onSubmit={otpForm.handleSubmit(onVerifyOtp)}
                  noValidate
                  className="flex flex-col gap-5"
                >
                  <div className={cn(AUTH_INFO_BANNER_CLASS, "justify-between")}>
                    <span className="inline-flex min-w-0 items-center gap-2 font-bold text-foreground">
                      <Smartphone
                        aria-hidden="true"
                        strokeWidth={1.9}
                        className="size-4 shrink-0 text-primary"
                      />
                      <span className="truncate">
                        Sent to {maskedPhone || verifiedPhone}
                      </span>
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
                      className="h-auto shrink-0 p-0 text-[13.5px] font-extrabold text-accent-text"
                    >
                      Change
                    </Button>
                  </div>

                  {devOtp && (
                    <Alert className="flex flex-wrap items-center justify-between gap-2 border-primary/20 bg-accent py-2.5 text-sm text-foreground">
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
                        className="h-auto p-0 text-xs font-bold text-accent-text"
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}

                  <FieldGroup className="gap-4">
                    <Field
                      className="gap-2.5"
                      data-invalid={
                        Boolean(otpForm.formState.errors.otp) || undefined
                      }
                      data-disabled={otpForm.formState.isSubmitting || undefined}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
                        <FieldLabel htmlFor="otp" className={AUTH_LABEL_CLASS}>
                          6-digit verification code
                        </FieldLabel>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={handleResendOtp}
                          disabled={resendingOtp || resendCooldownSec > 0}
                          className="h-auto gap-1.5 p-0 text-[12.5px] font-bold text-muted-foreground hover:text-accent-text"
                        >
                          <RefreshCw
                            aria-hidden="true"
                            strokeWidth={1.9}
                            className={cn(
                              "size-3.5",
                              resendingOtp && "animate-spin"
                            )}
                          />
                          {resendingOtp
                            ? "Sending..."
                            : resendCooldownSec > 0
                              ? `Resend in ${resendCooldownSec}s`
                              : "Resend OTP"}
                        </Button>
                      </div>
                      <Controller
                        name="otp"
                        control={otpForm.control}
                        render={({ field }) => (
                          <InputOTP
                            id="otp"
                            maxLength={6}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            value={field.value}
                            onChange={field.onChange}
                            disabled={otpForm.formState.isSubmitting}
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
                      <p className="pl-0.5 text-[12.5px] leading-snug font-semibold text-muted-foreground">
                        Tip: Paste the full 6-digit code directly from SMS
                      </p>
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
                  </Button>

                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setActiveTab("password")
                      setOtpStep("phone")
                      setServerError("")
                    }}
                    className="mx-auto h-auto gap-2 p-0 text-sm font-bold text-accent-text"
                  >
                    <Mail
                      aria-hidden="true"
                      strokeWidth={1.9}
                      data-icon="inline-start"
                    />
                    <span>Use Email &amp; Password instead</span>
                  </Button>

                  <p className="inline-flex items-center justify-center gap-1.5 pb-1 text-[13px] font-semibold text-muted-foreground sm:pb-3">
                    <ShieldCheck
                      aria-hidden="true"
                      strokeWidth={1.8}
                      className="size-[15px] shrink-0"
                    />
                    <span>Codes expire in 5 minutes for your security</span>
                  </p>
                </form>
              )}
            </TabsContent>

            <TabsContent value="password" className="mt-0">
              <form
                onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}
                noValidate
                className="flex flex-col gap-5"
              >
                <FieldGroup className="gap-5">
                  <Field
                    className="gap-2"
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
                    <AuthInlineInput
                      id="email"
                      type="email"
                      placeholder="student@vittimul.com"
                      autoComplete="email"
                      icon={<Mail />}
                      disabled={passwordForm.formState.isSubmitting}
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.email
                      )}
                      {...passwordForm.register("email")}
                    />
                    <FieldError
                      errors={[passwordForm.formState.errors.email]}
                      className="pl-0.5"
                    />
                  </Field>

                  <Field
                    className="gap-2"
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
                        className="text-sm leading-tight font-bold text-accent-text underline-offset-4 hover:underline sm:text-[14.5px]"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <AuthInlineInput
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      icon={<Lock />}
                      endAdornment={
                        <AuthShowHidePill
                          visible={showPassword}
                          onToggle={() => setShowPassword((prev) => !prev)}
                        />
                      }
                      disabled={passwordForm.formState.isSubmitting}
                      aria-invalid={Boolean(
                        passwordForm.formState.errors.password
                      )}
                      {...passwordForm.register("password")}
                    />
                    <FieldError
                      errors={[passwordForm.formState.errors.password]}
                      className="pl-0.5"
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
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </CardContent>

      {otpStep !== "onboarding" && !isMobileOtpVerify && (
        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent px-0 pt-0 pb-6 text-center sm:gap-6 sm:pb-10">
          <p className="inline-flex items-center justify-center gap-2 text-[12.5px] leading-tight font-semibold text-muted-foreground sm:text-[13px]">
            <ShieldCheck
              aria-hidden="true"
              strokeWidth={1.85}
              className="size-[15px] shrink-0 text-success"
            />
            <span>Protected with encrypted session and lockout security</span>
          </p>
          <Separator />
          <p className="text-[15px] leading-tight font-semibold text-muted-foreground sm:text-[15.5px]">
            New to Vittimul?{" "}
            <Link href="/register" className={AUTH_FOOTER_LINK_CLASS}>
              Create an account
            </Link>
          </p>
        </CardFooter>
      )}
    </Card>
  )
}
