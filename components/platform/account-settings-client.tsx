"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  CheckCircle2,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { formatPhoneDisplay, normalizePhoneNumber } from "@/lib/phone"
import { getInitials } from "@/lib/utils"
import { useAuth } from "@/components/auth-provider"
import type { ActiveSessionInfo, SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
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
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { PhoneInput } from "@/components/auth/phone-input"

interface AccountSettingsClientProps {
  user: SafeUser
  defaultTab?: "profile" | "security"
}

export function AccountSettingsClient({
  user: initialUser,
  defaultTab = "profile",
}: AccountSettingsClientProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { setUser } = useAuth()

  const [currentUser, setCurrentUser] = useState<SafeUser>(initialUser)
  const [name, setName] = useState(initialUser.name ?? "")
  const [emailInput, setEmailInput] = useState(
    initialUser.isSyntheticEmail ? "" : initialUser.email
  )
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState("")

  // Phone verification / linking state
  const [editingPhone, setEditingPhone] = useState(false)
  const [dialCode, setDialCode] = useState("+880")
  const [rawPhone, setRawPhone] = useState("")
  const [normalizedPhone, setNormalizedPhone] = useState("")
  const [phoneOtpStep, setPhoneOtpStep] = useState<"input" | "verify">("input")
  const [phoneOtp, setPhoneOtp] = useState("")
  const [phoneDevOtp, setPhoneDevOtp] = useState("")
  const [phoneCooldown, setPhoneCooldown] = useState(0)
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [phoneError, setPhoneError] = useState("")

  // Password state
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState("")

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

  const initials = getInitials(name, currentUser.email)
  const hasPassword = currentUser.hasPassword !== false

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError("")
    setSavingProfile(true)
    try {
      const payload: { name: string; email?: string } = { name: name.trim() }
      if (currentUser.isSyntheticEmail && emailInput.trim()) {
        payload.email = emailInput.trim().toLowerCase()
      }
      const { data } = await api.patch<{ user: SafeUser }>("/auth/me", payload)
      setCurrentUser(data.user)
      setUser(data.user)
      toast.success("Profile updated successfully.")
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to update profile."
      setProfileError(msg)
      toast.error(msg)
    } finally {
      setSavingProfile(false)
    }
  }

  const handleRequestPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setPhoneError("")
    const target = normalizedPhone || normalizePhoneNumber(rawPhone, dialCode)
    if (!target) {
      setPhoneError("Please enter a valid mobile number.")
      return
    }
    setPhoneBusy(true)
    try {
      const { data } = await api.post<{
        phone: string
        resendAfterSeconds?: number
        devOtp?: string
      }>("/auth/me/phone/request", { phone: target })
      setNormalizedPhone(data.phone)
      setPhoneDevOtp(data.devOtp ?? "")
      setPhoneCooldown(data.resendAfterSeconds ?? 60)
      setPhoneOtp("")
      setPhoneOtpStep("verify")
      toast.success("Verification code sent to your mobile number.")
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to send verification code."
      setPhoneError(msg)
      toast.error(msg)
    } finally {
      setPhoneBusy(false)
    }
  }

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setPhoneError("")
    if (phoneOtp.length !== 6) {
      setPhoneError("Enter the 6-digit verification code.")
      return
    }
    setPhoneBusy(true)
    try {
      const { data } = await api.post<{ user: SafeUser }>(
        "/auth/me/phone/verify",
        { phone: normalizedPhone, otp: phoneOtp }
      )
      setCurrentUser(data.user)
      setUser(data.user)
      setEditingPhone(false)
      setPhoneOtpStep("input")
      setPhoneOtp("")
      setPhoneDevOtp("")
      toast.success("Mobile number verified and linked.")
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to verify mobile number."
      setPhoneError(msg)
      toast.error(msg)
    } finally {
      setPhoneBusy(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError("")
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.")
      return
    }
    setSavingPassword(true)
    try {
      await api.post("/auth/change-password", {
        ...(hasPassword ? { currentPassword } : {}),
        newPassword,
      })
      const nextUser = { ...currentUser, hasPassword: true }
      setCurrentUser(nextUser)
      setUser(nextUser)
      toast.success(
        hasPassword
          ? "Password changed. Other active sessions have been signed out."
          : "Password set successfully."
      )
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      void queryClient.invalidateQueries({ queryKey: queryKeys.authSessions })
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to update password."
      setPasswordError(msg)
      toast.error(msg)
    } finally {
      setSavingPassword(false)
    }
  }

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
      queryClient.clear()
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
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-3">
      <PageHeader
        title="Account Settings"
        subtitle="প্রোফাইল তথ্য, মোবাইল ভেরিফিকেশন, পাসওয়ার্ড ও অ্যাক্টিভ ডিভাইস ম্যানেজ করো"
        icon={
          defaultTab === "security" ? (
            <ShieldCheck strokeWidth={2.2} />
          ) : (
            <User strokeWidth={2.2} />
          )
        }
        badge={
          <Badge
            variant="outline"
            className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
          >
            {currentUser.role}
          </Badge>
        }
      />

      {/* Compact Identity Banner */}
      <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
        <CardHeader className="flex flex-row items-center gap-3.5 px-3.5 sm:px-4">
          <Avatar className="size-12 shrink-0 rounded-md after:rounded-md">
            <AvatarFallback className="rounded-md bg-accent text-base font-extrabold text-accent-text">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <CardTitle className="truncate font-display text-base font-extrabold text-foreground sm:text-lg">
              {currentUser.name || "Your Account"}
            </CardTitle>
            <CardDescription className="truncate text-xs font-bold sm:text-sm">
              {currentUser.phone
                ? formatPhoneDisplay(currentUser.phone)
                : currentUser.email}
            </CardDescription>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {currentUser.phoneVerified && (
                <Badge
                  variant="success"
                  className="gap-1 rounded-sm text-xs font-extrabold"
                >
                  <Phone className="size-3" aria-hidden="true" />
                  Mobile Verified
                </Badge>
              )}
              {currentUser.emailVerified && !currentUser.isSyntheticEmail && (
                <Badge
                  variant="success"
                  className="gap-1 rounded-sm text-xs font-extrabold"
                >
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  Email Verified
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue={defaultTab} className="flex min-w-0 flex-col gap-3">
        <TabsList className="max-w-full rounded-md">
          <TabsTrigger value="profile" className="gap-1.5 rounded-sm font-extrabold">
            <User className="size-4" aria-hidden="true" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-1.5 rounded-sm font-extrabold">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Security &amp; Devices
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="flex flex-col gap-3">
          {/* Personal Information Card */}
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
              <CardHeader className="flex flex-row items-center gap-2.5 px-3.5 sm:px-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <User className="size-4" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                    Personal Information
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold">
                    Keep your display name and contact details up to date.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="px-3.5 sm:px-4">
                <FieldGroup className="gap-3">
                  {profileError && (
                    <Alert variant="destructive" className="rounded-lg">
                      <AlertDescription className="font-bold">
                        {profileError}
                      </AlertDescription>
                    </Alert>
                  )}
                  <Field>
                    <FieldLabel
                      htmlFor="profile-name"
                      className="text-xs font-extrabold"
                    >
                      Full Name
                    </FieldLabel>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your display name"
                      className="h-10 rounded-md text-sm font-semibold"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel
                      htmlFor="profile-email"
                      className="text-xs font-extrabold"
                    >
                      Email Address
                    </FieldLabel>
                    {currentUser.isSyntheticEmail ? (
                      <div className="flex flex-col gap-1">
                        <Input
                          id="profile-email"
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="Add an email for account recovery"
                          className="h-10 rounded-md text-sm font-semibold"
                        />
                        <p className="text-xs font-semibold text-muted-foreground">
                          Your account was created with Mobile OTP. Add an email
                          address anytime for backup access.
                        </p>
                      </div>
                    ) : (
                      <Input
                        id="profile-email"
                        value={currentUser.email}
                        className="h-10 rounded-md text-sm font-semibold"
                        disabled
                        readOnly
                      />
                    )}
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end border-t border-border bg-muted/30 px-3.5 py-2.5 sm:px-4">
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 rounded-md px-4 text-sm font-extrabold"
                  disabled={savingProfile || !name.trim()}
                >
                  {savingProfile && <Spinner data-icon="inline-start" />}
                  Save Changes
                </Button>
              </CardFooter>
            </form>
          </Card>

          {/* Mobile Number Verification Card */}
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center gap-2.5 px-3.5 sm:px-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                <Phone className="size-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div>
                <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                  Mobile Number
                </CardTitle>
                <CardDescription className="text-xs font-semibold">
                  Use a verified mobile number for instant 1-tap OTP sign-in on
                  web and mobile.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              {phoneError && (
                <Alert variant="destructive" className="rounded-lg">
                  <AlertDescription className="font-bold">
                    {phoneError}
                  </AlertDescription>
                </Alert>
              )}

              {!editingPhone ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/35 p-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-extrabold text-foreground">
                      {currentUser.phone
                        ? formatPhoneDisplay(currentUser.phone)
                        : "No mobile number linked"}
                    </span>
                    <span className="text-xs font-bold text-muted-foreground">
                      {currentUser.phoneVerified
                        ? "Verified for OTP sign-in"
                        : "Link and verify your number to sign in faster"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-md px-3 text-xs font-extrabold"
                    onClick={() => {
                      setEditingPhone(true)
                      setPhoneOtpStep("input")
                      setPhoneError("")
                    }}
                  >
                    {currentUser.phone ? "Change Number" : "Link Mobile Number"}
                  </Button>
                </div>
              ) : phoneOtpStep === "input" ? (
                <form
                  onSubmit={handleRequestPhoneOtp}
                  className="flex flex-col gap-3"
                >
                  <FieldGroup>
                    <Field>
                      <FieldLabel
                        htmlFor="link-phone-input"
                        className="text-xs font-extrabold"
                      >
                        Mobile Number
                      </FieldLabel>
                      <PhoneInput
                        id="link-phone-input"
                        dialCode={dialCode}
                        onDialCodeChange={setDialCode}
                        value={rawPhone}
                        disabled={phoneBusy}
                        onValueChange={(raw, norm) => {
                          setRawPhone(raw)
                          setNormalizedPhone(norm)
                        }}
                      />
                    </Field>
                  </FieldGroup>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 rounded-md font-bold"
                      onClick={() => {
                        setEditingPhone(false)
                        setPhoneError("")
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-9 rounded-md font-extrabold"
                      disabled={phoneBusy || !rawPhone.trim()}
                    >
                      {phoneBusy && <Spinner data-icon="inline-start" />}
                      Send Verification Code
                    </Button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleVerifyPhoneOtp}
                  className="flex flex-col gap-3"
                >
                  {phoneDevOtp && (
                    <Alert className="flex items-center justify-between rounded-lg border-primary/25 bg-accent/50 py-2 text-sm">
                      <span className="font-bold">
                        Dev OTP:{" "}
                        <strong className="font-mono font-extrabold">
                          {phoneDevOtp}
                        </strong>
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        className="h-auto p-0 text-xs font-extrabold"
                        onClick={() => setPhoneOtp(phoneDevOtp)}
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}
                  <FieldGroup>
                    <Field>
                      <div className="flex items-center justify-between">
                        <FieldLabel
                          htmlFor="link-phone-otp"
                          className="text-xs font-extrabold"
                        >
                          6-Digit Verification Code
                        </FieldLabel>
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          disabled={phoneBusy || phoneCooldown > 0}
                          onClick={(e) => void handleRequestPhoneOtp(e)}
                          className="h-auto p-0 text-xs font-extrabold"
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
                      <div className="flex justify-center pt-1">
                        <InputOTP
                          id="link-phone-otp"
                          maxLength={6}
                          value={phoneOtp}
                          onChange={setPhoneOtp}
                          disabled={phoneBusy}
                        >
                          <InputOTPGroup className="gap-1.5 sm:gap-2">
                            {[0, 1, 2, 3, 4, 5].map((idx) => (
                              <InputOTPSlot key={idx} index={idx} />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                      </div>
                    </Field>
                  </FieldGroup>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 rounded-md font-bold"
                      onClick={() => setPhoneOtpStep("input")}
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-9 rounded-md font-extrabold"
                      disabled={phoneBusy || phoneOtp.length !== 6}
                    >
                      {phoneBusy && <Spinner data-icon="inline-start" />}
                      Verify &amp; Save
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="flex min-w-0 flex-col gap-3">
          {/* Password Management Card */}
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <form
              onSubmit={handleChangePassword}
              className="flex flex-col gap-3"
            >
              <CardHeader className="flex flex-row items-center gap-2.5 px-3.5 sm:px-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <KeyRound
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                    {hasPassword ? "Change Password" : "Set Account Password"}
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold">
                    {hasPassword
                      ? "Changing your password signs out all other active devices."
                      : "Your account currently uses Mobile OTP. Set a password if you also want email/password sign-in."}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="px-3.5 sm:px-4">
                <FieldGroup className="gap-3">
                  {passwordError && (
                    <Alert variant="destructive" className="rounded-lg">
                      <AlertDescription className="font-bold">
                        {passwordError}
                      </AlertDescription>
                    </Alert>
                  )}
                  {hasPassword && (
                    <Field>
                      <FieldLabel
                        htmlFor="current-password"
                        className="text-xs font-extrabold"
                      >
                        Current Password
                      </FieldLabel>
                      <Input
                        id="current-password"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="h-10 rounded-md text-sm font-semibold"
                        required
                      />
                    </Field>
                  )}
                  <Field>
                    <FieldLabel
                      htmlFor="new-password"
                      className="text-xs font-extrabold"
                    >
                      New Password
                    </FieldLabel>
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      aria-describedby="new-password-requirements"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-10 rounded-md text-sm font-semibold"
                      required
                    />
                    <p
                      id="new-password-requirements"
                      className="text-xs font-semibold text-muted-foreground"
                    >
                      At least 8 characters with uppercase, lowercase and a
                      number.
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel
                      htmlFor="confirm-new-password"
                      className="text-xs font-extrabold"
                    >
                      Confirm New Password
                    </FieldLabel>
                    <Input
                      id="confirm-new-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-10 rounded-md text-sm font-semibold"
                      required
                    />
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end border-t border-border bg-muted/30 px-3.5 py-2.5 sm:px-4">
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 rounded-md px-4 text-sm font-extrabold"
                  disabled={
                    savingPassword ||
                    (hasPassword && !currentPassword) ||
                    !newPassword ||
                    !confirmPassword
                  }
                >
                  {savingPassword && <Spinner data-icon="inline-start" />}
                  {hasPassword ? "Update Password" : "Set Password"}
                </Button>
              </CardFooter>
            </form>
          </Card>

          {/* Active Sessions & Devices Card */}
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Laptop
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                    Active Sessions &amp; Devices
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold">
                    Manage browsers and mobile apps currently signed in to your
                    account.
                  </CardDescription>
                </div>
              </div>
              {sessionsQuery.data && sessionsQuery.data.length > 0 && (
                <CardAction className="self-center">
                  <Badge
                    variant="outline"
                    className="rounded-sm text-xs font-extrabold tabular-nums"
                  >
                    {sessionsQuery.data.length} active
                  </Badge>
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
              {sessionsQuery.isLoading ? (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-14 w-full rounded-md" />
                  <Skeleton className="h-14 w-full rounded-md" />
                </div>
              ) : sessionsQuery.isError ? (
                <Alert variant="destructive" className="rounded-lg">
                  <AlertDescription className="font-bold">
                    Unable to load active sessions right now.
                  </AlertDescription>
                </Alert>
              ) : (sessionsQuery.data ?? []).length === 0 ? (
                <EmptyState
                  icon={<Laptop />}
                  title="No active tracked sessions"
                  description="Devices you sign into will appear here."
                  className="py-5"
                />
              ) : (
                (sessionsQuery.data ?? []).map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-border bg-muted/30 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                        {sess.clientType === "MOBILE" ? (
                          <Smartphone className="size-4" aria-hidden="true" />
                        ) : (
                          <Laptop className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-foreground">
                            {sess.deviceName}
                          </p>
                          <Badge
                            variant={sess.isCurrent ? "success" : "outline"}
                            className="rounded-sm text-xs font-extrabold"
                          >
                            {sess.isCurrent
                              ? "Current device"
                              : sess.clientType}
                          </Badge>
                        </div>
                        <p className="text-xs font-bold text-muted-foreground tabular-nums">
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
                        size="xs"
                        className="h-8 rounded-md px-2.5 text-xs font-extrabold text-destructive-text hover:bg-destructive-subtle hover:text-destructive-text"
                        disabled={revokingSessionId === sess.id}
                        onClick={() => void handleRevokeSession(sess.id)}
                      >
                        {revokingSessionId === sess.id ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Trash2 data-icon="inline-start" aria-hidden="true" />
                        )}
                        Revoke
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
            <CardFooter className="flex-col items-stretch justify-between gap-3 border-t border-border bg-muted/30 px-3.5 py-2.5 sm:flex-row sm:items-center sm:px-4">
              <p className="text-xs font-bold text-muted-foreground sm:text-sm">
                Sign out every web browser and mobile app immediately.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-9 w-full rounded-md text-xs font-extrabold sm:w-auto sm:text-sm"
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
                <AlertDialogContent className="rounded-lg">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Sign out all devices?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This immediately revokes every active session across web
                      browsers and mobile devices, including this device.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-md font-bold">
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => void handleLogoutAll()}
                      className="rounded-md bg-destructive font-extrabold text-destructive-foreground hover:bg-destructive/90"
                    >
                      Sign Out Everywhere
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardFooter>
          </Card>

          {!currentUser.isSyntheticEmail && (
            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row items-center gap-2.5 px-3.5 sm:px-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Mail className="size-4" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <CardTitle className="font-display text-base font-extrabold text-foreground">
                    Primary Email
                  </CardTitle>
                  <CardDescription className="truncate text-xs font-bold sm:text-sm">
                    {currentUser.email}
                  </CardDescription>
                </div>
              </CardHeader>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
