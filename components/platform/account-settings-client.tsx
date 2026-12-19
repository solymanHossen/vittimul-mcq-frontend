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
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null)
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
        err instanceof ApiError ? err.message : "Failed to send verification code."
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
        err instanceof ApiError ? err.message : "Failed to verify mobile number."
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
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-6 sm:gap-8">
      <h1 className="sr-only">Account settings</h1>
      <Card className="border-border/50">
        <CardHeader className="flex flex-row items-center gap-4 sm:gap-5">
          <Avatar className="size-14 shrink-0 sm:size-16">
            <AvatarFallback className="bg-accent text-lg font-semibold text-accent-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <CardTitle className="truncate">
              {currentUser.name || "Your Account"}
            </CardTitle>
            <CardDescription className="truncate">
              {currentUser.phone
                ? formatPhoneDisplay(currentUser.phone)
                : currentUser.email}
            </CardDescription>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="rounded-full">
                {currentUser.role}
              </Badge>
              {currentUser.phoneVerified && (
                <Badge variant="outline" className="gap-1 rounded-full">
                  <Phone className="size-3 text-success" />
                  Mobile Verified
                </Badge>
              )}
              {currentUser.emailVerified && !currentUser.isSyntheticEmail && (
                <Badge variant="outline" className="gap-1 rounded-full">
                  <CheckCircle2 className="size-3 text-success" />
                  Email Verified
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue={defaultTab} className="flex min-w-0 flex-col gap-6">
        <TabsList className="max-w-full">
          <TabsTrigger value="profile" className="gap-2">
            <User className="size-4" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-2">
            <ShieldCheck className="size-4" />
            Security &amp; Devices
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="flex flex-col gap-6">
          <Card className="border-border/50">
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-6">
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>
                  Keep your display name and contact details up to date.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  {profileError && (
                    <Alert variant="destructive">
                      <AlertDescription>{profileError}</AlertDescription>
                    </Alert>
                  )}
                  <Field>
                    <FieldLabel htmlFor="profile-name">Full Name</FieldLabel>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your display name"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="profile-email">
                      Email Address
                    </FieldLabel>
                    {currentUser.isSyntheticEmail ? (
                      <div className="flex flex-col gap-1.5">
                        <Input
                          id="profile-email"
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="Add an email for account recovery"
                        />
                        <p className="text-xs text-muted-foreground">
                          Your account was created with Mobile OTP. Add an email
                          address anytime for backup access.
                        </p>
                      </div>
                    ) : (
                      <Input
                        id="profile-email"
                        value={currentUser.email}
                        disabled
                        readOnly
                      />
                    )}
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end border-t border-border/60 pt-5">
                <Button
                  type="submit"
                  className="rounded-full"
                  disabled={savingProfile || !name.trim()}
                >
                  {savingProfile && <Spinner data-icon="inline-start" />}
                  Save Changes
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Phone className="size-4 text-primary" />
                Mobile Number
              </CardTitle>
              <CardDescription>
                Use a verified mobile number for instant 1-tap OTP sign-in on
                web and mobile.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {phoneError && (
                <Alert variant="destructive">
                  <AlertDescription>{phoneError}</AlertDescription>
                </Alert>
              )}

              {!editingPhone ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 p-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      {currentUser.phone
                        ? formatPhoneDisplay(currentUser.phone)
                        : "No mobile number linked"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {currentUser.phoneVerified
                        ? "Verified for OTP sign-in"
                        : "Link and verify your number to sign in faster"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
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
                  className="flex flex-col gap-4"
                >
                  <Field>
                    <FieldLabel htmlFor="link-phone-input">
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
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setEditingPhone(false)
                        setPhoneError("")
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={phoneBusy || !rawPhone.trim()}>
                      {phoneBusy && <Spinner data-icon="inline-start" />}
                      Send Verification Code
                    </Button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleVerifyPhoneOtp}
                  className="flex flex-col gap-4"
                >
                  {phoneDevOtp && (
                    <Alert className="flex items-center justify-between bg-accent/50 py-2 text-sm">
                      <span>
                        Dev OTP:{" "}
                        <strong className="font-mono font-semibold">
                          {phoneDevOtp}
                        </strong>
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs font-semibold"
                        onClick={() => setPhoneOtp(phoneDevOtp)}
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}
                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel htmlFor="link-phone-otp">
                        6-Digit Verification Code
                      </FieldLabel>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        disabled={phoneBusy || phoneCooldown > 0}
                        onClick={(e) => void handleRequestPhoneOtp(e)}
                        className="h-auto gap-1 p-0 text-xs"
                      >
                        <RefreshCw className="size-3" />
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
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setPhoneOtpStep("input")}
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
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

        <TabsContent value="security" className="flex min-w-0 flex-col gap-6">
          <Card className="border-border/50">
            <form
              onSubmit={handleChangePassword}
              className="flex flex-col gap-6"
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="size-4 text-primary" />
                  {hasPassword ? "Change Password" : "Set Account Password"}
                </CardTitle>
                <CardDescription>
                  {hasPassword
                    ? "Changing your password signs out all other active devices."
                    : "Your account currently uses Mobile OTP. Set a password if you also want email/password sign-in."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  {passwordError && (
                    <Alert variant="destructive">
                      <AlertDescription>{passwordError}</AlertDescription>
                    </Alert>
                  )}
                  {hasPassword && (
                    <Field>
                      <FieldLabel htmlFor="current-password">
                        Current Password
                      </FieldLabel>
                      <Input
                        id="current-password"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                      />
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor="new-password">New Password</FieldLabel>
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      aria-describedby="new-password-requirements"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                    <p
                      id="new-password-requirements"
                      className="text-sm leading-relaxed text-muted-foreground"
                    >
                      At least 8 characters with uppercase, lowercase and a
                      number.
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="confirm-new-password">
                      Confirm New Password
                    </FieldLabel>
                    <Input
                      id="confirm-new-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </Field>
                </FieldGroup>
              </CardContent>
              <CardFooter className="justify-end border-t border-border/60 pt-5">
                <Button
                  type="submit"
                  className="rounded-full"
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

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Laptop className="size-4 text-primary" />
                Active Sessions &amp; Devices
              </CardTitle>
              <CardDescription>
                Manage browsers and mobile apps currently signed in to your
                account.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {sessionsQuery.isLoading ? (
                <div className="flex flex-col gap-2.5">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ) : sessionsQuery.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>
                    Unable to load active sessions right now.
                  </AlertDescription>
                </Alert>
              ) : (sessionsQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No active tracked sessions found.
                </p>
              ) : (
                (sessionsQuery.data ?? []).map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                        {sess.clientType === "MOBILE" ? (
                          <Smartphone className="size-4.5" />
                        ) : (
                          <Laptop className="size-4.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-foreground">
                            {sess.deviceName}
                          </p>
                          <Badge
                            variant={sess.isCurrent ? "default" : "secondary"}
                            className="rounded-full text-[11px]"
                          >
                            {sess.isCurrent ? "Current device" : sess.clientType}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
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
                        className="text-destructive hover:bg-destructive-subtle hover:text-destructive"
                        disabled={revokingSessionId === sess.id}
                        onClick={() => void handleRevokeSession(sess.id)}
                      >
                        {revokingSessionId === sess.id ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Trash2 className="size-4" data-icon="inline-start" />
                        )}
                        Revoke
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
            <CardFooter className="flex-col items-stretch justify-between gap-4 border-t border-border/60 pt-5 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Sign out every web browser and mobile app immediately.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full sm:w-auto"
                    disabled={revokingAll}
                  >
                    {revokingAll ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <LogOut data-icon="inline-start" />
                    )}
                    Revoke All Sessions
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Sign out all devices?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This immediately revokes every active session across web
                      browsers and mobile devices, including this device.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => void handleLogoutAll()}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Sign Out Everywhere
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardFooter>
          </Card>

          {!currentUser.isSyntheticEmail && (
            <Card className="border-border/50">
              <CardHeader className="flex flex-row items-center gap-3">
                <Mail className="size-4 text-primary" />
                <div className="flex flex-col gap-0.5">
                  <CardTitle className="text-base">Primary Email</CardTitle>
                  <CardDescription>{currentUser.email}</CardDescription>
                </div>
              </CardHeader>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
