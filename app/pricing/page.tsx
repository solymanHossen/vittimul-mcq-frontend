import type { Metadata } from "next"
import { Navbar } from "@/components/navbar"
import { LandingFooter } from "@/components/landing-footer"
import { PricingPageClient } from "@/components/pricing-page-client"

export const metadata: Metadata = {
  title: { absolute: "প্ল্যান ও সাবস্ক্রিপশন | ভিত্তিমূল MCQ" },
  description:
    "ভিত্তিমূল MCQ-এর ফ্রি, Pro এবং Ultimate সাবস্ক্রিপশন প্ল্যান—bKash, Nagad ও Rocket পেমেন্ট সাপোর্টসহ।",
  alternates: { canonical: "/pricing" },
}

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar locale="bn" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <PricingPageClient />
      </main>
      <LandingFooter />
    </div>
  )
}
