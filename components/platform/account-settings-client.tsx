"use client"

import { useEffect, useMemo, useState } from "react"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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
  const router = useRouter()
  const queryClient = useQueryClient()
  const { setUser } = useAuth()

  const [activeTab, setActiveTab] = useState<"profile" | "security">(defaultTab)
  const [sessionSearch, setSessionSearch] = useState("")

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

  const activeChips: ActiveFilterChip[] = []
  if (activeTab === "security" && sessionSearch.trim()) {
    activeChips.push({
      key: "sessionSearch",
      label: `Device: "${sessionSearch.trim()}"`,
      onClear: () => setSessionSearch(""),
    })
  }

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
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Account Settings</h1>

      {/* Unified FilterToolbar for Section Switching & Device Search */}
      <FilterToolbar
        aria-label="Account settings navigation"
        chips={activeChips}
        onResetAll={() => setSessionSearch("")}
      >
        <FilterSegmentGroup
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "profile" | "security")}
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

      {/* Clean Full-Width Identity Summary Card */}
      <section
        aria-label="Account identity"
        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
      >
        <div className="flex min-w-0 items-center gap-4">
          <Avatar className="size-14 shrink-0 rounded-md after:rounded-md">
            <AvatarFallback className="rounded-md bg-accent text-lg font-extrabold text-accent-text">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="truncate font-display text-2xl leading-snug font-extrabold tracking-tight text-foreground sm:text-3xl">
              {currentUser.name || "Your Account"}
            </h2>
            <p className="truncate text-sm font-semibold text-muted-foreground sm:text-base">
              {currentUser.phone
                ? formatPhoneDisplay(currentUser.phone)
                : currentUser.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="accent"
            className="rounded-sm px-2.5 py-1 text-xs font-extrabold sm:text-sm"
          >
            {currentUser.role}
          </Badge>
          {currentUser.phoneVerified && (
            <Badge
              variant="success"
              className="gap-1.5 rounded-sm px-2.5 py-1 text-xs font-extrabold sm:text-sm"
            >
              <Phone className="size-3.5" aria-hidden="true" />
              Mobile Verified
            </Badge>
          )}
          {currentUser.emailVerified && !currentUser.isSyntheticEmail && (
            <Badge
              variant="success"
              className="gap-1.5 rounded-sm px-2.5 py-1 text-xs font-extrabold sm:text-sm"
            >
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Email Verified
            </Badge>
          )}
        </div>
      </section>

      {activeTab === "profile" ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          {/* Personal Information Card */}
          <section
            aria-label="Personal information"
            className="rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
          >
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <User
                  className="mt-0.5 size-6 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Personal Information
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                    Keep your display name and contact details up to date.
                  </p>
                </div>
              </div>

              <div className="border-t border-border/75 pt-4">
                <FieldGroup className="gap-4">
                  {profileError && (
                    <Alert variant="destructive" className="rounded-lg">
                      <AlertDescription className="text-sm font-bold sm:text-base">
                        {profileError}
                      </AlertDescription>
                    </Alert>
                  )}
                  <Field>
                    <FieldLabel
                      htmlFor="profile-name"
                      className="text-sm font-extrabold"
                    >
                      Full Name
                    </FieldLabel>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your display name"
                      className="h-11 rounded-md text-sm font-semibold sm:text-base"
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel
                      htmlFor="profile-email"
                      className="text-sm font-extrabold"
                    >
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
                          className="h-11 rounded-md text-sm font-semibold sm:text-base"
                        />
                        <p className="text-sm font-semibold text-muted-foreground">
                          Your account was created with Mobile OTP. Add an email
                          address anytime for backup access.
                        </p>
                      </div>
                    ) : (
                      <Input
                        id="profile-email"
                        value={currentUser.email}
                        className="h-11 rounded-md text-sm font-semibold sm:text-base"
                        disabled
                        readOnly
                      />
                    )}
                  </Field>
                </FieldGroup>
              </div>

              <div className="flex justify-end border-t border-border/75 pt-4">
                <Button
                  type="submit"
                  size="sm"
                  className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
                  disabled={savingProfile || !name.trim()}
                >
                  {savingProfile && <Spinner data-icon="inline-start" />}
                  Save Changes
                </Button>
              </div>
            </form>
          </section>

          {/* Mobile Number Verification Card */}
          <section
            aria-label="Mobile number verification"
            className="flex flex-col gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-start gap-3">
              <Phone
                className="mt-0.5 size-6 shrink-0 text-success"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Mobile Number
                </h2>
                <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                  Use a verified mobile number for instant 1-tap OTP sign-in on
                  web and mobile.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-border/75 pt-4">
              {phoneError && (
                <Alert variant="destructive" className="rounded-lg">
                  <AlertDescription className="text-sm font-bold sm:text-base">
                    {phoneError}
                  </AlertDescription>
                </Alert>
              )}

              {!editingPhone ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-display text-lg font-extrabold text-foreground sm:text-xl">
                      {currentUser.phone
                        ? formatPhoneDisplay(currentUser.phone)
                        : "No mobile number linked"}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground sm:text-base">
                      {currentUser.phoneVerified
                        ? "Verified for OTP sign-in"
                        : "Link and verify your number to sign in faster"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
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
                  <FieldGroup>
                    <Field>
                      <FieldLabel
                        htmlFor="link-phone-input"
                        className="text-sm font-extrabold"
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
                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-border/75 pt-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-11 rounded-md px-4 text-sm font-bold sm:text-base"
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
                      className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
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
                  className="flex flex-col gap-4"
                >
                  {phoneDevOtp && (
                    <Alert className="flex items-center justify-between rounded-lg border-primary/25 bg-accent/50 py-2.5 text-sm sm:text-base">
                      <span className="font-bold">
                        Dev OTP:{" "}
                        <strong className="font-mono font-extrabold">
                          {phoneDevOtp}
                        </strong>
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-sm font-extrabold"
                        onClick={() => setPhoneOtp(phoneDevOtp)}
                      >
                        Fill OTP
                      </Button>
                    </Alert>
                  )}
                  <FieldGroup>
                    <Field>
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel
                          htmlFor="link-phone-otp"
                          className="text-sm font-extrabold"
                        >
                          6-Digit Verification Code
                        </FieldLabel>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          disabled={phoneBusy || phoneCooldown > 0}
                          onClick={(e) => void handleRequestPhoneOtp(e)}
                          className="h-auto p-0 text-sm font-extrabold"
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
                          value={phoneOtp}
                          onChange={setPhoneOtp}
                          disabled={phoneBusy}
                        >
                          <InputOTPGroup className="gap-2">
                            {[0, 1, 2, 3, 4, 5].map((idx) => (
                              <InputOTPSlot key={idx} index={idx} />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                      </div>
                    </Field>
                  </FieldGroup>
                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-border/75 pt-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-11 rounded-md px-4 text-sm font-bold sm:text-base"
                      onClick={() => setPhoneOtpStep("input")}
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
                      disabled={phoneBusy || phoneOtp.length !== 6}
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
              className="rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
            >
              <form
                onSubmit={handleChangePassword}
                className="flex flex-col gap-5"
              >
                <div className="flex items-start gap-3">
                  <KeyRound
                    className="mt-0.5 size-6 shrink-0 text-accent-text"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                      {hasPassword ? "Change Password" : "Set Account Password"}
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                      {hasPassword
                        ? "Changing your password signs out all other active devices."
                        : "Your account currently uses Mobile OTP. Set a password if you also want email/password sign-in."}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border/75 pt-4">
                  <FieldGroup className="gap-4">
                    {passwordError && (
                      <Alert variant="destructive" className="rounded-lg">
                        <AlertDescription className="text-sm font-bold sm:text-base">
                          {passwordError}
                        </AlertDescription>
                      </Alert>
                    )}
                    {hasPassword && (
                      <Field>
                        <FieldLabel
                          htmlFor="current-password"
                          className="text-sm font-extrabold"
                        >
                          Current Password
                        </FieldLabel>
                        <Input
                          id="current-password"
                          type="password"
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="h-11 rounded-md text-sm font-semibold sm:text-base"
                          required
                        />
                      </Field>
                    )}
                    <Field>
                      <FieldLabel
                        htmlFor="new-password"
                        className="text-sm font-extrabold"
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
                        className="h-11 rounded-md text-sm font-semibold sm:text-base"
                        required
                      />
                      <p
                        id="new-password-requirements"
                        className="text-sm font-semibold text-muted-foreground"
                      >
                        At least 8 characters with uppercase, lowercase and a
                        number.
                      </p>
                    </Field>
                    <Field>
                      <FieldLabel
                        htmlFor="confirm-new-password"
                        className="text-sm font-extrabold"
                      >
                        Confirm New Password
                      </FieldLabel>
                      <Input
                        id="confirm-new-password"
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="h-11 rounded-md text-sm font-semibold sm:text-base"
                        required
                      />
                    </Field>
                  </FieldGroup>
                </div>

                <div className="flex justify-end border-t border-border/75 pt-4">
                  <Button
                    type="submit"
                    size="sm"
                    className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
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
                </div>
              </form>
            </section>

            {!currentUser.isSyntheticEmail && (
              <section
                aria-label="Primary email"
                className="flex items-center gap-3.5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
              >
                <Mail
                  className="size-6 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="font-display text-lg font-extrabold text-foreground sm:text-xl">
                    Primary Email
                  </h2>
                  <p className="truncate text-sm font-semibold text-muted-foreground sm:text-base">
                    {currentUser.email}
                  </p>
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Active Sessions & Devices */}
          <section
            aria-label="Active sessions and devices"
            className="flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Laptop
                  className="mt-0.5 size-6 shrink-0 text-warning"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Active Sessions &amp; Devices
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                    Manage browsers and mobile apps currently signed in to your
                    account.
                  </p>
                </div>
              </div>
              {sessions.length > 0 && (
                <span className="shrink-0 text-sm font-extrabold text-muted-foreground tabular-nums">
                  {sessions.length} active
                </span>
              )}
            </div>

            <div className="border-t border-border/75 pt-2">
              {sessionsQuery.isLoading ? (
                <div className="flex flex-col gap-3 pt-2">
                  <Skeleton className="h-16 w-full rounded-md" />
                  <Skeleton className="h-16 w-full rounded-md" />
                </div>
              ) : sessionsQuery.isError ? (
                <Alert variant="destructive" className="mt-2 rounded-lg">
                  <AlertDescription className="text-sm font-bold sm:text-base">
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
                <div className="flex flex-col divide-y divide-border/75">
                  {filteredSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-3 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          {sess.clientType === "MOBILE" ? (
                            <Smartphone className="size-5" aria-hidden="true" />
                          ) : (
                            <Laptop className="size-5" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-base font-extrabold text-foreground">
                              {sess.deviceName}
                            </p>
                            <Badge
                              variant={sess.isCurrent ? "success" : "outline"}
                              className="rounded-sm px-2 py-0.5 text-xs font-extrabold sm:text-sm"
                            >
                              {sess.isCurrent
                                ? "Current device"
                                : sess.clientType}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-sm font-semibold text-muted-foreground tabular-nums">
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
                          className="h-9 rounded-md px-3 text-sm font-extrabold text-destructive-text hover:bg-destructive-subtle hover:text-destructive-text"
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

            <div className="flex flex-col items-stretch justify-between gap-3 border-t border-border/75 pt-4 sm:flex-row sm:items-center">
              <p className="text-sm font-semibold text-muted-foreground">
                Sign out every web browser and mobile app immediately.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-11 w-full shrink-0 rounded-md px-5 text-sm font-extrabold sm:w-auto sm:text-base"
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
                    <AlertDialogTitle className="font-display text-xl font-extrabold">
                      Sign out all devices?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-sm font-semibold sm:text-base">
                      This immediately revokes every active session across web
                      browsers and mobile devices, including this device.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="h-10 rounded-md font-bold">
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => void handleLogoutAll()}
                      className="h-10 rounded-md bg-destructive font-extrabold text-destructive-foreground hover:bg-destructive/90"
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
