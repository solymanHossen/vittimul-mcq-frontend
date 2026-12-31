"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Controller, useWatch } from "react-hook-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  BarChart3,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { isStaffRole } from "@/auth.config"
import { queryKeys } from "@/lib/query-client"
import { formatPhoneDisplay, normalizePhoneNumber } from "@/lib/phone"
import { buildShortStudentCode } from "@/lib/bangla"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  buildChangePasswordFormSchema,
  phoneRequestFormSchema,
  phoneVerifyFormSchema,
  profileUpdateFormSchema,
  type ChangePasswordFormValues,
  type PhoneRequestFormValues,
  type PhoneVerifyFormValues,
  type ProfileUpdateFormValues,
} from "@/lib/validators/forms"
import { cn, getInitials } from "@/lib/utils"
import { useAuth } from "@/components/auth-provider"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import type { ActiveSessionInfo, SafeUser } from "@/types/auth"
import { PhoneInput } from "@/components/auth/phone-input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

interface AccountSettingsClientProps {
  user: SafeUser
  defaultTab?: "profile" | "security"
}

const EMPTY_SESSIONS: ActiveSessionInfo[] = []

export function AccountSettingsClient({
  user: initialUser,
  defaultTab = "profile",
}: AccountSettingsClientProps) {
  const pathname = usePathname()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { setUser } = useAuth()

  const [fallbackTab, setFallbackTab] = useState<"profile" | "security">(
    defaultTab
  )
  const activeTab: "profile" | "security" =
    pathname === "/settings"
      ? "security"
      : pathname === "/profile"
        ? "profile"
        : fallbackTab
  const [sessionSearch, setSessionSearch] = useState("")

  const [currentUser, setCurrentUser] = useState<SafeUser>(initialUser)
  const hasPassword = currentUser.hasPassword !== false

  const profileForm = useZodForm<ProfileUpdateFormValues>(
    profileUpdateFormSchema,
    {
      defaultValues: {
        name: initialUser.name ?? "",
        email: initialUser.isSyntheticEmail ? "" : initialUser.email,
      },
    }
  )
  const watchedProfileName =
    useWatch({ control: profileForm.control, name: "name" }) ?? ""

  // Phone verification / linking state
  const [editingPhone, setEditingPhone] = useState(false)
  const [normalizedPhone, setNormalizedPhone] = useState("")
  const [phoneOtpStep, setPhoneOtpStep] = useState<"input" | "verify">("input")
  const [phoneDevOtp, setPhoneDevOtp] = useState("")
  const [phoneCooldown, setPhoneCooldown] = useState(0)

  const phoneRequestForm = useZodForm<PhoneRequestFormValues>(
    phoneRequestFormSchema,
    {
      defaultValues: { dialCode: "+880", rawPhone: "" },
    }
  )
  const watchedDialCode =
    useWatch({ control: phoneRequestForm.control, name: "dialCode" }) ?? "+880"
  const watchedRawPhone =
    useWatch({ control: phoneRequestForm.control, name: "rawPhone" }) ?? ""

  const phoneVerifyForm = useZodForm<PhoneVerifyFormValues>(
    phoneVerifyFormSchema,
    {
      defaultValues: { otp: "" },
    }
  )
  const watchedPhoneOtp =
    useWatch({ control: phoneVerifyForm.control, name: "otp" }) ?? ""

  // Password state
  const passwordSchema = useMemo(
    () => buildChangePasswordFormSchema(hasPassword),
    [hasPassword]
  )
  const passwordForm = useZodForm<ChangePasswordFormValues>(passwordSchema, {
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  })
  const watchedNewPassword =
    useWatch({ control: passwordForm.control, name: "newPassword" }) ?? ""

  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)

  // Sessions state
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(
    null
  )
  const [revokingAll, setRevokingAll] = useState(false)

  useEffect(() => {
    if (phoneCooldown <= 0) return
    const t = window.setInterval(() => {
      setPhoneCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(t)
  }, [phoneCooldown])

  const sessionsQuery = useQuery({
    queryKey: queryKeys.authSessions,
    queryFn: async () => {
      const { data } = await api.get<{ sessions: ActiveSessionInfo[] }>(
        "/auth/sessions"
      )
      return data.sessions
    },
  })

  const sessions = sessionsQuery.data ?? EMPTY_SESSIONS

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase()
    if (!q) return sessions
    return sessions.filter(
      (s) =>
        s.deviceName.toLowerCase().includes(q) ||
        s.clientType.toLowerCase().includes(q)
    )
  }, [sessions, sessionSearch])

  const passwordChecks = useMemo(
    () => [
      { label: "8+ characters", ok: watchedNewPassword.length >= 8 },
      { label: "Uppercase letter", ok: /[A-Z]/.test(watchedNewPassword) },
      { label: "Lowercase letter", ok: /[a-z]/.test(watchedNewPassword) },
      { label: "Number", ok: /\d/.test(watchedNewPassword) },
    ],
    [watchedNewPassword]
  )

  const activeChips: ActiveFilterChip[] = []
  if (activeTab === "security" && sessionSearch.trim()) {
    activeChips.push({
      key: "sessionSearch",
      label: `Device: "${sessionSearch.trim()}"`,
      onClear: () => setSessionSearch(""),
    })
  }

  const initials = getInitials(watchedProfileName, currentUser.email)
  const studentCode =
    currentUser.studentCode ?? buildShortStudentCode(currentUser.id)
  const referralCode =
    currentUser.referralCode ?? studentCode.replace("-", "")
  const isStaff = isStaffRole(currentUser.role)

  const handleSaveProfile = async (values: ProfileUpdateFormValues) => {
    profileForm.clearErrors("root")
    try {
      const payload: { name: string; email?: string } = {
        name: values.name.trim(),
      }
      if (currentUser.isSyntheticEmail && values.email.trim()) {
        payload.email = values.email.trim().toLowerCase()
      }
      const { data } = await api.patch<{ user: SafeUser }>("/auth/me", payload)
      setCurrentUser(data.user)
      setUser(data.user)
      toast.success("Profile updated successfully.")
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to update profile."
      profileForm.setError("root", { message: msg })
      toast.error(msg)
    }
  }

  const sendPhoneOtpTo = async (target: string) => {
    phoneRequestForm.clearErrors("root")
    phoneVerifyForm.clearErrors("root")
    try {
      const { data } = await api.post<{
        phone: string
        resendAfterSeconds?: number
        devOtp?: string
      }>("/auth/me/phone/request", { phone: target })
      setNormalizedPhone(data.phone)
      setPhoneDevOtp(data.devOtp ?? "")
      setPhoneCooldown(data.resendAfterSeconds ?? 60)
      phoneVerifyForm.reset({ otp: "" })
      setPhoneOtpStep("verify")
      toast.success("Verification code sent to your mobile number.")
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to send verification code."
      phoneRequestForm.setError("root", { message: msg })
      phoneVerifyForm.setError("root", { message: msg })
      toast.error(msg)
    }
  }

  const handleRequestPhoneOtp = async (values: PhoneRequestFormValues) => {
    const target =
      normalizedPhone || normalizePhoneNumber(values.rawPhone, values.dialCode)
    if (!target) {
      phoneRequestForm.setError("rawPhone", {
        message: "Please enter a valid mobile number.",
      })
      return
    }
    await sendPhoneOtpTo(target)
  }

  const handleVerifyPhoneOtp = async (values: PhoneVerifyFormValues) => {
    phoneVerifyForm.clearErrors("root")
    try {
      const { data } = await api.post<{ user: SafeUser }>(
        "/auth/me/phone/verify",
        { phone: normalizedPhone, otp: values.otp }
      )
      setCurrentUser(data.user)
      setUser(data.user)
      setEditingPhone(false)
      setPhoneOtpStep("input")
      phoneRequestForm.reset({ dialCode: "+880", rawPhone: "" })
      phoneVerifyForm.reset({ otp: "" })
      setPhoneDevOtp("")
      toast.success("Mobile number verified and linked.")
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to verify mobile number."
      phoneVerifyForm.setError("root", { message: msg })
      toast.error(msg)
    }
  }

  const handleChangePassword = async (values: ChangePasswordFormValues) => {
    passwordForm.clearErrors("root")
    try {
      await api.post("/auth/change-password", {
        ...(hasPassword ? { currentPassword: values.currentPassword } : {}),
        newPassword: values.newPassword,
      })
      const nextUser = { ...currentUser, hasPassword: true }
      setCurrentUser(nextUser)
      setUser(nextUser)
      toast.success(
        hasPassword
          ? "Password changed. Other active sessions have been signed out."
          : "Password set successfully."
      )
      passwordForm.reset({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.authSessions })
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to update password."
      passwordForm.setError("root", { message: msg })
      toast.error(msg)
    }
  }

  const phoneBusy =
    phoneRequestForm.formState.isSubmitting ||
    phoneVerifyForm.formState.isSubmitting
  const activePhoneError =
    phoneOtpStep === "verify"
      ? phoneVerifyForm.formState.errors.root?.message
      : phoneRequestForm.formState.errors.root?.message

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId)
    try {
      await api.delete(`/auth/sessions/${sessionId}`)
      toast.success("Device session signed out.")
      void queryClient.invalidateQueries({ queryKey: queryKeys.authSessions })
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to revoke session."
      )
    } finally {
      setRevokingSessionId(null)
    }
  }

  const handleLogoutAll = async () => {
    setRevokingAll(true)
    try {
      await api.post("/auth/logout-all")
      useWorkspaceStore.getState().reset()
      queryClient.clear()
      setUser(null)
      toast.success("Signed out from all devices.")
      router.push("/login")
      router.refresh()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not revoke sessions."
      )
    } finally {
      setRevokingAll(false)
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Account Settings</h1>

      {/* Modern Identity Banner */}
      <section
        aria-label="Account identity"
        className="relative isolate flex flex-col justify-between gap-5 overflow-hidden rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6 lg:flex-row lg:items-center"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 -z-10 h-60 w-80 rounded-full bg-radial from-accent/70 via-accent/20 to-transparent blur-2xl dark:from-primary/15"
        />

        <div className="flex min-w-0 items-center gap-4">
          <Avatar className="size-15 shrink-0 rounded-md after:hidden sm:size-16">
            <AvatarFallback className="rounded-md bg-accent text-lg font-extrabold text-accent-text ring-1 ring-primary/15 sm:text-xl">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-xl leading-snug font-bold tracking-tight text-foreground sm:text-2xl">
                {currentUser.name || "Your Account"}
              </h2>
              <Badge
                variant="accent"
                className="gap-1 px-2 py-0.5 text-xs font-semibold"
              >
                {isStaff ? (
                  <Shield className="size-3" aria-hidden="true" />
                ) : (
                  <User className="size-3" aria-hidden="true" />
                )}
                {currentUser.role === "SUPER_ADMIN"
                  ? "Super Admin"
                  : currentUser.role === "ADMIN"
                    ? "Administrator"
                    : currentUser.role === "TEACHER"
                      ? "Teacher"
                      : currentUser.role === "INSTRUCTOR"
                        ? "Instructor"
                        : currentUser.role === "MODERATOR"
                          ? "Moderator"
                          : "Student"}
              </Badge>
            </div>
            <p className="truncate text-sm font-medium text-muted-foreground">
              {currentUser.phone
                ? formatPhoneDisplay(currentUser.phone)
                : currentUser.email}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {currentUser.phoneVerified && (
                <Badge
                  variant="success"
                  className="gap-1 px-2 py-0.5 text-xs font-semibold"
                >
                  <Phone className="size-3" aria-hidden="true" />
                  Mobile Verified
                </Badge>
              )}
              {currentUser.emailVerified && !currentUser.isSyntheticEmail && (
                <Badge
                  variant="success"
                  className="gap-1 px-2 py-0.5 text-xs font-semibold"
                >
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  Email Verified
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaff ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md border-border bg-surface-elevated px-3.5 text-xs font-bold shadow-2xs hover:border-primary/40 hover:bg-muted/50 sm:text-sm"
            >
              <Link href="/admin">
                <Shield
                  data-icon="inline-start"
                  className="text-accent-text"
                  aria-hidden="true"
                />
                Admin Studio
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md border-border bg-surface-elevated px-3.5 text-xs font-bold shadow-2xs hover:border-primary/40 hover:bg-muted/50 sm:text-sm"
            >
              <Link href="/study-materials">
                <GraduationCap
                  data-icon="inline-start"
                  className="text-accent-text"
                  aria-hidden="true"
                />
                Study Materials
              </Link>
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-md border-border bg-surface-elevated px-3.5 text-xs font-bold shadow-2xs hover:border-primary/40 hover:bg-muted/50 sm:text-sm"
          >
            <Link href="/analytics">
              <BarChart3
                data-icon="inline-start"
                className="text-success"
                aria-hidden="true"
              />
              Analytics
            </Link>
          </Button>
        </div>
      </section>

      {/* Unified Segmented Navigation Toolbar */}
      <FilterToolbar
        aria-label="Account settings navigation"
        chips={activeChips}
        onResetAll={() => setSessionSearch("")}
      >
        <FilterSegmentGroup
          value={activeTab}
          onValueChange={(v) => {
            const nextTab = v as "profile" | "security"
            setFallbackTab(nextTab)
            router.replace(nextTab === "security" ? "/settings" : "/profile", {
              scroll: false,
            })
          }}
          ariaLabel="Account settings sections"
          options={[
            {
              value: "profile",
              label: "Profile & Mobile",
              icon: <User className="size-4" aria-hidden="true" />,
            },
            {
              value: "security",
              label: "Security & Devices",
              count: sessions.length > 0 ? sessions.length : undefined,
              icon: <ShieldCheck className="size-4" aria-hidden="true" />,
            },
          ]}
        />

        {activeTab === "security" && (
          <div className="flex flex-1 sm:max-w-sm xl:justify-end">
            <FilterSearchInput
              value={sessionSearch}
              onChange={setSessionSearch}
              placeholder="Search active devices..."
              ariaLabel="Search active devices"
            />
          </div>
        )}
      </FilterToolbar>

      {activeTab === "profile" ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          {/* Personal Information Card */}
          <section
            aria-label="Personal information"
            className="rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:p-6"
          >
            <form
              onSubmit={profileForm.handleSubmit(handleSaveProfile)}
              noValidate
              className="flex flex-col gap-5"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <User className="size-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg leading-snug font-bold tracking-tight text-foreground sm:text-xl">
                    Personal Information
                  </h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                    Keep your display name and contact details up to date.
                  </p>
                </div>
              </div>

              <div className="border-t border-border/70 pt-5">
                <FieldGroup className="gap-4">
                  {profileForm.formState.errors.root?.message && (
                    <Alert variant="destructive" className="rounded-md">
                      <AlertDescription className="text-sm font-medium">
                        {profileForm.formState.errors.root.message}
                      </AlertDescription>
                    </Alert>
                  )}
                  <Field
                    data-invalid={
                      Boolean(profileForm.formState.errors.name) || undefined
                    }
                  >
                    <FieldLabel
                      htmlFor="profile-name"
                      className="text-sm font-semibold"
                    >
                      Full Name
                    </FieldLabel>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      aria-invalid={
                        Boolean(profileForm.formState.errors.name) || undefined
                      }
                      placeholder="Your display name"
                      className="h-10.5 rounded-md text-sm font-medium"
                      {...profileForm.register("name")}
                    />
                    <FieldError errors={[profileForm.formState.errors.name]} />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(profileForm.formState.errors.email) || undefined
                    }
                  >
                    <FieldLabel
                      htmlFor="profile-email"
                      className="text-sm font-semibold"
                    >
                      Email Address
                    </FieldLabel>
                    {currentUser.isSyntheticEmail ? (
                      <div className="flex flex-col gap-1.5">
                        <Input
                          id="profile-email"
                          type="email"
                          aria-invalid={
                            Boolean(profileForm.formState.errors.email) ||
                            undefined
                          }
                          placeholder="Add an email for account recovery"
                          className="h-10.5 rounded-md text-sm font-medium"
                          {...profileForm.register("email")}
                        />
                        <FieldError
                          errors={[profileForm.formState.errors.email]}
                        />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Your account was created with Mobile OTP. Add an email
                          address anytime for backup access.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <Input
                          id="profile-email"
                          value={currentUser.email}
                          className="h-10.5 rounded-md bg-muted/40 text-sm font-medium text-muted-foreground"
                          disabled
                          readOnly
                        />
                        <p className="text-xs text-muted-foreground">
                          Primary sign-in email cannot be changed directly.
                        </p>
                      </div>
                    )}
                  </Field>
                </FieldGroup>
              </div>

              <div className="flex justify-end border-t border-border/70 pt-4">
                <Button
                  type="submit"
                  size="sm"
                  className="h-10.5 rounded-full px-6 text-sm font-semibold shadow-2xs"
                  disabled={profileForm.formState.isSubmitting}
                >
                  {profileForm.formState.isSubmitting && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Save Changes
                </Button>
              </div>
            </form>
          </section>

          {/* Student ID & Referral Program Card */}
          <section
            aria-label="Student ID and referral program"
            className="grid grid-cols-1 gap-4 rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:grid-cols-2 sm:p-6"
          >
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-border/70 bg-muted/30 p-4">
              <div>
                <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                  Student ID
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-accent-text">
                  {studentCode}
                </p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  সাপোর্ট বা পেমেন্ট ভেরিফিকেশনের সময় এই শর্ট আইডি ব্যবহার করুন।
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!navigator.clipboard?.writeText) {
                    toast.error("ক্লিপবোর্ড সাপোর্ট পাওয়া যায়নি।")
                    return
                  }
                  navigator.clipboard
                    .writeText(studentCode)
                    .then(() =>
                      toast.success(`Student ID ${studentCode} copied!`)
                    )
                    .catch(() =>
                      toast.error("কপি করা যায়নি, অনুগ্রহ করে হাতে কপি করুন।")
                    )
                }}
                className="w-fit rounded-md text-xs font-extrabold"
              >
                Copy Student ID
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-lg border border-primary/20 bg-accent/35 p-4">
              <div>
                <p className="text-xs font-extrabold tracking-wide text-accent-text uppercase">
                  Referral Program
                </p>
                <p className="mt-1 font-mono text-lg font-extrabold text-foreground">
                  Code: {referralCode}
                </p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  বন্ধুদের ইনভাইট করুন — প্রথম সাবস্ক্রিপশনে উভয়েই বোনাস প্রিমিয়াম
                  সুবিধা পাবেন।
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const link =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/register?ref=${referralCode}`
                      : `/register?ref=${referralCode}`
                  if (!navigator.clipboard?.writeText) {
                    toast.error("ক্লিপবোর্ড সাপোর্ট পাওয়া যায়নি।")
                    return
                  }
                  navigator.clipboard
                    .writeText(link)
                    .then(() => toast.success("Referral invite link copied!"))
                    .catch(() =>
                      toast.error("লিংক কপি করা যায়নি, আবার চেষ্টা করুন।")
                    )
                }}
                className="w-fit rounded-md text-xs font-extrabold"
              >
                Copy Referral Link
              </Button>
            </div>
          </section>

          {/* Mobile Number Verification Card */}
          <section
            aria-label="Mobile number verification"
            className="flex flex-col gap-5 rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <Phone className="size-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-lg leading-snug font-bold tracking-tight text-foreground sm:text-xl">
                  Mobile Number
                </h2>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                  Use a verified mobile number for fast 1-tap OTP sign-in on web
                  and mobile.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-border/70 pt-5">
              {activePhoneError && (
                <Alert variant="destructive" className="rounded-md">
                  <AlertDescription className="text-sm font-medium">
                    {activePhoneError}
                  </AlertDescription>
                </Alert>
              )}

              {!editingPhone ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border/70 bg-muted/30 p-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-display text-base font-bold text-foreground tabular-nums sm:text-lg">
                      {currentUser.phone
                        ? formatPhoneDisplay(currentUser.phone)
                        : "No mobile number linked"}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                      {currentUser.phoneVerified
                        ? "Verified for instant OTP sign-in"
                        : "Link and verify your number to sign in faster"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-full border-border/80 bg-surface-elevated px-5 text-sm font-semibold shadow-2xs hover:border-primary/40"
                    onClick={() => {
                      setEditingPhone(true)
                      setPhoneOtpStep("input")
                      phoneRequestForm.clearErrors()
                      phoneVerifyForm.clearErrors()
                    }}
                  >
                    {currentUser.phone ? "Change Number" : "Link Mobile Number"}
                  </Button>
                </div>
              ) : phoneOtpStep === "input" ? (
                <form
                  onSubmit={phoneRequestForm.handleSubmit(
                    handleRequestPhoneOtp
                  )}
                  noValidate
                  className="flex flex-col gap-4"
                >
                  <FieldGroup>
                    <Controller
                      control={phoneRequestForm.control}
                      name="rawPhone"
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid || undefined}>
                          <FieldLabel
                            htmlFor="link-phone-input"
                            className="text-sm font-semibold"
                          >
                            Mobile Number
                          </FieldLabel>
                          <PhoneInput
                            id="link-phone-input"
                            dialCode={watchedDialCode}
                            onDialCodeChange={(code) =>
                              phoneRequestForm.setValue("dialCode", code)
                            }
                            value={field.value}
                            disabled={phoneBusy}
                            onValueChange={(raw, norm) => {
                              field.onChange(raw)
                              setNormalizedPhone(norm)
                            }}
                          />
                          <FieldError errors={[fieldState.error]} />
                        </Field>
                      )}
                    />
                  </FieldGroup>
                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-border/70 pt-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-10 rounded-full px-4 text-sm font-medium"
                      onClick={() => {
                        setEditingPhone(false)
                        phoneRequestForm.clearErrors()
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-10 rounded-full px-5 text-sm font-semibold"
                      disabled={phoneBusy || !watchedRawPhone.trim()}
                    >
                      {phoneBusy && <Spinner data-icon="inline-start" />}
                      Send Verification Code
                    </Button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={phoneVerifyForm.handleSubmit(handleVerifyPhoneOtp)}
                  noValidate
                  className="flex flex-col gap-4"
                >
                  {phoneDevOtp && (
                    <Alert className="flex items-center justify-between rounded-md border-primary/25 bg-accent/45 py-2.5 text-sm">
                      <span className="font-medium">
                        Dev OTP:{" "}
                        <strong className="font-mono font-bold">
                          {phoneDevOtp}
                        </strong>
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-sm font-semibold"
                        onClick={() =>
                          phoneVerifyForm.setValue("otp", phoneDevOtp, {
                            shouldValidate: true,
                          })
                        }
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}
                  <FieldGroup>
                    <Controller
                      control={phoneVerifyForm.control}
                      name="otp"
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid || undefined}>
                          <div className="flex items-center justify-between gap-2">
                            <FieldLabel
                              htmlFor="link-phone-otp"
                              className="text-sm font-semibold"
                            >
                              6-Digit Verification Code
                            </FieldLabel>
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              disabled={phoneBusy || phoneCooldown > 0}
                              onClick={() => {
                                if (normalizedPhone) {
                                  void sendPhoneOtpTo(normalizedPhone)
                                }
                              }}
                              className="h-auto p-0 text-xs font-semibold sm:text-sm"
                            >
                              <RefreshCw
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              {phoneCooldown > 0
                                ? `Resend in ${phoneCooldown}s`
                                : "Resend"}
                            </Button>
                          </div>
                          <div className="flex justify-center pt-2">
                            <InputOTP
                              id="link-phone-otp"
                              maxLength={6}
                              value={field.value}
                              onChange={field.onChange}
                              disabled={phoneBusy}
                            >
                              <InputOTPGroup className="gap-2">
                                {[0, 1, 2, 3, 4, 5].map((idx) => (
                                  <InputOTPSlot key={idx} index={idx} />
                                ))}
                              </InputOTPGroup>
                            </InputOTP>
                          </div>
                          <FieldError errors={[fieldState.error]} />
                        </Field>
                      )}
                    />
                  </FieldGroup>
                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-border/70 pt-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-10 rounded-full px-4 text-sm font-medium"
                      onClick={() => setPhoneOtpStep("input")}
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-10 rounded-full px-5 text-sm font-semibold"
                      disabled={phoneBusy || watchedPhoneOtp.length !== 6}
                    >
                      {phoneBusy && <Spinner data-icon="inline-start" />}
                      Verify &amp; Save
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          {/* Left Column: Password Management + Primary Email */}
          <div className="flex min-w-0 flex-col gap-5">
            <section
              aria-label="Password management"
              className="rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:p-6"
            >
              <form
                onSubmit={passwordForm.handleSubmit(handleChangePassword)}
                noValidate
                className="flex flex-col gap-5"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <KeyRound
                      className="size-5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg leading-snug font-bold tracking-tight text-foreground sm:text-xl">
                      {hasPassword ? "Change Password" : "Set Account Password"}
                    </h2>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                      {hasPassword
                        ? "Changing your password signs out all other active devices."
                        : "Your account currently uses Mobile OTP. Set a password if you also want email/password sign-in."}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border/70 pt-5">
                  <FieldGroup className="gap-4">
                    {passwordForm.formState.errors.root?.message && (
                      <Alert variant="destructive" className="rounded-md">
                        <AlertDescription className="text-sm font-medium">
                          {passwordForm.formState.errors.root.message}
                        </AlertDescription>
                      </Alert>
                    )}
                    {hasPassword && (
                      <Field
                        data-invalid={
                          Boolean(
                            passwordForm.formState.errors.currentPassword
                          ) || undefined
                        }
                      >
                        <FieldLabel
                          htmlFor="current-password"
                          className="text-sm font-semibold"
                        >
                          Current Password
                        </FieldLabel>
                        <div className="relative">
                          <Input
                            id="current-password"
                            type={showCurrentPw ? "text" : "password"}
                            autoComplete="current-password"
                            aria-invalid={
                              Boolean(
                                passwordForm.formState.errors.currentPassword
                              ) || undefined
                            }
                            className="h-10.5 rounded-md pr-10 text-sm font-medium"
                            {...passwordForm.register("currentPassword")}
                          />
                          <button
                            type="button"
                            onClick={() => setShowCurrentPw((v) => !v)}
                            aria-label={
                              showCurrentPw
                                ? "Hide current password"
                                : "Show current password"
                            }
                            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                          >
                            {showCurrentPw ? (
                              <EyeOff className="size-4" aria-hidden="true" />
                            ) : (
                              <Eye className="size-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <FieldError
                          errors={[
                            passwordForm.formState.errors.currentPassword,
                          ]}
                        />
                      </Field>
                    )}
                    <Field
                      data-invalid={
                        Boolean(passwordForm.formState.errors.newPassword) ||
                        undefined
                      }
                    >
                      <FieldLabel
                        htmlFor="new-password"
                        className="text-sm font-semibold"
                      >
                        New Password
                      </FieldLabel>
                      <div className="relative">
                        <Input
                          id="new-password"
                          type={showNewPw ? "text" : "password"}
                          autoComplete="new-password"
                          aria-describedby="new-password-requirements"
                          aria-invalid={
                            Boolean(
                              passwordForm.formState.errors.newPassword
                            ) || undefined
                          }
                          className="h-10.5 rounded-md pr-10 text-sm font-medium"
                          {...passwordForm.register("newPassword")}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPw((v) => !v)}
                          aria-label={
                            showNewPw
                              ? "Hide new password"
                              : "Show new password"
                          }
                          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {showNewPw ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <FieldError
                        errors={[passwordForm.formState.errors.newPassword]}
                      />
                      <ul
                        id="new-password-requirements"
                        className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5"
                      >
                        {passwordChecks.map((rule) => (
                          <li
                            key={rule.label}
                            className={cn(
                              "inline-flex items-center gap-1.5 text-xs font-medium transition-colors",
                              rule.ok
                                ? "text-success"
                                : "text-muted-foreground"
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-4 items-center justify-center rounded-full",
                                rule.ok
                                  ? "bg-success-subtle text-success"
                                  : "bg-muted text-muted-foreground/60"
                              )}
                            >
                              <Check className="size-2.5" strokeWidth={3} />
                            </span>
                            <span>{rule.label}</span>
                          </li>
                        ))}
                      </ul>
                    </Field>
                    <Field
                      data-invalid={
                        Boolean(
                          passwordForm.formState.errors.confirmPassword
                        ) || undefined
                      }
                    >
                      <FieldLabel
                        htmlFor="confirm-new-password"
                        className="text-sm font-semibold"
                      >
                        Confirm New Password
                      </FieldLabel>
                      <div className="relative">
                        <Input
                          id="confirm-new-password"
                          type={showConfirmPw ? "text" : "password"}
                          autoComplete="new-password"
                          aria-invalid={
                            Boolean(
                              passwordForm.formState.errors.confirmPassword
                            ) || undefined
                          }
                          className="h-10.5 rounded-md pr-10 text-sm font-medium"
                          {...passwordForm.register("confirmPassword")}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPw((v) => !v)}
                          aria-label={
                            showConfirmPw
                              ? "Hide confirm password"
                              : "Show confirm password"
                          }
                          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {showConfirmPw ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <FieldError
                        errors={[passwordForm.formState.errors.confirmPassword]}
                      />
                    </Field>
                  </FieldGroup>
                </div>

                <div className="flex justify-end border-t border-border/70 pt-4">
                  <Button
                    type="submit"
                    size="sm"
                    className="h-10.5 rounded-full px-6 text-sm font-semibold shadow-2xs"
                    disabled={passwordForm.formState.isSubmitting}
                  >
                    {passwordForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {hasPassword ? "Update Password" : "Set Password"}
                  </Button>
                </div>
              </form>
            </section>

            {!currentUser.isSyntheticEmail && (
              <section
                aria-label="Primary email"
                className="flex items-center gap-3.5 rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:p-6"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Mail className="size-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h2 className="font-display text-base font-bold text-foreground sm:text-lg">
                    Primary Email
                  </h2>
                  <p className="truncate text-sm font-medium text-muted-foreground">
                    {currentUser.email}
                  </p>
                </div>
                {currentUser.emailVerified && (
                  <Badge
                    variant="success"
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  >
                    Verified
                  </Badge>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Active Sessions & Devices */}
          <section
            aria-label="Active sessions and devices"
            className="flex min-w-0 flex-col gap-5 rounded-lg border border-border/80 bg-surface-elevated p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Laptop
                    className="size-5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg leading-snug font-bold tracking-tight text-foreground sm:text-xl">
                    Active Sessions &amp; Devices
                  </h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                    Manage browsers and mobile apps currently signed in to your
                    account.
                  </p>
                </div>
              </div>
              {sessions.length > 0 && (
                <Badge
                  variant="outline"
                  className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                >
                  {sessions.length} active
                </Badge>
              )}
            </div>

            <div className="border-t border-border/70 pt-2">
              {sessionsQuery.isLoading ? (
                <div className="flex flex-col gap-3 pt-2">
                  <Skeleton className="h-16 w-full rounded-md" />
                  <Skeleton className="h-16 w-full rounded-md" />
                </div>
              ) : sessionsQuery.isError ? (
                <Alert variant="destructive" className="mt-2 rounded-md">
                  <AlertDescription className="text-sm font-medium">
                    Unable to load active sessions right now.
                  </AlertDescription>
                </Alert>
              ) : filteredSessions.length === 0 ? (
                <EmptyState
                  icon={<Laptop aria-hidden="true" />}
                  title={
                    sessions.length === 0
                      ? "No active tracked sessions"
                      : "No matching devices"
                  }
                  description={
                    sessions.length === 0
                      ? "Devices you sign into will appear here."
                      : "Try clearing your device search."
                  }
                  className="border-0 bg-transparent px-2 py-8"
                />
              ) : (
                <div className="flex flex-col divide-y divide-border/60">
                  {filteredSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-3 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-md",
                            sess.isCurrent
                              ? "bg-success-subtle text-success"
                              : "bg-accent text-accent-text"
                          )}
                        >
                          {sess.clientType === "MOBILE" ? (
                            <Smartphone className="size-5" aria-hidden="true" />
                          ) : (
                            <Laptop className="size-5" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                              {sess.deviceName}
                            </p>
                            <Badge
                              variant={sess.isCurrent ? "success" : "outline"}
                              className="gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                            >
                              {sess.isCurrent && (
                                <span
                                  aria-hidden="true"
                                  className="size-1.5 rounded-full bg-current"
                                />
                              )}
                              {sess.isCurrent
                                ? "Current device"
                                : sess.clientType}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                            Signed in{" "}
                            {new Date(sess.createdAt).toLocaleDateString()}
                            {sess.lastUsedAt
                              ? ` · Last active ${new Date(sess.lastUsedAt).toLocaleString()}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      {!sess.isCurrent && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-9 rounded-full px-3.5 text-xs font-semibold text-destructive-text hover:bg-destructive-subtle/80 hover:text-destructive-text"
                          disabled={revokingSessionId === sess.id}
                          onClick={() => void handleRevokeSession(sess.id)}
                        >
                          {revokingSessionId === sess.id ? (
                            <Spinner data-icon="inline-start" />
                          ) : (
                            <Trash2
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                          )}
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col items-stretch justify-between gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center">
              <p className="text-xs leading-relaxed font-medium text-muted-foreground sm:text-sm">
                Sign out every web browser and mobile app immediately.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-10 w-full shrink-0 rounded-full px-5 text-sm font-semibold sm:w-auto"
                    disabled={revokingAll}
                  >
                    {revokingAll ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <LogOut data-icon="inline-start" aria-hidden="true" />
                    )}
                    Revoke All Sessions
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-lg p-6">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-display text-xl font-bold">
                      Sign out all devices?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-sm leading-relaxed">
                      This immediately revokes every active session across web
                      browsers and mobile devices, including this device.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="h-10 rounded-full font-semibold">
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => void handleLogoutAll()}
                      className="h-10 rounded-full bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90"
                    >
                      Sign Out Everywhere
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
