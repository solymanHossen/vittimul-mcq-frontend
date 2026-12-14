"use client"

import * as React from "react"
import { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@/components/auth-provider"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  BILLING_CYCLE_META,
  computeCycleSavingsPercent,
  formatBdtFromPaisa,
  formatLimitLabel,
  getPlanPriceForCycle,
} from "@/lib/plans"
import type { BillingCycle, SubscriptionPlanDto } from "@/types/plans"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  ArrowRight,
  Check,
  Crown,
  Lock,
  Minus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react"

const CYCLES: BillingCycle[] = ["MONTHLY", "QUARTERLY", "YEARLY", "LIFETIME"]

const PRICING_FAQ = [
  {
    q: "bKash, Nagad বা Rocket দিয়ে পেমেন্ট করলে কতক্ষণে প্ল্যান চালু হয়?",
    a: "Send Money করে আপনার মোবাইল নম্বর ও TrxID সাবমিট করলে আমাদের ভেরিফিকেশন টিম দ্রুত যাচাই করে প্ল্যান অ্যাক্টিভ করে দেয় এবং সাথে সাথে ইনভয়েস ও নোটিফিকেশন চলে আসে।",
  },
  {
    q: "১০০% প্রোমো বা স্কলারশিপ ভাউচার থাকলে কি সাথে সাথে চালু হবে?",
    a: "হ্যাঁ! প্রোমো কোড দেওয়ার পর মোট প্রদেয় পরিমাণ ৳0 হলে কোনো অপেক্ষা ছাড়াই সাথে সাথে আপনার প্ল্যান অ্যাক্টিভ হয়ে যায়।",
  },
  {
    q: "প্ল্যানের মেয়াদ শেষ হলে কি আমার পরীক্ষার রেজাল্ট ও রিভিশন হিস্ট্রি মুছে যাবে?",
    a: "কখনই না। মেয়াদ শেষ হলে আপনার অ্যাকাউন্ট নিরাপদে ফ্রি Starter প্ল্যানে ফিরে যাবে, কিন্তু আপনার সকল প্রগ্রেস, FSRS রিভিশন ও স্কোর হিস্ট্রি সম্পূর্ণ সুরক্ষিত থাকবে।",
  },
  {
    q: "একই TrxID দিয়ে কি একাধিকবার সাবমিট করা যাবে?",
    a: "সিকিউরিটির জন্য প্রতিটি TrxID ইউনিকভাবে লক করা থাকে, যাতে কোনো ডুপ্লিকেট বা অননুমোদিত ক্লেইম না হতে পারে। কোনো ভুল হলে আমাদের সাপোর্টে ইনভয়েস নম্বর জানালেই সমাধান পাবেন।",
  },
]

export function PricingPageClient() {
  const { status } = useAuth()
  const isAuthenticated = status === "authenticated"
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("YEARLY")

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.plans.catalog,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ plans: SubscriptionPlanDto[] }>("/plans", {
        signal,
      })
      return res.data
    },
    staleTime: 60 * 1000,
  })

  const plans = data?.plans ?? []

  return (
    <div lang="bn" className="container mx-auto flex flex-col gap-16 px-4 py-14 sm:px-6 lg:px-8">
      {/* Hero Header */}
      <section className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
        <Badge variant="secondary" className="gap-1.5 px-3 py-1">
          <Sparkles className="size-3.5" aria-hidden="true" />
          স্বচ্ছ ও নিরাপদ সাবস্ক্রিপশন প্ল্যান
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
          আপনার পরীক্ষার প্রস্তুতি অনুযায়ী সেরা প্ল্যান বেছে নিন
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          ফ্রি Starter দিয়ে শুরু করুন অথবা Pro ও Ultimate-এ আপগ্রেড করে
          আনলিমিটেড লাইভ মডেল টেস্ট, পূর্ণাঙ্গ প্রশ্নব্যাংক ও AI Tutor ব্যবহার
          করুন। bKash, Nagad ও Rocket সাপোর্টেড।
        </p>

        <ToggleGroup
          type="single"
          variant="outline"
          value={selectedCycle}
          onValueChange={(v) => {
            if (v) setSelectedCycle(v as BillingCycle)
          }}
          className="mt-2"
        >
          {CYCLES.map((cycle) => (
            <ToggleGroupItem
              key={cycle}
              value={cycle}
              className="px-3.5 text-xs sm:text-sm"
            >
              {BILLING_CYCLE_META[cycle].labelBn}
              {cycle === "YEARLY" && (
                <Badge variant="default" className="ml-1.5 text-[10px]">
                  ৩০% সাশ্রয়
                </Badge>
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>

      {/* Plan Cards */}
      <section>
        {isLoading ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-[460px] rounded-2xl" />
            <Skeleton className="h-[460px] rounded-2xl" />
            <Skeleton className="h-[460px] rounded-2xl" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {plans.map((plan) => {
              const pricePaisa = getPlanPriceForCycle(plan, selectedCycle)
              const savings = computeCycleSavingsPercent(
                plan.monthlyPricePaisa,
                pricePaisa,
                selectedCycle
              )
              const targetHref = isAuthenticated
                ? "/plans"
                : plan.tier === "FREE"
                  ? "/register"
                  : "/login?callbackUrl=%2Fplans"

              return (
                <Card
                  key={plan.id}
                  className={cn(
                    "flex flex-col justify-between",
                    plan.isPopular &&
                      "border-primary shadow-md ring-1 ring-primary/25"
                  )}
                >
                  <CardHeader className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-xl">{plan.name}</CardTitle>
                      {plan.badgeText && (
                        <Badge
                          variant={plan.isPopular ? "default" : "secondary"}
                        >
                          {plan.badgeText}
                        </Badge>
                      )}
                    </div>
                    <CardDescription>{plan.tagline}</CardDescription>

                    <div className="flex items-baseline gap-2 pt-3">
                      <span className="text-4xl font-bold tracking-tight text-foreground">
                        {formatBdtFromPaisa(pricePaisa)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {plan.tier === "FREE"
                          ? "চিরকাল ফ্রি"
                          : BILLING_CYCLE_META[selectedCycle].shortLabel}
                      </span>
                      {savings > 0 && (
                        <Badge variant="outline" className="ml-auto">
                          {savings}% ছাড়
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-1 flex-col gap-4">
                    <Separator />
                    <ul className="flex flex-col gap-3 text-sm text-foreground">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>

                  <CardFooter>
                    <Button
                      asChild
                      className="w-full"
                      size="lg"
                      variant={plan.isPopular ? "default" : "outline"}
                    >
                      <Link href={targetHref}>
                        {plan.tier === "FREE" ? (
                          <>
                            ফ্রি শুরু করুন
                            <ArrowRight data-icon="inline-end" />
                          </>
                        ) : (
                          <>
                            <Crown data-icon="inline-start" />
                            {plan.name} বেছে নিন
                          </>
                        )}
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {/* Security & Payment Trust Strip */}
      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-2">
            <Wallet className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">
              বাংলাদেশি MFS সাপোর্ট
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            bKash, Nagad এবং Rocket Send Money-এর মাধ্যমে সহজ ও ঝামেলাহীন
            পেমেন্ট।
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">
              সার্ভার-ভেরিফায়েড সিকিউরিটি
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            ইউনিক TrxID লক, আইডেমপটেন্ট ইনভয়েস এবং অডিট-লগড অ্যাডমিন ভেরিফিকেশন।
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-2">
            <Lock className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">কখনো প্রগ্রেস হারাবে না</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            যেকোনো সময় আপগ্রেড বা রিনিউয়াল বন্ধ করুন—আপনার স্কোর ও রিভিশন সবসময়
            নিরাপদ।
          </CardContent>
        </Card>
      </section>

      {/* Feature Comparison Table */}
      {plans.length > 0 && (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              বিস্তারিত ফিচার তুলনা
            </h2>
            <p className="text-sm text-muted-foreground">
              প্রতিটি প্ল্যানের দৈনিক লিমিট ও প্রিমিয়াম সুবিধার পূর্ণাঙ্গ তালিকা
            </p>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-52">ফিচার</TableHead>
                      {plans.map((p) => (
                        <TableHead key={p.id} className="text-center">
                          {p.name}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-medium">
                        দৈনিক মডেল টেস্ট ও ড্রিল
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell key={p.id} className="text-center">
                          {formatLimitLabel(p.dailyExamLimit, "Exams")}
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium">
                        দৈনিক AI Tutor সহায়তা
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell key={p.id} className="text-center">
                          {formatLimitLabel(p.dailyAiTutorLimit, "Queries")}
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium">
                        ফ্রেন্ড চ্যালেঞ্জ রুম
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell key={p.id} className="text-center">
                          {formatLimitLabel(
                            p.maxFriendChallengesPerDay,
                            "Rooms"
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                    {[
                      {
                        label: "প্রিমিয়াম প্রশ্নব্যাংক আর্কাইভ",
                        key: "canAccessPremiumQuestionBank" as const,
                      },
                      {
                        label: "বিস্তারিত উইকনেস অ্যানালিটিক্স",
                        key: "canAccessDetailedAnalytics" as const,
                      },
                      {
                        label: "বিজ্ঞাপনমুক্ত ফোকাসড মোড",
                        key: "adFree" as const,
                      },
                      {
                        label: "প্রাইওরিটি মেন্টর ও সাপোর্ট",
                        key: "canAccessPrioritySupport" as const,
                      },
                    ].map((row) => (
                      <TableRow key={row.key}>
                        <TableCell className="font-medium">
                          {row.label}
                        </TableCell>
                        {plans.map((p) => (
                          <TableCell key={p.id} className="text-center">
                            {p[row.key] ? (
                              <Check
                                className="mx-auto size-4 text-primary"
                                aria-label="Included"
                              />
                            ) : (
                              <Minus
                                className="mx-auto size-4 text-muted-foreground"
                                aria-label="Not included"
                              />
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Pricing FAQ */}
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <h2 className="text-center text-2xl font-bold tracking-tight text-foreground">
          সাবস্ক্রিপশন ও পেমেন্ট সংক্রান্ত সাধারণ প্রশ্ন
        </h2>
        <Card>
          <CardContent className="pt-4">
            <Accordion type="single" collapsible>
              {PRICING_FAQ.map((item, idx) => (
                <AccordionItem key={item.q} value={`faq-${idx}`}>
                  <AccordionTrigger className="text-left text-sm font-medium sm:text-base">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
