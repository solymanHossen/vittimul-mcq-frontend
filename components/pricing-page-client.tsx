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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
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
  AlertCircle,
  ArrowRight,
  Check,
  Lock,
  Minus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react"

const CYCLES: BillingCycle[] = [
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUAL",
  "YEARLY",
  "LIFETIME",
]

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
    a: "সিকিউরিটির জন্য প্রতিটি TrxID ইউনিকভাবে লক করা থাকে, যাতে কোনো ডুপ্লিকেট বা অননুমোদিত ক্লেইম না হতে পারে।",
  },
]

export function PricingPageClient() {
  const { status } = useAuth()
  const isAuthenticated = status === "authenticated"
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("YEARLY")

  const { data, isLoading, isError, refetch } = useQuery({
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
  const maxYearlySavings = plans.reduce((max, plan) => {
    const savings = computeCycleSavingsPercent(
      plan.monthlyPricePaisa,
      getPlanPriceForCycle(plan, "YEARLY"),
      "YEARLY"
    )
    return Math.max(max, savings)
  }, 0)

  return (
    <div
      lang="bn"
      className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8 flex flex-col gap-14 py-12"
    >
      {/* Clean Hero + Floating Pill Cycle Switcher */}
      <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
          সহজ ও স্বচ্ছ সাবস্ক্রিপশন প্ল্যান
        </h1>

        <div className="max-w-full overflow-x-auto rounded-lg border border-border/70 bg-card p-1.5 shadow-2xs">
          <ToggleGroup
            type="single"
            value={selectedCycle}
            onValueChange={(v) => {
              if (v) setSelectedCycle(v as BillingCycle)
            }}
            className="gap-1"
          >
            {CYCLES.map((cycle) => (
              <ToggleGroupItem
                key={cycle}
                value={cycle}
                className="h-9 rounded-md border-0 px-4 text-xs font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:text-sm"
              >
                {BILLING_CYCLE_META[cycle].labelBn}
                {cycle === "YEARLY" && maxYearlySavings > 0 && (
                  <span className="ml-1.5 rounded-sm bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-bold">
                    -{maxYearlySavings}%
                  </span>
                )}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </section>

      {/* Borderless Elevated Plan Cards */}
      <section>
        {isError ? (
          <Alert variant="destructive" className="mx-auto max-w-xl rounded-lg">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>প্ল্যান লোড করা যায়নি</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                সাবস্ক্রিপশন প্ল্যান তথ্য আনতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
              >
                <RefreshCw data-icon="inline-start" />
                আবার চেষ্টা করুন
              </Button>
            </AlertDescription>
          </Alert>
        ) : isLoading ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-[29rem] rounded-lg" />
            <Skeleton className="h-[29rem] rounded-lg" />
            <Skeleton className="h-[29rem] rounded-lg" />
          </div>
        ) : plans.length === 0 ? (
          <Alert className="mx-auto max-w-xl rounded-lg">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>প্ল্যান আপডেট হচ্ছে</AlertTitle>
            <AlertDescription>
              সাবস্ক্রিপশন প্ল্যানগুলো শীঘ্রই প্রকাশ করা হবে। এখন ফ্রি অ্যাকাউন্ট তৈরি করে প্রস্তুতি শুরু করতে পারেন।
            </AlertDescription>
          </Alert>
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
                    "flex flex-col justify-between border-0 shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:shadow-xl",
                    plan.isPopular
                      ? "bg-linear-to-br from-card via-card to-primary/[0.08] ring-2 ring-primary/25"
                      : "bg-card"
                  )}
                >
                  <CardHeader className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-xl font-semibold tracking-tight">
                        {plan.name}
                      </CardTitle>
                      {plan.badgeText && (
                        <Badge
                          variant={plan.isPopular ? "default" : "secondary"}
                        >
                          {plan.badgeText}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {plan.tagline}
                    </p>

                    <div className="flex items-baseline gap-2 pt-2">
                      <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">
                        {formatBdtFromPaisa(pricePaisa)}
                      </span>
                      <span className="text-sm font-medium text-muted-foreground">
                        {plan.tier === "FREE"
                          ? "চিরকাল ফ্রি"
                          : BILLING_CYCLE_META[selectedCycle].shortLabel}
                      </span>
                      {savings > 0 && (
                        <Badge variant="success" className="ml-auto">
                          {savings}% সাশ্রয়
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-1 flex-col gap-5">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-sm bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                        {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                      </span>
                      <span className="rounded-sm bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                        {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor")}
                      </span>
                    </div>

                    <Separator className="bg-border/50" />

                    <ul className="flex flex-1 flex-col gap-3 text-sm text-foreground">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                            <Check
                              className="size-3"
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="leading-snug">{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      asChild
                      size="lg"
                      className="mt-2 h-11 w-full rounded-md text-[15px] font-semibold"
                      variant={plan.isPopular ? "default" : "outline"}
                    >
                      <Link href={targetHref}>
                        {plan.tier === "FREE"
                          ? "ফ্রি শুরু করুন"
                          : `${plan.name} বেছে নিন`}
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {/* Dashboard-Style Trust Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: "বাংলাদেশি MFS পেমেন্ট",
            body: "bKash, Nagad এবং Rocket Send Money সাপোর্ট।",
            icon: Wallet,
          },
          {
            title: "সার্ভার-ভেরিফায়েড সিকিউরিটি",
            body: "ইউনিক TrxID লক ও অডিট-লগড ভেরিফিকেশন।",
            icon: ShieldCheck,
          },
          {
            title: "নিরাপদ প্রগ্রেস",
            body: "মেয়াদ শেষ হলেও স্কোর ও রিভিশন হিস্ট্রি সুরক্ষিত।",
            icon: Lock,
          },
        ].map(({ title, body, icon: Icon }) => (
          <div
            key={title}
            className="flex items-center gap-4 rounded-lg border border-border/60 bg-card p-5 shadow-2xs"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
              <Icon className="size-5" strokeWidth={1.85} aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-base font-semibold text-foreground">{title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {body}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* Feature Comparison Table */}
      {plans.length > 0 && (
        <section className="flex flex-col gap-5">
          <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
            ফিচার তুলনা
          </h2>

          <Card className="border-0 py-0 shadow-sm">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="min-w-52 px-6 py-4">
                        ফিচার
                      </TableHead>
                      {plans.map((p) => (
                        <TableHead
                          key={p.id}
                          className="px-6 py-4 text-center font-semibold"
                        >
                          {p.name}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="px-6 py-4 font-medium">
                        দৈনিক মডেল টেস্ট
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell
                          key={p.id}
                          className="px-6 py-4 text-center tabular-nums"
                        >
                          {formatLimitLabel(p.dailyExamLimit, "Exams")}
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell className="px-6 py-4 font-medium">
                        দৈনিক AI Tutor
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell
                          key={p.id}
                          className="px-6 py-4 text-center tabular-nums"
                        >
                          {formatLimitLabel(p.dailyAiTutorLimit, "Queries")}
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell className="px-6 py-4 font-medium">
                        ফ্রেন্ড চ্যালেঞ্জ রুম
                      </TableCell>
                      {plans.map((p) => (
                        <TableCell
                          key={p.id}
                          className="px-6 py-4 text-center tabular-nums"
                        >
                          {formatLimitLabel(
                            p.maxFriendChallengesPerDay,
                            "Rooms"
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                    {[
                      {
                        label: "প্রিমিয়াম প্রশ্নব্যাংক",
                        key: "canAccessPremiumQuestionBank" as const,
                      },
                      {
                        label: "ডিটেইলড অ্যানালিটিক্স",
                        key: "canAccessDetailedAnalytics" as const,
                      },
                      {
                        label: "বিজ্ঞাপনমুক্ত মোড",
                        key: "adFree" as const,
                      },
                      {
                        label: "প্রাইওরিটি সাপোর্ট",
                        key: "canAccessPrioritySupport" as const,
                      },
                    ].map((row) => (
                      <TableRow key={row.key}>
                        <TableCell className="px-6 py-4 font-medium">
                          {row.label}
                        </TableCell>
                        {plans.map((p) => (
                          <TableCell key={p.id} className="px-6 py-4 text-center">
                            {p[row.key] ? (
                              <span className="mx-auto flex size-6 items-center justify-center rounded-full bg-success-subtle text-success">
                                <Check
                                  className="size-3.5"
                                  strokeWidth={2.5}
                                  aria-hidden="true"
                                />
                                <span className="sr-only">Included</span>
                              </span>
                            ) : (
                              <>
                                <Minus
                                  className="mx-auto size-4 text-muted-foreground/60"
                                  aria-hidden="true"
                                />
                                <span className="sr-only">Not included</span>
                              </>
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

      {/* FAQ */}
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
          সাধারণ প্রশ্ন
        </h2>
        <Card className="border-0 shadow-sm">
          <CardContent>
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
