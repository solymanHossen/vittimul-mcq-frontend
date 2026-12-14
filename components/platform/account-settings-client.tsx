"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { getInitials } from "@/lib/utils"
import type { SafeUser } from "@/types/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Spinner } from "@/components/ui/spinner"
import { CheckCircle2, KeyRound, LogOut, ShieldCheck, User } from "lucide-react"

interface AccountSettingsClientProps {
  user: SafeUser
  defaultTab?: "profile" | "security"
}

export function AccountSettingsClient({
  user,
  defaultTab = "profile",
}: AccountSettingsClientProps) {
  const router = useRouter()
  const [name, setName] = useState(user.name ?? "")
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState("")

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState("")

  const [revokingAll, setRevokingAll] = useState(false)

  const initials = getInitials(name, user.email)

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError("")
    setSavingProfile(true)
    try {
      await api.patch("/auth/me", { name: name.trim() })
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
        currentPassword,
        newPassword,
      })
      toast.success(
        "Password changed. Other active sessions have been signed out."
      )
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to change password."
      setPasswordError(msg)
      toast.error(msg)
    } finally {
      setSavingPassword(false)
    }
  }

  const handleLogoutAll = async () => {
    setRevokingAll(true)
    try {
      await api.post("/auth/logout-all")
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
              {user.name || "Your Account"}
            </CardTitle>
            <CardDescription className="truncate">{user.email}</CardDescription>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="rounded-full">
                {user.role}
              </Badge>
              {user.emailVerified && (
                <Badge variant="outline" className="gap-1 rounded-full">
                  <CheckCircle2 className="size-3 text-success" />
                  Verified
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
            Security &amp; Sessions
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card className="border-border/50">
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-6">
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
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
                    <Input
                      id="profile-email"
                      value={user.email}
                      disabled
                      readOnly
                    />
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
                  Change Password
                </CardTitle>
                <CardDescription>
                  Changing your password signs out other devices.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  {passwordError && (
                    <Alert variant="destructive">
                      <AlertDescription>{passwordError}</AlertDescription>
                    </Alert>
                  )}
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
                    !currentPassword ||
                    !newPassword ||
                    !confirmPassword
                  }
                >
                  {savingPassword && <Spinner data-icon="inline-start" />}
                  Update Password
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle>Sign Out All Devices</CardTitle>
              <CardDescription>
                Sign out every device, including this one.
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                You’ll need to sign in again.
              </p>
              <Button
                type="button"
                variant="destructive"
                className="w-full sm:w-auto"
                disabled={revokingAll}
                onClick={() => void handleLogoutAll()}
              >
                {revokingAll ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <LogOut data-icon="inline-start" />
                )}
                Revoke All Sessions
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
