"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import logoIcon from "@/public/images/vittimul-logo-icon.png"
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
import { Button } from "@/components/ui/button"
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

const LOGIN_LABEL_CLASS =
  "pl-0.5 text-sm leading-tight font-bold text-[#0f172a] sm:text-[15px] dark:text-[#f1f5f9]"

const LOGIN_INPUT_BASE_CLASS =
  "h-13 w-full rounded-[13px] border border-[#cbd5e1] bg-white text-base font-medium text-[#0f172a] outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-normal placeholder:text-[#94a3b8] hover:border-[#94a3b8] focus-visible:border-[#006fbc] focus-visible:ring-[3px] focus-visible:ring-[#006fbc]/12 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15 disabled:cursor-not-allowed disabled:opacity-55 sm:h-14 sm:text-[16.5px] [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a] dark:border-[#33445c] dark:bg-[#0d1520] dark:text-[#f1f5f9] dark:placeholder:text-[#64748b] dark:hover:border-[#475d7c] dark:focus-visible:border-[#3da3ee] dark:focus-visible:ring-[#3da3ee]/16 dark:[&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#0d1520] dark:[&:-webkit-autofill]:[-webkit-text-fill-color:#f1f5f9]"

const LOGIN_INPUT_CLASS = `${LOGIN_INPUT_BASE_CLASS} px-4`
const LOGIN_INPUT_WITH_ICON_CLASS = `${LOGIN_INPUT_BASE_CLASS} pl-11 pr-4`
const LOGIN_PASSWORD_INPUT_CLASS = `${LOGIN_INPUT_BASE_CLASS} pl-11 pr-24`

const LOGIN_BUTTON_CLASS =
  "h-13 w-full rounded-[13px] border-0 bg-[#006fbc] px-6 text-base leading-tight font-extrabold tracking-[-0.01em] text-white shadow-[0_10px_22px_-8px_rgba(0,111,188,0.25)] transition-[background-color,box-shadow,transform] duration-150 hover:bg-[#005fa3] hover:shadow-[0_14px_26px_-8px_rgba(0,111,188,0.32)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] active:scale-[0.99] disabled:opacity-55 sm:h-14 sm:text-lg dark:bg-[#3da3ee] dark:text-[#061124] dark:shadow-[0_10px_24px_-8px_rgba(61,163,238,0.3)] dark:hover:bg-[#5bb5f4]"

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
    <Card className="w-full gap-4 rounded-2xl border border-[#e2e8f0]/90 bg-white px-4 pt-5 pb-6 shadow-[0_12px_32px_-16px_rgba(11,53,97,0.08),0_1px_4px_rgba(11,53,97,0.03)] sm:gap-6 sm:rounded-[22px] sm:border-[#e2e8f0] sm:px-[44px] sm:pt-[40px] sm:pb-[40px] sm:shadow-[0_22px_48px_-16px_rgba(11,53,97,0.07),0_2px_6px_rgba(11,53,97,0.025)] dark:border-[#243247] dark:bg-[#121b29] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.45)] sm:dark:shadow-[0_22px_48px_-16px_rgba(0,0,0,0.48)]">
      <CardHeader className="flex flex-col items-start gap-2.5 p-0 text-left sm:gap-[14px]">
        <Link
          href="/"
          aria-label="Vittimul MCQ Home"
          className="relative hidden size-10 shrink-0 items-center justify-center overflow-hidden rounded-[11px] transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#006fbc] lg:inline-flex lg:size-[42px] dark:bg-white/95 dark:p-0.5"
        >
          <Image
            src={logoIcon}
            alt="Vittimul MCQ"
            width={84}
            height={84}
            preload
            className="size-full object-contain"
          />
        </Link>
        <div className="flex flex-col gap-1 sm:gap-[7px]">
          <CardTitle
            role="heading"
            aria-level={1}
            className="font-display text-[26px] leading-[1.15] font-extrabold tracking-tight text-[#0f172a] min-[400px]:text-3xl sm:text-4xl sm:leading-tight dark:text-[#f1f5f9]"
          >
            {otpStep === "onboarding"
              ? "Complete your profile"
              : isMobileOtpVerify
                ? "Enter 6-digit code"
                : "Welcome back"}
          </CardTitle>
          <CardDescription className="text-[15px] leading-relaxed font-semibold text-[#475569] sm:text-base dark:text-[#a8b8cc]">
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
                  className={LOGIN_LABEL_CLASS}
                >
                  Full name
                </FieldLabel>
                <input
                  id="onboarding-name"
                  type="text"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  disabled={onboardingForm.formState.isSubmitting}
                  aria-invalid={Boolean(onboardingForm.formState.errors.name)}
                  className={LOGIN_INPUT_CLASS}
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
                  className={LOGIN_LABEL_CLASS}
                >
                  Target exam
                </FieldLabel>
                <select
                  id="onboarding-track"
                  disabled={onboardingForm.formState.isSubmitting}
                  {...onboardingForm.register("targetTrack")}
                  className={LOGIN_INPUT_CLASS}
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
                  className={LOGIN_LABEL_CLASS}
                >
                  Email address{" "}
                  <span className="font-semibold text-[#64748b] dark:text-[#8899ae]">
                    (optional)
                  </span>
                </FieldLabel>
                <div className="group/onb-email relative">
                  <Mail
                    aria-hidden="true"
                    strokeWidth={1.8}
                    className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#94a3b8] transition-colors group-focus-within/onb-email:text-[#006fbc] dark:text-[#64748b] dark:group-focus-within/onb-email:text-[#3da3ee]"
                  />
                  <input
                    id="onboarding-email"
                    type="email"
                    placeholder="name@example.com"
                    autoComplete="email"
                    disabled={onboardingForm.formState.isSubmitting}
                    aria-invalid={Boolean(onboardingForm.formState.errors.email)}
                    className={LOGIN_INPUT_WITH_ICON_CLASS}
                    {...onboardingForm.register("email")}
                  />
                </div>
                <FieldError
                  errors={[onboardingForm.formState.errors.email]}
                  className="pl-0.5"
                />
              </Field>
            </FieldGroup>

            <Button
              type="submit"
              size="lg"
              className={LOGIN_BUTTON_CLASS}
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
              className="mx-auto text-[15px] font-bold text-[#64748b] hover:text-[#0f172a] dark:text-[#8899ae] dark:hover:text-[#f1f5f9]"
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
              <TabsList className="grid h-12 w-full grid-cols-2 gap-1 rounded-[13px] bg-[#eef2f6] p-1 sm:h-[54px] sm:gap-[5px] sm:rounded-[14px] sm:p-[5px] dark:bg-[#1a2536]">
                <TabsTrigger
                  value="password"
                  className="group h-full min-w-0 gap-1.5 rounded-[9px] px-2 text-[13.5px] font-semibold whitespace-nowrap text-[#475569] transition-[background-color,color,box-shadow] duration-150 data-[state=active]:border data-[state=active]:border-[#e2e8f0] data-[state=active]:bg-white data-[state=active]:font-bold data-[state=active]:text-[#0f172a] data-[state=active]:shadow-[0_2px_4px_rgba(15,23,42,0.06)] sm:gap-2 sm:rounded-[10px] sm:px-3 sm:text-[15px] dark:text-[#a8b8cc] dark:data-[state=active]:border-[#243247] dark:data-[state=active]:bg-[#121b29] dark:data-[state=active]:text-[#f1f5f9]"
                >
                  <Mail
                    aria-hidden="true"
                    strokeWidth={1.9}
                    className="size-3.5 shrink-0 text-[#64748b] transition-colors group-data-[state=active]:text-[#006fbc] sm:size-4 dark:text-[#8899ae] dark:group-data-[state=active]:text-[#3da3ee]"
                  />
                  <span>
                    Email
                    <span className="sr-only min-[400px]:not-sr-only">
                      {" "}
                      &amp; Password
                    </span>
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="mobile"
                  className="group h-full min-w-0 gap-1.5 rounded-[9px] px-2 text-[13.5px] font-semibold whitespace-nowrap text-[#475569] transition-[background-color,color,box-shadow] duration-150 data-[state=active]:border data-[state=active]:border-[#e2e8f0] data-[state=active]:bg-white data-[state=active]:font-bold data-[state=active]:text-[#0f172a] data-[state=active]:shadow-[0_2px_4px_rgba(15,23,42,0.06)] sm:gap-2 sm:rounded-[10px] sm:px-3 sm:text-[15px] dark:text-[#a8b8cc] dark:data-[state=active]:border-[#243247] dark:data-[state=active]:bg-[#121b29] dark:data-[state=active]:text-[#f1f5f9]"
                >
                  <Smartphone
                    aria-hidden="true"
                    strokeWidth={1.8}
                    className="size-3.5 shrink-0 text-[#64748b] transition-colors group-data-[state=active]:text-[#006fbc] sm:size-4 dark:text-[#8899ae] dark:group-data-[state=active]:text-[#3da3ee]"
                  />
                  <span>Mobile OTP</span>
                </TabsTrigger>
              </TabsList>
            )}

            <TabsContent value="mobile" className="mt-0">
              {!smsEnabled ? (
                <div className="flex flex-col gap-3 rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-5 text-center dark:border-[#243247] dark:bg-[#0d1520]">
                  <p className="text-[15.5px] font-bold text-[#0f172a] dark:text-[#f1f5f9]">
                    Mobile SMS OTP is currently unavailable
                  </p>
                  <p className="text-[14px] font-medium text-[#475569] dark:text-[#a8b8cc]">
                    Please sign in with your Email &amp; Password to access your
                    account immediately.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab("password")}
                    className="mx-auto h-10 rounded-[10px] bg-[#006fbc] px-4 font-bold text-white hover:bg-[#005fa3] dark:bg-[#3da3ee] dark:text-[#061124]"
                  >
                    Use Email &amp; Password
                  </Button>
                </div>
              ) : otpStep === "phone" ? (
                <form
                  onSubmit={phoneForm.handleSubmit(onRequestOtp)}
                  noValidate
                  className="flex flex-col gap-[19px]"
                >
                  <FieldGroup className="gap-[19px]">
                    <Field
                      data-invalid={
                        Boolean(phoneForm.formState.errors.phone) || undefined
                      }
                      data-disabled={
                        phoneForm.formState.isSubmitting || undefined
                      }
                    >
                      <FieldLabel htmlFor="phone" className={LOGIN_LABEL_CLASS}>
                        Mobile number
                      </FieldLabel>
                      <PhoneInput
                        id="phone"
                        dialCode={dialCode}
                        onDialCodeChange={setDialCode}
                        value={rawPhone}
                        disabled={phoneForm.formState.isSubmitting}
                        aria-invalid={Boolean(phoneForm.formState.errors.phone)}
                        className="h-[52px] rounded-[13px] border-[#cbd5e1] bg-white focus-within:border-[#006fbc] focus-within:ring-[3px] focus-within:ring-[#006fbc]/11 sm:h-[56px] dark:border-[#33445c] dark:bg-[#0d1520] dark:focus-within:border-[#3da3ee] dark:focus-within:ring-[#3da3ee]/16"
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
                    className={LOGIN_BUTTON_CLASS}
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
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#c9e1fa] bg-[#e3f1ff] px-3.5 py-3 text-[14px] dark:border-[#27466e] dark:bg-[#163052]">
                    <span className="inline-flex min-w-0 items-center gap-2 font-bold text-[#0f172a] dark:text-[#f1f5f9]">
                      <Smartphone
                        aria-hidden="true"
                        strokeWidth={1.9}
                        className="size-4 shrink-0 text-[#006fbc] dark:text-[#3da3ee]"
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
                      className="h-auto shrink-0 p-0 text-[13.5px] font-extrabold text-[#0067b2] dark:text-[#7dc1ff]"
                    >
                      Change
                    </Button>
                  </div>

                  {devOtp && (
                    <Alert className="flex flex-wrap items-center justify-between gap-2 bg-[#e3f1ff] py-2.5 text-sm dark:bg-[#163052]">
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
                        className="h-auto p-0 text-xs font-bold text-[#0067b2] dark:text-[#7dc1ff]"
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
                        <FieldLabel htmlFor="otp" className={LOGIN_LABEL_CLASS}>
                          6-digit verification code
                        </FieldLabel>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={handleResendOtp}
                          disabled={resendingOtp || resendCooldownSec > 0}
                          className="h-auto gap-1.5 p-0 text-[12.5px] font-bold text-[#64748b] hover:text-[#0067b2] dark:text-[#8899ae] dark:hover:text-[#7dc1ff]"
                        >
                          <RefreshCw
                            aria-hidden="true"
                            strokeWidth={1.9}
                            className={`size-3.5 ${resendingOtp ? "animate-spin" : ""}`}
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
                            <InputOTPGroup className="grid w-full grid-cols-6 gap-1.5 sm:gap-2.5">
                              {[0, 1, 2, 3, 4, 5].map((index) => (
                                <InputOTPSlot
                                  key={index}
                                  index={index}
                                  className="h-12 w-full rounded-[10px] border border-[#cbd5e1] bg-white text-lg font-extrabold text-[#0f172a] transition-[border-color,background-color,box-shadow] duration-150 first:rounded-l-[10px] first:border-l last:rounded-r-[10px] data-[filled=true]:border-[#8ac1f7] data-[filled=true]:bg-[#e3f1ff] data-[active=true]:z-10 data-[active=true]:border-[1.75px] data-[active=true]:border-[#006fbc] data-[active=true]:bg-white data-[active=true]:ring-[3px] data-[active=true]:ring-[#006fbc]/12 min-[400px]:h-13 min-[400px]:rounded-xl min-[400px]:text-xl min-[400px]:first:rounded-l-xl min-[400px]:last:rounded-r-xl sm:h-15 sm:text-2xl dark:border-[#33445c] dark:bg-[#0d1520] dark:text-[#f1f5f9] dark:data-[filled=true]:border-[#3da3ee]/50 dark:data-[filled=true]:bg-[#163052] dark:data-[active=true]:border-[#3da3ee] dark:data-[active=true]:bg-[#0d1520] dark:data-[active=true]:ring-[#3da3ee]/16"
                                />
                              ))}
                            </InputOTPGroup>
                          </InputOTP>
                        )}
                      />
                      <p className="pl-0.5 text-[12.5px] leading-snug font-semibold text-[#64748b] dark:text-[#8899ae]">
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
                    className={LOGIN_BUTTON_CLASS}
                    disabled={otpForm.formState.isSubmitting}
                  >
                    {otpForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {otpForm.formState.isSubmitting
                      ? "Verifying..."
                      : "Verify & Sign In"}
                  </Button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("password")
                      setOtpStep("phone")
                      setServerError("")
                    }}
                    className="mx-auto inline-flex items-center justify-center gap-2 text-[14px] font-bold text-[#0067b2] underline-offset-4 hover:underline dark:text-[#7dc1ff]"
                  >
                    <Mail
                      aria-hidden="true"
                      strokeWidth={1.9}
                      className="size-4 shrink-0"
                    />
                    <span>Use Email &amp; Password instead</span>
                  </button>

                  <p className="inline-flex items-center justify-center gap-1.5 pb-1 text-[13px] font-semibold text-[#64748b] sm:pb-3 dark:text-[#8899ae]">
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
                className="flex flex-col gap-[19px]"
              >
                <FieldGroup className="gap-[19px]">
                  <Field
                    className="gap-2"
                    data-invalid={
                      Boolean(passwordForm.formState.errors.email) || undefined
                    }
                    data-disabled={
                      passwordForm.formState.isSubmitting || undefined
                    }
                  >
                    <FieldLabel htmlFor="email" className={LOGIN_LABEL_CLASS}>
                      Email Address
                    </FieldLabel>
                    <div className="group/email relative">
                      <Mail
                        aria-hidden="true"
                        strokeWidth={1.8}
                        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#94a3b8] transition-colors group-focus-within/email:text-[#006fbc] dark:text-[#64748b] dark:group-focus-within/email:text-[#3da3ee]"
                      />
                      <input
                        id="email"
                        type="email"
                        placeholder="student@vittimul.com"
                        autoComplete="email"
                        disabled={passwordForm.formState.isSubmitting}
                        aria-invalid={Boolean(
                          passwordForm.formState.errors.email
                        )}
                        className={LOGIN_INPUT_WITH_ICON_CLASS}
                        {...passwordForm.register("email")}
                      />
                    </div>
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
                        className={LOGIN_LABEL_CLASS}
                      >
                        Password
                      </FieldLabel>
                      <Link
                        href="/forgot-password"
                        className="text-[14px] leading-[1.25] font-bold text-[#0067b2] underline-offset-4 hover:underline sm:text-[14.5px] dark:text-[#7dc1ff]"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="group/pw relative">
                      <Lock
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-[#94a3b8] transition-colors group-focus-within/pw:text-[#006fbc] dark:text-[#64748b] dark:group-focus-within/pw:text-[#3da3ee]"
                      />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        disabled={passwordForm.formState.isSubmitting}
                        aria-invalid={Boolean(
                          passwordForm.formState.errors.password
                        )}
                        className={LOGIN_PASSWORD_INPUT_CLASS}
                        {...passwordForm.register("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="absolute top-1/2 right-2 inline-flex min-h-9 -translate-y-1/2 items-center gap-1.5 rounded-[8px] bg-[#eef2f6] px-[11px] py-[7px] text-[13.5px] leading-[1.15] font-bold text-[#475569] transition-colors duration-150 hover:bg-[#e3f1ff] hover:text-[#0067b2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006fbc] sm:right-2.5 sm:min-h-0 dark:bg-[#1a2536] dark:text-[#a8b8cc] dark:hover:bg-[#163052] dark:hover:text-[#7dc1ff]"
                      >
                        {showPassword ? (
                          <EyeOff
                            aria-hidden="true"
                            strokeWidth={1.8}
                            className="size-[15px] shrink-0"
                          />
                        ) : (
                          <Eye
                            aria-hidden="true"
                            strokeWidth={1.8}
                            className="size-[15px] shrink-0"
                          />
                        )}
                        <span>{showPassword ? "Hide" : "Show"}</span>
                      </button>
                    </div>
                    <FieldError
                      errors={[passwordForm.formState.errors.password]}
                      className="pl-0.5"
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  size="lg"
                  className={LOGIN_BUTTON_CLASS}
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
          <p className="inline-flex items-center justify-center gap-[7px] text-[12.5px] leading-[1.25] font-semibold text-[#64748b] sm:text-[13px] dark:text-[#8899ae]">
            <ShieldCheck
              aria-hidden="true"
              strokeWidth={1.85}
              className="size-[15px] shrink-0 text-[#047857] dark:text-[#34d399]"
            />
            <span>Protected with encrypted session and lockout security</span>
          </p>
          <div aria-hidden="true" className="h-px w-full bg-[#e2e8f0] dark:bg-[#243247]" />
          <p className="text-[15px] leading-[1.25] font-semibold text-[#475569] sm:text-[15.5px] dark:text-[#a8b8cc]">
            New to Vittimul?{" "}
            <Link
              href="/register"
              className="font-extrabold text-[#0067b2] underline-offset-4 hover:underline dark:text-[#7dc1ff]"
            >
              Create an account
            </Link>
          </p>
        </CardFooter>
      )}
    </Card>
  )
}
