"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import api, { ApiError } from "@/lib/api"
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validators"
import { Button } from "@/components/ui/button"
import {
  AuthInput,
  AUTH_BUTTON_CLASS,
  AUTH_EYEBROW_CLASS,
  AUTH_TITLE_ACCENT_CLASS,
  AUTH_TITLE_ACCENT_STYLE,
  AUTH_TITLE_BASE_STYLE,
  AUTH_TITLE_CLASS,
  PasswordVisibilityToggle,
} from "@/components/auth/auth-input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Lock, ArrowLeft, ShieldCheck } from "lucide-react"

interface ResetPasswordFormProps {
  token: string
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token,
      password: "",
      confirmPassword: "",
    },
  })

  useEffect(() => {
    setValue("token", token)
  }, [token, setValue])

  if (!token) {
    return (
      <Card className="w-full gap-7 rounded-none border-0 bg-transparent p-0 text-left shadow-none">
        <CardHeader className="gap-3 p-0">
          <CardTitle
            role="heading"
            aria-level={1}
            style={AUTH_TITLE_BASE_STYLE}
            className={AUTH_TITLE_CLASS}
          >
            লিংকটি আর কার্যকর নেই
          </CardTitle>
          <CardDescription className="text-base leading-[1.75] text-foreground/70 sm:text-lg">
            এই পাসওয়ার্ড রিসেট লিংকটি মেয়াদোত্তীর্ণ বা ভুল। নতুন একটি লিংক চেয়ে নিন।
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-start border-0 bg-transparent p-0">
          <Button asChild size="lg" className={AUTH_BUTTON_CLASS}>
            <Link href="/forgot-password">নতুন লিংক চান</Link>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError("")
    try {
      await api.post("/auth/reset-password", {
        token: values.token,
        password: values.password,
      })
      router.push("/login?reset=true")
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message)
      } else {
        setServerError("Password reset failed or the link has expired.")
      }
    }
  }

  return (
    <Card className="w-full gap-6 rounded-none border-0 bg-transparent p-0 shadow-none">
      <CardHeader className="flex flex-col gap-2.5 p-0 text-left">
        <span className={AUTH_EYEBROW_CLASS}>
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          <span>নিরাপত্তা আপডেট</span>
        </span>
        <CardTitle
          role="heading"
          aria-level={1}
          style={AUTH_TITLE_BASE_STYLE}
          className={AUTH_TITLE_CLASS}
        >
          নতুন পাসওয়ার্ড{" "}
          <span
            style={AUTH_TITLE_ACCENT_STYLE}
            className={AUTH_TITLE_ACCENT_CLASS}
          >
            তৈরি করুন
          </span>
        </CardTitle>
        <CardDescription className="text-base leading-[1.75] text-foreground/70 sm:text-lg">
          একটি শক্তিশালী নতুন পাসওয়ার্ড দিন, যাতে আপনার অ্যাকাউন্ট সুরক্ষিত থাকে।
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <input type="hidden" {...register("token")} />

        <CardContent className="flex flex-col gap-5 p-0">
          {serverError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4">
            <div className="flex flex-col gap-2">
              <Label
                htmlFor="password"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                নতুন পাসওয়ার্ড
              </Label>
              <AuthInput
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="কমপক্ষে ৮ অক্ষর"
                autoComplete="new-password"
                icon={<Lock />}
                endAdornment={
                  <PasswordVisibilityToggle
                    visible={showPassword}
                    onToggle={() => setShowPassword((prev) => !prev)}
                  />
                }
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
              {errors.password && (
                <p className="pl-1 text-sm text-destructive" role="alert">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label
                htmlFor="confirmPassword"
                className="pl-1 text-[15px] font-bold sm:text-base"
              >
                নতুন পাসওয়ার্ড নিশ্চিত করুন
              </Label>
              <AuthInput
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                placeholder="আবার লিখুন"
                autoComplete="new-password"
                icon={<Lock />}
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="pl-1 text-sm text-destructive" role="alert">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-4 border-0 bg-transparent p-0">
          <Button
            type="submit"
            size="lg"
            className={AUTH_BUTTON_CLASS}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "পাসওয়ার্ড বদলানো হচ্ছে..."
              : "নতুন পাসওয়ার্ড সংরক্ষণ করুন"}
          </Button>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground sm:text-base"
          >
            <ArrowLeft className="size-4" />
            লগ ইন পাতায় ফিরে যান
          </Link>
        </CardFooter>
      </form>
    </Card>
  )
}
