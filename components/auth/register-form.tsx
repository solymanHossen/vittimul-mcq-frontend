"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Lock, Mail, RefreshCw, Smartphone, User } from "lucide-react"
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
import { useSyncAuthShowcase } from "@/components/auth/auth-shell"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import {
  AUTH_BUTTON_CLASS,
  AUTH_CARD_CLASS,
  AUTH_DESCRIPTION_CLASS,
  AUTH_DIVIDER_CLASS,
  AUTH_FOOTER_LINK_CLASS,
  AUTH_INFO_BANNER_CLASS,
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
  PasswordPolicyPills,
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
    control,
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

  const watchedPassword = useWatch({ control, name: "password" }) ?? ""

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

  const isMobileOtpStep = activeTab === "mobile" && mobileStep === "otp"
  useSyncAuthShowcase(
    activeTab === "mobile" ? "register-mobile" : "register-email"
  )

  return (
    <Card className={AUTH_CARD_CLASS}>
      <CardHeader className="flex flex-col items-start gap-3 p-0 text-left sm:gap-3.5">
        <AuthCardLogoMark />
        <div className="flex flex-col gap-1.5">
          <CardTitle role="heading" aria-level={1} className={AUTH_TITLE_CLASS}>
            {isMobileOtpStep ? "Enter 6-digit code" : "Start preparing today"}
          </CardTitle>
          <CardDescription className={AUTH_DESCRIPTION_CLASS}>
            {isMobileOtpStep
              ? "Verify your mobile number to activate your account."
              : activeTab === "mobile"
                ? "Register quickly with your Bangladesh mobile number."
                : "Create your account to begin structured exam prep."}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-5 p-0 sm:gap-6">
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
          className="flex flex-col gap-5 sm:gap-6"
        >
          {!isMobileOtpStep && (
            <TabsList className={AUTH_TAB_LIST_CLASS}>
              <TabsTrigger value="email" className={AUTH_TAB_TRIGGER_CLASS}>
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
              <TabsTrigger value="mobile" className={AUTH_TAB_TRIGGER_CLASS}>
                <Smartphone
                  aria-hidden="true"
                  strokeWidth={1.8}
                  className="size-3.5 shrink-0 text-[#64748b] transition-colors group-data-[state=active]:text-[#006fbc] sm:size-4 dark:text-[#8899ae] dark:group-data-[state=active]:text-[#3da3ee]"
                />
                <span>Mobile OTP</span>
              </TabsTrigger>
            </TabsList>
          )}

          <TabsContent value="email" className="mt-0">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="flex flex-col gap-5"
            >
              <FieldGroup className="gap-4">
                <Field
                  className="gap-2"
                  data-invalid={Boolean(errors.name) || undefined}
                  data-disabled={isSubmitting || undefined}
                >
                  <FieldLabel htmlFor="name" className={AUTH_LABEL_CLASS}>
                    Full name
                  </FieldLabel>
                  <AuthInlineInput
                    id="name"
                    placeholder="Your full name"
                    autoComplete="name"
                    disabled={isSubmitting}
                    icon={<User />}
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                  <FieldError errors={[errors.name]} className="pl-0.5" />
                </Field>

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
                    placeholder="name@example.com"
                    autoComplete="email"
                    disabled={isSubmitting}
                    icon={<Mail />}
                    aria-invalid={Boolean(errors.email)}
                    {...register("email")}
                  />
                  <FieldError errors={[errors.email]} className="pl-0.5" />
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                  <Field
                    className="gap-2"
                    data-invalid={Boolean(errors.password) || undefined}
                    data-disabled={isSubmitting || undefined}
                  >
                    <FieldLabel htmlFor="password" className={AUTH_LABEL_CLASS}>
                      Password
                    </FieldLabel>
                    <AuthInlineInput
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Min. 8 chars"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      icon={<Lock />}
                      className="pr-24 sm:pr-12"
                      endAdornment={
                        <AuthShowHidePill
                          compactFromSm
                          visible={showPassword}
                          onToggle={() => setShowPassword((prev) => !prev)}
                        />
                      }
                      aria-invalid={Boolean(errors.password)}
                      {...register("password")}
                    />
                    <FieldError errors={[errors.password]} className="pl-0.5" />
                  </Field>

                  <Field
                    className="gap-2"
                    data-invalid={Boolean(errors.confirmPassword) || undefined}
                    data-disabled={isSubmitting || undefined}
                  >
                    <FieldLabel
                      htmlFor="confirmPassword"
                      className={AUTH_LABEL_CLASS}
                    >
                      Confirm password
                    </FieldLabel>
                    <AuthInlineInput
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      placeholder="Re-enter"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      icon={<Lock />}
                      aria-invalid={Boolean(errors.confirmPassword)}
                      {...register("confirmPassword")}
                    />
                    <FieldError
                      errors={[errors.confirmPassword]}
                      className="pl-0.5"
                    />
                  </Field>
                </div>

                <PasswordPolicyPills password={watchedPassword} />
              </FieldGroup>

              <Button
                type="submit"
                size="lg"
                className={AUTH_BUTTON_CLASS}
                disabled={isSubmitting}
              >
                {isSubmitting && <Spinner data-icon="inline-start" />}
                {isSubmitting ? "Creating account..." : "Create Account"}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="mobile" className="mt-0">
            {!smsEnabled ? (
              <div className="flex flex-col gap-3 rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-5 text-center dark:border-[#243247] dark:bg-[#0d1520]">
                <p className="text-[15.5px] font-bold text-[#0f172a] dark:text-[#f1f5f9]">
                  Mobile SMS OTP is currently unavailable
                </p>
                <p className="text-[14px] font-medium text-[#475569] dark:text-[#a8b8cc]">
                  Create your account with Email &amp; Password to receive your
                  6-digit verification code right away.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveTab("email")}
                  className="mx-auto h-10 rounded-[10px] bg-[#006fbc] px-4 font-bold text-white hover:bg-[#005fa3] dark:bg-[#3da3ee] dark:text-[#061124]"
                >
                  Use Email &amp; Password
                </Button>
              </div>
            ) : mobileStep === "details" ? (
              <form
                onSubmit={mobileRequestForm.handleSubmit(onMobileRequestOtp)}
                noValidate
                className="flex flex-col gap-5"
              >
                <FieldGroup className="gap-4">
                  <Field
                    className="gap-2"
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
                    <AuthInlineInput
                      id="register-mobile-name"
                      placeholder="Your full name"
                      autoComplete="name"
                      aria-invalid={
                        Boolean(mobileRequestForm.formState.errors.name) ||
                        undefined
                      }
                      disabled={mobileRequestForm.formState.isSubmitting}
                      icon={<User />}
                      {...mobileRequestForm.register("name")}
                    />
                    <FieldError
                      errors={[mobileRequestForm.formState.errors.name]}
                      className="pl-0.5"
                    />
                  </Field>

                  <Field
                    className="gap-2"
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
                          className={AUTH_PHONE_INPUT_CLASS}
                          onValueChange={(raw) => {
                            field.onChange(raw)
                          }}
                        />
                      )}
                    />
                    <p className="pl-0.5 text-[12.5px] leading-snug font-semibold text-[#64748b] dark:text-[#8899ae]">
                      Supports English and বাংলা digits (0-9 / ০-৯)
                    </p>
                    <FieldError
                      errors={[mobileRequestForm.formState.errors.rawPhone]}
                      className="pl-0.5"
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
                    : "Send Verification Code"}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={mobileVerifyForm.handleSubmit(onMobileVerifyOtp)}
                noValidate
                className="flex flex-col gap-5"
              >
                <div className={`${AUTH_INFO_BANNER_CLASS} justify-between`}>
                  <span className="inline-flex min-w-0 items-center gap-2 text-[#0f172a] dark:text-[#f1f5f9]">
                    <Smartphone
                      aria-hidden="true"
                      strokeWidth={1.9}
                      className="size-4 shrink-0 text-[#006fbc] dark:text-[#3da3ee]"
                    />
                    <span className="truncate font-bold">
                      Sent to {maskedPhone || verifiedPhone}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileStep("details")
                      setServerError("")
                      setDevOtp("")
                    }}
                    className="shrink-0 text-[13.5px] font-extrabold text-[#0067b2] underline-offset-4 hover:underline dark:text-[#7dc1ff]"
                  >
                    Change
                  </button>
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
                        mobileVerifyForm.setValue("otp", devOtp, {
                          shouldValidate: true,
                        })
                      }
                      className="h-auto p-0 text-xs font-bold text-[#0067b2] dark:text-[#7dc1ff]"
                    >
                      Fill OTP
                    </Button>
                  </Alert>
                )}

                <Field
                  className="gap-2.5"
                  data-invalid={
                    Boolean(mobileVerifyForm.formState.errors.otp) || undefined
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
                    <FieldLabel
                      htmlFor="register-otp"
                      className={AUTH_LABEL_CLASS}
                    >
                      6-digit verification code
                    </FieldLabel>
                    <button
                      type="button"
                      onClick={handleResendMobileOtp}
                      disabled={resendingOtp || resendCooldownSec > 0}
                      className="inline-flex min-h-8 items-center gap-1.5 text-[12.5px] font-bold text-[#64748b] transition-colors hover:text-[#0067b2] disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-0 dark:text-[#8899ae] dark:hover:text-[#7dc1ff]"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        strokeWidth={1.9}
                        className={`size-3.5 ${resendingOtp ? "animate-spin" : ""}`}
                      />
                      <span>
                        {resendingOtp
                          ? "Sending..."
                          : resendCooldownSec > 0
                            ? `Resend in ${resendCooldownSec}s`
                            : "Resend"}
                      </span>
                    </button>
                  </div>
                  <Controller
                    name="otp"
                    control={mobileVerifyForm.control}
                    render={({ field }) => (
                      <InputOTP
                        id="register-otp"
                        maxLength={6}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={field.value}
                        onChange={field.onChange}
                        disabled={mobileVerifyForm.formState.isSubmitting}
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
                </Button>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent px-0 pt-0 pb-6 text-center sm:gap-5 sm:pb-10">
        <div aria-hidden="true" className={AUTH_DIVIDER_CLASS} />
        <p className="text-[15px] leading-[1.25] font-semibold text-[#475569] sm:text-[15.5px] dark:text-[#a8b8cc]">
          Already have an account?{" "}
          <Link href="/login" className={AUTH_FOOTER_LINK_CLASS}>
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  )
}
