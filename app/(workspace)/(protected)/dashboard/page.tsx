import type { Metadata } from "next"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"

export const metadata: Metadata = { title: "Dashboard" }

export default function DashboardPage() {
  return <DashboardHubClient />
}
