"use client"

import { PlansHubClient } from "@/components/platform/plans-hub-client"
import { Badge } from "@/components/ui/badge"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { ShieldCheck } from "lucide-react"
import type { BillingCycle } from "@/types/plans"

const FAQ = [
  {
    question: "পেমেন্ট করার পর কখন প্ল্যান চালু হবে?",
    answer:
      "bKash, Nagad বা Rocket দিয়ে পাঠানো পেমেন্টের নম্বর ও TrxID জমা দিন। যাচাইয়ের পর প্ল্যান চালু হবে। শুধু পেমেন্ট জমা দিলেই সাবস্ক্রিপশন সক্রিয় হয় না। Billing History থেকে অবস্থা দেখতে পারবেন।",
  },
  {
    question: "প্রোমো কোড কীভাবে ব্যবহার করব?",
    answer:
      "প্ল্যান বেছে checkout-এ কোড লিখে Apply করুন। ছাড় ও মোট মূল্য দেখার পর পেমেন্ট করুন। সম্পূর্ণ ছাড় হলে কোনো টাকা পাঠাতে হবে না।",
  },
  {
    question: "আমার কার্ড বা মোবাইল ওয়ালেটের PIN লাগবে?",
    answer:
      "না। আমরা কার্ড নম্বর, ওয়ালেট PIN বা পেমেন্ট OTP চাই না। আপনার নিজের ওয়ালেট অ্যাপে পেমেন্ট করে শুধু প্রেরকের নম্বর ও TrxID জমা দিন।",
  },
  {
    question: "মেয়াদ শেষ হলে আমার পড়াশোনার তথ্য থাকবে?",
    answer:
      "প্ল্যানের মেয়াদ শেষ হলে ফ্রি প্ল্যানে ফিরে যাবেন। পরীক্ষার ফল ও পড়াশোনার প্রগ্রেস আপনার অ্যাকাউন্টে থাকবে।",
  },
] as const

interface PricingProps {
  compact?: boolean
  initialCycle?: BillingCycle
  initialPlanId?: string
}

export function PricingSection({
  compact = false,
  initialCycle,
  initialPlanId,
}: PricingProps) {
  const Heading = compact ? "h2" : "h1"
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-title"
      className="bg-muted/20 py-12 sm:py-20"
    >
      <div className="mx-auto flex w-full max-w-(--site-container-max) flex-col gap-8 px-4 sm:gap-10 sm:px-6 lg:px-8">
        <header
          lang="bn"
          className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center"
        >
          <Badge variant="secondary">
            <ShieldCheck data-icon="inline-start" aria-hidden="true" />
            আপনার প্রস্তুতি, আপনার প্ল্যান
          </Badge>
          <Heading
            id="pricing-title"
            className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl"
          >
            ছোট শুরু। বড় প্রস্তুতি।
          </Heading>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            ফ্রি দিয়ে শুরু করুন। আরও অনুশীলন, প্রশ্নব্যাংক ও শেখার সুবিধার জন্য নিজের
            প্ল্যান বেছে নিন। সব মূল্য বাংলাদেশি টাকায়।
          </p>
        </header>
        <PlansHubClient
          variant={compact ? "landing" : "public"}
          initialCycle={initialCycle}
          initialPlanId={initialPlanId}
        />
        {!compact && (
          <section
            lang="bn"
            aria-labelledby="billing-faq"
            className="mx-auto flex w-full max-w-3xl flex-col gap-4"
          >
            <h2 id="billing-faq" className="text-center text-2xl font-semibold">
              পেমেন্ট ও প্ল্যান নিয়ে প্রশ্ন
            </h2>
            <Accordion type="single" collapsible>
              {FAQ.map(({ question, answer }, index) => (
                <AccordionItem key={question} value={`billing-${index}`}>
                  <AccordionTrigger className="text-left">
                    {question}
                  </AccordionTrigger>
                  <AccordionContent className="leading-relaxed text-muted-foreground">
                    {answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        )}
      </div>
    </section>
  )
}

export function PricingPageClient(props: PricingProps) {
  return <PricingSection {...props} />
}
