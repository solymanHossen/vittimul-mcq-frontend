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
import { useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  KeyRound,
  ArrowRight,
  CheckCircle2,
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
  const callbackUrl = sanitizeCallbackUrl(
    params.get("callbackUrl"),
    "/dashboard"
  )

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
      router.push(callbackUrl)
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
      router.push(callbackUrl)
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
    <Card className="w-full gap-6 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-1.5 p-0 text-left">
        <CardTitle
          role="heading"
          aria-level={1}
          className="text-2xl font-semibold tracking-tight sm:text-[28px]"
        >
          Welcome to Vittimul
        </CardTitle>
        <CardDescription className="text-sm leading-relaxed">
          Sign in to continue your preparation.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5 p-0">
        {isRegistered && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-medium">
              Account created successfully! You can now log in.
            </AlertDescription>
          </Alert>
        )}

        {isVerified && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-medium">
              Email verified successfully! Sign in to access your dashboard.
            </AlertDescription>
          </Alert>
        )}

        {isReset && (
          <Alert className="bg-success-subtle text-success">
            <CheckCircle2 className="size-4" />
            <AlertDescription className="text-sm font-medium">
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
          className="flex flex-col gap-5"
        >
          <TabsList className="grid min-h-11 w-full grid-cols-2 rounded-full bg-secondary/80 p-1">
            <TabsTrigger
              value="mobile"
              className="rounded-full text-xs font-medium data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs sm:text-sm"
            >
              Mobile OTP
            </TabsTrigger>
            <TabsTrigger
              value="password"
              className="rounded-full text-xs font-medium data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs sm:text-sm"
            >
              Email &amp; Password
            </TabsTrigger>
          </TabsList>

          <TabsContent value="mobile" className="mt-0">
            {otpStep === "phone" ? (
              <form
                onSubmit={phoneForm.handleSubmit(onRequestOtp)}
                noValidate
                className="flex flex-col gap-5"
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor="phone" className="pl-1 text-sm font-medium">
                    Mobile Number
                  </Label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="01700000001"
                      autoComplete="tel"
                      className="h-11 rounded-[12px] pr-4 pl-10 text-base"
                      aria-invalid={Boolean(phoneForm.formState.errors.phone)}
                      {...phoneForm.register("phone")}
                    />
                  </div>
                  {phoneForm.formState.errors.phone && (
                    <p className="pl-2 text-xs text-destructive" role="alert">
                      {phoneForm.formState.errors.phone.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full rounded-full text-base font-medium"
                  disabled={phoneForm.formState.isSubmitting}
                >
                  {phoneForm.formState.isSubmitting
                    ? "Sending OTP..."
                    : "Login"}
                  {!phoneForm.formState.isSubmitting && (
                    <ArrowRight data-icon="inline-end" />
                  )}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={otpForm.handleSubmit(onVerifyOtp)}
                noValidate
                className="flex flex-col gap-5"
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
                  <Alert className="flex flex-wrap items-center justify-between gap-2 bg-secondary py-2.5 text-xs">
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
                    <Label htmlFor="otp" className="text-sm font-medium">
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
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••••"
                      autoComplete="one-time-code"
                      className="h-11 rounded-[12px] pr-4 pl-10 text-base font-semibold tracking-[0.28em] sm:tracking-[0.35em]"
                      aria-invalid={Boolean(otpForm.formState.errors.otp)}
                      {...otpForm.register("otp")}
                    />
                  </div>
                  {otpForm.formState.errors.otp && (
                    <p className="pl-2 text-xs text-destructive" role="alert">
                      {otpForm.formState.errors.otp.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full rounded-full text-base font-medium"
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
                <Label htmlFor="email" className="pl-1 text-sm font-medium">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="student@vittimul.com"
                    autoComplete="email"
                    className="h-11 rounded-[12px] pr-4 pl-10 text-base"
                    aria-invalid={Boolean(passwordForm.formState.errors.email)}
                    {...passwordForm.register("email")}
                  />
                </div>
                {passwordForm.formState.errors.email && (
                  <p className="pl-2 text-xs text-destructive" role="alert">
                    {passwordForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <Label htmlFor="password" className="text-sm font-medium">
                    Password
                  </Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="h-11 rounded-[12px] pr-11 pl-10 text-base"
                    aria-invalid={Boolean(
                      passwordForm.formState.errors.password
                    )}
                    {...passwordForm.register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {passwordForm.formState.errors.password && (
                  <p className="pl-2 text-xs text-destructive" role="alert">
                    {passwordForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                className="mt-1 h-12 w-full rounded-full text-base font-medium"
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
          <span className="shrink-0 text-xs font-medium text-muted-foreground">
            Other Options
          </span>
          <Separator className="flex-1" />
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() =>
            setOauthNotice(
              "Google sign-in is not configured in this environment yet. Please use Mobile OTP or Email & Password."
            )
          }
          className="h-12 w-full rounded-full text-base font-medium"
        >
          <GoogleIcon />
          Login with Google
        </Button>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-3 border-0 bg-transparent p-0 text-center">
        <p className="text-sm text-muted-foreground">
          Don&apos;t have an account yet?{" "}
          <Link
            href="/register"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Register now
          </Link>
        </p>
      </CardFooter>
    </Card>
  )
}
