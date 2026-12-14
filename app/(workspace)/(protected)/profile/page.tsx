import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { AccountSettingsClient } from "@/components/platform/account-settings-client"

export const metadata: Metadata = {
  title: "Profile",
  description: "Manage your Vittimul MCQ profile and account details.",
}

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }

  return <AccountSettingsClient user={session.user} defaultTab="profile" />
}
