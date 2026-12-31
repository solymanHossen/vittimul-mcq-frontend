import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { AccountSettingsClient } from "@/components/platform/account-settings-client"

export const metadata: Metadata = {
  title: "Settings",
  description: "Update your password and manage active device sessions.",
}

export default async function SettingsPage() {
  const session = await requireServerSession()

  return <AccountSettingsClient user={session.user} defaultTab="security" />
}
