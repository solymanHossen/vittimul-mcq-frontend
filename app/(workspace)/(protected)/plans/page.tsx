import type { Metadata } from "next"
import { PlansHubClient } from "@/components/platform/plans-hub-client"

export const metadata: Metadata = {
  title: "Plans & Billing",
  description:
    "Manage your Vittimul MCQ subscription, daily usage limits, promo vouchers, and bKash/Nagad/Rocket billing history.",
}

export default function PlansPage() {
  return <PlansHubClient />
}
