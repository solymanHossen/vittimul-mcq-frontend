"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import {
  loginSchema,
  mobileOtpRequestSchema,
  mobileOtpVerifySchema,
  type LoginInput,
  type MobileOtpRequestInput,
  type MobileOtpVerifyInput,
} from "@/lib/validators"
import { sanitizeCallbackUrl } from "@/lib/security"
import { getDefaultWorkspaceRoute } from "@/auth.config"
import { useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"
import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_SECONDARY_BUTTON_CLASS,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
  PasswordVisibilityToggle,
} from "@/components/auth/auth-input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"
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
  Lock,
  Mail,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
} from "lucide-react"

interface LoginResponse {
  user: SafeUser
  accessToken: string
}

interface OtpRequestResponse {
  phone: string
  expiresInSeconds: number
  devOtp?: string
}

type AuthTab = "mobile" | "password"

function GoogleIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        className="fill-brand-google-blue"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        className="fill-brand-google-green"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        className="fill-brand-google-yellow"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        className="fill-brand-google-red"
      />
    </svg>
  )
}

export function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { setUser } = useAuth()
  const [activeTab, setActiveTab] = useState<AuthTab>("mobile")
  const [serverError, setServerError] = useState("")
  const [oauthNotice, setOauthNotice] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const [otpStep, setOtpStep] = useState<"phone" | "otp">("phone")
  const [verifiedPhone, setVerifiedPhone] = useState("")
  const [devOtp, setDevOtp] = useState("")
  const [resendingOtp, setResendingOtp] = useState(false)

  const isRegistered = params.get("registered") === "true"
  const isVerified = params.get("verified") === "true"
  const isReset = params.get("reset") === "true"
  const prefilledEmail = params.get("email") ?? ""
  const rawCallbackUrl = params.get("callbackUrl")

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

  const onPasswordSubmit = async (values: LoginInput) => {
    setServerError("")
    setOauthNotice("")
    try {
      const { data } = await api.post<LoginResponse>("/auth/login", values)
      setUser(data.user)
      router.push(resolveDestination(data.user.role))
      router.refresh()
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Unable to sign in right now. Please try again.")
      }
    }
  }

  const onRequestOtp = async (values: MobileOtpRequestInput) => {
    setServerError("")
    setOauthNotice("")
    try {
      const { data } = await api.post<OtpRequestResponse>(
        "/auth/otp/request",
        values
      )
      setVerifiedPhone(data.phone)
      setDevOtp(data.devOtp ?? "")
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
    setOauthNotice("")
    try {
      const { data } = await api.post<LoginResponse>("/auth/otp/verify", values)
      setUser(data.user)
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

  const handleResendOtp = async () => {
    if (!verifiedPhone || resendingOtp) return
    setServerError("")
    setResendingOtp(true)
    try {
      const { data } = await api.post<OtpRequestResponse>("/auth/otp/request", {
        phone: verifiedPhone,
      })
      setDevOtp(data.devOtp ?? "")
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
    <Card className="w-full gap-5 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col items-center gap-2.5 p-0 text-center">
        <Link
          href="/"
          aria-label="Vittimul MCQ Home"
          className="mb-1 inline-flex rounded-xl transition-opacity duration-200 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <BrandLogo size="lg" />
        </Link>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          Welcome back
        </CardTitle>
        <CardDescription className="text-base leading-[1.75] text-foreground/70 sm:text-lg">
          Sign in to continue your preparation.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 p-0">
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
          <Alert variant="destructive" role="alert">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}

        {oauthNotice && (
          <Alert className="bg-success-subtle text-success">
            <AlertDescription className="text-xs leading-relaxed">
              {oauthNotice}
            </AlertDescription>
          </Alert>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val as AuthTab)
            setServerError("")
            setOauthNotice("")
          }}
          className="flex flex-col gap-4"
        >
          <TabsList className="grid min-h-14 w-full grid-cols-2 rounded-xl bg-accent/55 p-1">
            <TabsTrigger
              value="mobile"
              className="min-h-12 rounded-lg text-[15px] font-bold text-foreground/65 transition-colors duration-200 data-[state=active]:border data-[state=active]:border-primary/60 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm sm:text-base"
            >
              Mobile OTP
            </TabsTrigger>
            <TabsTrigger
              value="password"
              className="min-h-12 rounded-lg text-[15px] font-bold text-foreground/65 transition-colors duration-200 data-[state=active]:border data-[state=active]:border-primary/60 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm sm:text-base"
            >
              Email &amp; Password
            </TabsTrigger>
          </TabsList>

          <TabsContent value="mobile" className="mt-0">
            {otpStep === "phone" ? (
              <form
                onSubmit={phoneForm.handleSubmit(onRequestOtp)}
                noValidate
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="phone"
                    className="text-[15px] font-bold sm:text-base"
                  >
                    Mobile number
                  </Label>
                  <AuthInput
                    id="phone"
                    type="tel"
                    placeholder="1XXXXXXXXX"
                    autoComplete="tel"
                    icon={
                      <span className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                        <span
                          aria-hidden="true"
                          className="inline-flex size-5 items-center justify-center rounded-[3px] bg-[#006a4e]"
                        >
                          <span className="size-2.5 rounded-full bg-[#f42a41]" />
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className="size-3.5 text-muted-foreground"
                        />
                        <span>+880</span>
                        <span
                          aria-hidden="true"
                          className="h-7 w-px bg-border"
                        />
                      </span>
                    }
                    aria-invalid={Boolean(phoneForm.formState.errors.phone)}
                    {...phoneForm.register("phone", {
                      setValueAs: (value: string) =>
                        /^1\d{9}$/.test(value) ? `0${value}` : value,
                    })}
                  />
                  {phoneForm.formState.errors.phone && (
                    <p className="pl-2 text-sm text-destructive" role="alert">
                      {phoneForm.formState.errors.phone.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className={AUTH_BUTTON_CLASS}
                  disabled={phoneForm.formState.isSubmitting}
                >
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
                className="flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 px-4 py-2.5 text-xs">
                  <span className="text-muted-foreground">
                    OTP sent to{" "}
                    <strong className="font-semibold text-foreground">
                      {verifiedPhone}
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

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <Label htmlFor="otp" className="text-sm font-bold">
                      6-Digit OTP
                    </Label>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={handleResendOtp}
                      disabled={resendingOtp}
                      className="h-auto p-0 text-xs text-muted-foreground"
                    >
                      {resendingOtp ? "Resending..." : "Resend OTP"}
                    </Button>
                  </div>
                  <AuthInput
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="••••••"
                    autoComplete="one-time-code"
                    icon={<KeyRound />}
                    className="font-semibold tracking-[0.28em] sm:tracking-[0.35em]"
                    aria-invalid={Boolean(otpForm.formState.errors.otp)}
                    {...otpForm.register("otp")}
                  />
                  {otpForm.formState.errors.otp && (
                    <p className="pl-2 text-sm text-destructive" role="alert">
                      {otpForm.formState.errors.otp.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className={AUTH_BUTTON_CLASS}
                  disabled={otpForm.formState.isSubmitting}
                >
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
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-2">
                <Label
                  htmlFor="email"
                  className="pl-1 text-[15px] font-bold sm:text-base"
                >
                  Email Address
                </Label>
                <AuthInput
                  id="email"
                  type="email"
                  placeholder="student@vittimul.com"
                  autoComplete="email"
                  icon={<Mail />}
                  aria-invalid={Boolean(passwordForm.formState.errors.email)}
                  {...passwordForm.register("email")}
                />
                {passwordForm.formState.errors.email && (
                  <p className="pl-2 text-sm text-destructive" role="alert">
                    {passwordForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <Label
                    htmlFor="password"
                    className="text-[15px] font-bold sm:text-base"
                  >
                    Password
                  </Label>
                  <Link
                    href="/forgot-password"
                    className="text-sm font-semibold text-muted-foreground hover:text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <AuthInput
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  icon={<Lock />}
                  endAdornment={
                    <PasswordVisibilityToggle
                      visible={showPassword}
                      onToggle={() => setShowPassword((prev) => !prev)}
                    />
                  }
                  aria-invalid={Boolean(passwordForm.formState.errors.password)}
                  {...passwordForm.register("password")}
                />
                {passwordForm.formState.errors.password && (
                  <p className="pl-2 text-sm text-destructive" role="alert">
                    {passwordForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                className={`mt-1 ${AUTH_BUTTON_CLASS}`}
                disabled={passwordForm.formState.isSubmitting}
              >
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

        <div className="flex items-center gap-3 py-1">
          <Separator className="flex-1" />
          <span className="shrink-0 text-sm font-medium text-muted-foreground">
            or
          </span>
          <Separator className="flex-1" />
        </div>

        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() =>
            setOauthNotice(
              "Google sign-in is not configured in this environment yet. Please use Mobile OTP or Email & Password."
            )
          }
          className={AUTH_SECONDARY_BUTTON_CLASS}
        >
          <GoogleIcon />
          Continue with Google
        </Button>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-3 border-0 bg-transparent p-0 text-center">
        <p className="text-[15px] text-muted-foreground sm:text-base">
          New to Vittimul?{" "}
          <Link
            href="/register"
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </CardFooter>
    </Card>
  )
}
