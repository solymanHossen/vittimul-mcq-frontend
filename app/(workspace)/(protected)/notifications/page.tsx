import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { NotificationsCenterClient } from "@/components/platform/notifications-center-client"

export const metadata: Metadata = { title: "Notifications" }

export default async function NotificationsPage() {
  await requireServerSession()
  return <NotificationsCenterClient />
}
