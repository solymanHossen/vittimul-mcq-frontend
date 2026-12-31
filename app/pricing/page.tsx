import type { Metadata } from "next"
import { Navbar } from "@/components/navbar"
import { LandingFooter } from "@/components/landing-footer"
import { PricingPageClient } from "@/components/pricing-page-client"
import { billingCycleSchema } from "@/lib/validators/plans"

export const metadata: Metadata = {
  title: { absolute: "প্ল্যান ও সাবস্ক্রিপশন | ভিত্তিমূল MCQ" },
  description:
    "ভিত্তিমূল MCQ-এর ফ্রি, Pro এবং Ultimate সাবস্ক্রিপশন প্ল্যান—bKash, Nagad ও Rocket পেমেন্ট সাপোর্টসহ।",
  alternates: { canonical: "/pricing" },
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; cycle?: string }>
}) {
  const selection = await searchParams
  const cycle = billingCycleSchema.safeParse(selection.cycle)
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar locale="bn" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <PricingPageClient
          initialCycle={cycle.success ? cycle.data : "YEARLY"}
          initialPlanId={
            typeof selection.plan === "string"
              ? selection.plan.slice(0, 40)
              : undefined
          }
        />
      </main>
      <LandingFooter />
    </div>
  )
}
