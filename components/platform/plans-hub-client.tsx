"use client"

import * as React from "react"
import { useMemo, useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import {
  BILLING_CYCLE_META,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PLAN_TIER_RANK,
  computeCycleSavingsPercent,
  formatBdtFromPaisa,
  formatLimitLabel,
  getPlanPriceForCycle,
} from "@/lib/plans"
import type { PaginationMeta } from "@/lib/pagination"
import type {
  BillingCycle,
  CheckoutQuoteDto,
  MfsMerchantOption,
  PaymentOrderDto,
  SubscriptionPlanDto,
  UserEntitlementSnapshot,
} from "@/types/plans"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Spinner } from "@/components/ui/spinner"
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  FileText,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  Swords,
  Tag,
  Timer,
  Wallet,
} from "lucide-react"

interface PlansCatalogResponse {
  plans: SubscriptionPlanDto[]
  mfsOptions: MfsMerchantOption[]
  entitlements: UserEntitlementSnapshot | null
}

interface BillingSummaryResponse {
  entitlements: UserEntitlementSnapshot
  orders: PaymentOrderDto[]
  ordersPagination: PaginationMeta
  mfsOptions: MfsMerchantOption[]
}

const CYCLES: BillingCycle[] = ["MONTHLY", "QUARTERLY", "YEARLY", "LIFETIME"]
const EMPTY_MFS_OPTIONS: MfsMerchantOption[] = []

const MODAL_INPUT_CLASS =
  "h-12 rounded-2xl border-border/70 bg-secondary/35 px-4 text-[15px] shadow-none focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:shadow-none"
const MODAL_TEXTAREA_CLASS =
  "rounded-2xl border-border/70 bg-secondary/35 px-4 py-3 text-[15px] shadow-none focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15"

function formatDateShort(ms: number | null): string {
  if (!ms) return "—"
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function makeIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `chk_${crypto.randomUUID()}`
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function PlansHubClient() {
  const queryClient = useQueryClient()
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("YEARLY")
  const [ordersPage, setOrdersPage] = useState(1)

  // Checkout dialog state
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlanDto | null>(
    null
  )
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState("")
  const [mfsMethod, setMfsMethod] = useState<"BKASH" | "NAGAD" | "ROCKET">(
    "BKASH"
  )
  const [couponInput, setCouponInput] = useState("")
  const [appliedQuote, setAppliedQuote] = useState<CheckoutQuoteDto | null>(
    null
  )
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [senderNumber, setSenderNumber] = useState("")
  const [transactionId, setTransactionId] = useState("")
  const [paymentNote, setPaymentNote] = useState("")
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  // Invoice receipt modal
  const [receiptOrder, setReceiptOrder] = useState<PaymentOrderDto | null>(null)

  const { data: catalogData, isLoading: catalogLoading } = useQuery({
    queryKey: queryKeys.plans.catalog,
    queryFn: async ({ signal }) => {
      const res = await api.get<PlansCatalogResponse>("/plans", { signal })
      return res.data
    },
    staleTime: 60 * 1000,
  })

  const { data: billingData, isLoading: billingLoading } = useQuery({
    queryKey: queryKeys.plans.subscription({ page: ordersPage, pageSize: 8 }),
    queryFn: async ({ signal }) => {
      const res = await api.get<BillingSummaryResponse>(
        `/plans/subscription?page=${ordersPage}&pageSize=8`,
        { signal }
      )
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const plans = catalogData?.plans ?? []
  const mfsOptions =
    billingData?.mfsOptions ?? catalogData?.mfsOptions ?? EMPTY_MFS_OPTIONS
  const entitlements =
    billingData?.entitlements ?? catalogData?.entitlements ?? null
  const orders = billingData?.orders ?? []
  const ordersPagination = billingData?.ordersPagination

  const activeMfs = useMemo(
    () => mfsOptions.find((m) => m.method === mfsMethod) ?? mfsOptions[0],
    [mfsOptions, mfsMethod]
  )

  const quoteMutation = useMutation({
    mutationFn: async (vars: {
      planId: string
      billingCycle: BillingCycle
      couponCode?: string
    }) => {
      const res = await api.post<{ quote: CheckoutQuoteDto }>(
        "/plans/quote",
        vars
      )
      return res.data.quote
    },
    onSuccess: (quote) => {
      setAppliedQuote(quote)
      setQuoteError(null)
      if (quote.coupon) {
        toast.success(
          `Promo "${quote.coupon.code}" applied — saved ${formatBdtFromPaisa(quote.discountPaisa)}`
        )
      }
    },
    onError: (err) => {
      setAppliedQuote(null)
      setQuoteError(
        err instanceof ApiError ? err.message : "Could not apply promo code."
      )
    },
  })

  const checkoutMutation = useMutation({
    mutationFn: async (payload: {
      planId: string
      billingCycle: BillingCycle
      paymentMethod: "BKASH" | "NAGAD" | "ROCKET" | "FREE_TIER" | "PROMO_FULL"
      couponCode?: string
      senderNumber?: string
      transactionId?: string
      paymentNote?: string
      idempotencyKey: string
    }) => {
      const res = await api.post<{
        order: PaymentOrderDto
        activated: boolean
      }>("/plans/checkout", payload)
      return res.data
    },
    onSuccess: (data) => {
      setCheckoutPlan(null)
      setCheckoutError(null)
      setAppliedQuote(null)
      setCouponInput("")
      setSenderNumber("")
      setTransactionId("")
      setPaymentNote("")

      void queryClient.invalidateQueries({ queryKey: queryKeys.plans.all })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      window.dispatchEvent(new Event("vittimul:workspace-updated"))

      if (data.activated) {
        toast.success(`${data.order.planName} চালু হয়েছে!`)
      } else {
        toast.success(
          `পেমেন্ট জমা হয়েছে (${data.order.invoiceNumber})। ভেরিফিকেশনের পর প্ল্যান চালু হবে।`
        )
      }
      setReceiptOrder(data.order)
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Checkout failed. Please check your details and try again."
      setCheckoutError(msg)
      toast.error(msg)
    },
  })

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/plans/subscription/cancel", {
        reason: "User requested cancellation at period end",
      })
      return res.data
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.plans.all })
      toast.success(
        "Renewal cancelled. Your plan stays active until the period ends."
      )
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not cancel subscription."
      )
    },
  })

  const openCheckout = (plan: SubscriptionPlanDto) => {
    setCheckoutPlan(plan)
    setCheckoutIdempotencyKey(makeIdempotencyKey())
    setCouponInput("")
    setAppliedQuote(null)
    setQuoteError(null)
    setCheckoutError(null)
    setSenderNumber("")
    setTransactionId("")
    setPaymentNote("")
  }

  const handleApplyCoupon = () => {
    if (!checkoutPlan) return
    const trimmed = couponInput.trim().toUpperCase()
    if (!trimmed) {
      setAppliedQuote(null)
      setQuoteError(null)
      return
    }
    quoteMutation.mutate({
      planId: checkoutPlan.id,
      billingCycle: selectedCycle,
      couponCode: trimmed,
    })
  }

  const handleCopyNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num)
      toast.success(`Copied ${num}`)
    } catch {
      toast.error("Could not copy number")
    }
  }

  const checkoutSubtotal = checkoutPlan
    ? getPlanPriceForCycle(checkoutPlan, selectedCycle)
    : 0
  const checkoutDiscount = appliedQuote?.discountPaisa ?? 0
  const checkoutFinal = appliedQuote
    ? appliedQuote.finalAmountPaisa
    : checkoutSubtotal
  const isInstantActivation =
    checkoutPlan?.tier === "FREE" || checkoutFinal === 0

  const handleSubmitCheckout = (e: React.FormEvent) => {
    e.preventDefault()
    if (!checkoutPlan) return
    setCheckoutError(null)

    const paymentMethod =
      checkoutPlan.tier === "FREE"
        ? "FREE_TIER"
        : checkoutFinal === 0
          ? "PROMO_FULL"
          : mfsMethod

    checkoutMutation.mutate({
      planId: checkoutPlan.id,
      billingCycle: selectedCycle,
      paymentMethod,
      couponCode: appliedQuote?.coupon?.code,
      senderNumber: isInstantActivation ? undefined : senderNumber.trim(),
      transactionId: isInstantActivation ? undefined : transactionId.trim(),
      paymentNote: paymentNote.trim() || undefined,
      idempotencyKey: checkoutIdempotencyKey,
    })
  }

  if (catalogLoading && billingLoading) {
    return (
      <div
        className="flex flex-col gap-6"
        role="status"
        aria-label="Loading plans"
        aria-busy="true"
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[28rem] rounded-3xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    )
  }

  const currentPlan = entitlements?.plan
  const currentSub = entitlements?.subscription
  const usage = entitlements?.usage
  const ent = entitlements?.entitlements
  const isStaffBypass = Boolean(entitlements?.isStaffBypass)

  const quotaCards = [
    {
      label: "Exams Today",
      used: usage?.examsUsedToday ?? 0,
      limit: ent?.dailyExamLimit ?? null,
      icon: Timer,
    },
    {
      label: "AI Tutor Today",
      used: usage?.aiTutorUsedToday ?? 0,
      limit: ent?.dailyAiTutorLimit ?? null,
      icon: Bot,
    },
    {
      label: "Challenges Today",
      used: usage?.challengesCreatedToday ?? 0,
      limit: ent?.maxFriendChallengesPerDay ?? null,
      icon: Swords,
    },
  ]

  const perkPills = [
    {
      label: "Premium Bank",
      enabled: Boolean(ent?.canAccessPremiumQuestionBank),
    },
    {
      label: "Analytics",
      enabled: Boolean(ent?.canAccessDetailedAnalytics),
    },
    {
      label: "Ad-Free",
      enabled: Boolean(ent?.adFree),
    },
    {
      label: "Priority Support",
      enabled: Boolean(ent?.canAccessPrioritySupport),
    },
  ]

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-7">
      <h1 className="sr-only">Plans & Billing</h1>

      {/* Row 1: Dashboard-Style 4 KPI Cards (Active Plan + 3 Live Daily Quotas) */}
      {entitlements && currentPlan && (
        <section
          aria-label="Subscription status and daily usage"
          className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
        >
          {/* Active Plan Metric Card */}
          <div className="group relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.09] p-4 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:to-primary/[0.15] hover:shadow-lg sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-muted-foreground">
                Active Plan
              </span>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary/80 text-primary-foreground shadow-xs transition-transform duration-300 group-hover:scale-110">
                <Crown className="size-4" strokeWidth={1.85} aria-hidden="true" />
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {currentPlan.tier === "FREE"
                    ? "Starter"
                    : currentPlan.tier === "PRO"
                      ? "Pro"
                      : "Ultimate"}
                </p>
                {isStaffBypass ? (
                  <Badge variant="success">Staff</Badge>
                ) : currentSub?.cancelAtPeriodEnd ? (
                  <Badge variant="warning">Ending</Badge>
                ) : (
                  <Badge
                    variant={
                      currentPlan.tier === "FREE" ? "secondary" : "success"
                    }
                  >
                    Active
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {currentSub?.currentPeriodEndMs
                  ? `${currentSub.daysRemaining ?? 0} days left · ${formatDateShort(currentSub.currentPeriodEndMs)}`
                  : currentPlan.tier === "FREE"
                    ? "Free forever"
                    : "Lifetime access"}
              </p>
            </div>
          </div>

          {/* 3 Daily Quota Metric Cards */}
          {quotaCards.map(({ label, used, limit, icon: Icon }) => {
            const unlimited = limit === null || isStaffBypass
            const pct =
              unlimited || !limit
                ? 100
                : Math.min(100, Math.round((used / limit) * 100))
            const nearCap = !unlimited && limit > 0 && used >= limit

            return (
              <div
                key={label}
                className={cn(
                  "group relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl p-4 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:shadow-lg sm:p-5",
                  nearCap
                    ? "bg-linear-to-br from-card via-card to-warning/[0.08] hover:to-warning/[0.14]"
                    : "bg-linear-to-br from-card via-card to-primary/[0.045] hover:to-primary/[0.1]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-muted-foreground">
                    {label}
                  </span>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-xl transition-all duration-300 group-hover:scale-110",
                      nearCap
                        ? "bg-warning-subtle text-warning"
                        : "bg-secondary/80 text-muted-foreground group-hover:bg-primary/14 group-hover:text-primary"
                    )}
                  >
                    <Icon
                      className="size-4"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums sm:text-4xl">
                      {used}
                    </p>
                    <span className="text-sm font-medium text-muted-foreground">
                      {unlimited ? "/ ∞" : `/ ${limit}`}
                    </span>
                  </div>
                  <Progress
                    value={unlimited ? 100 : pct}
                    className="h-1.5"
                  />
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Row 2: Sleek Entitlement Strip + Cancel Renewal Action */}
      {entitlements && currentPlan && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {perkPills.map((perk) => (
              <Badge
                key={perk.label}
                variant={perk.enabled ? "success" : "secondary"}
                dot={perk.enabled}
              >
                {perk.label}
              </Badge>
            ))}
          </div>

          {currentSub &&
            currentPlan.tier !== "FREE" &&
            !currentSub.cancelAtPeriodEnd &&
            currentSub.currentPeriodEndMs !== null && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs text-muted-foreground hover:text-destructive"
                  >
                    Cancel renewal
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-3xl">
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Cancel subscription renewal?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Your {currentPlan.name} access remains active until{" "}
                      {formatDateShort(currentSub.currentPeriodEndMs)}. All
                      progress and exam scores stay completely safe.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-full">
                      Keep Plan
                    </AlertDialogCancel>
                    <AlertDialogAction
                      className="rounded-full"
                      onClick={() => cancelMutation.mutate()}
                      disabled={cancelMutation.isPending}
                    >
                      {cancelMutation.isPending && (
                        <Spinner data-icon="inline-start" />
                      )}
                      Confirm Cancel
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
        </div>
      )}

      {/* Row 3: Plans Grid with Floating Pill Billing Cycle Switcher */}
      <section aria-label="Subscription plans" className="flex flex-col gap-5">
        <div className="flex flex-col items-start justify-between gap-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Plans
            </h2>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-2 text-xs font-semibold text-muted-foreground shadow-xs tabular-nums">
              {plans.length}
            </span>
          </div>

          <div className="max-w-full overflow-x-auto rounded-full bg-card p-1.5 shadow-sm">
            <ToggleGroup
              type="single"
              value={selectedCycle}
              onValueChange={(val) => {
                if (val) setSelectedCycle(val as BillingCycle)
              }}
              className="gap-1"
            >
              {CYCLES.map((cycle) => (
                <ToggleGroupItem
                  key={cycle}
                  value={cycle}
                  className="h-9 rounded-full border-0 px-3.5 text-xs font-medium data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:px-4 sm:text-sm"
                >
                  {BILLING_CYCLE_META[cycle].labelBn}
                  {cycle === "YEARLY" && (
                    <span className="ml-1.5 rounded-full bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold">
                      -30%
                    </span>
                  )}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const pricePaisa = getPlanPriceForCycle(plan, selectedCycle)
            const savingsPct = computeCycleSavingsPercent(
              plan.monthlyPricePaisa,
              pricePaisa,
              selectedCycle
            )
            const isCurrent = currentPlan?.id === plan.id
            const isHigherTier =
              currentPlan &&
              PLAN_TIER_RANK[plan.tier] > PLAN_TIER_RANK[currentPlan.tier]
            const isPaidCycleUnavailable =
              plan.tier !== "FREE" && pricePaisa <= 0

            return (
              <Card
                key={plan.id}
                className={cn(
                  "flex flex-col justify-between border-0 shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1.5 hover:shadow-xl",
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

                  <p className="text-sm text-muted-foreground">{plan.tagline}</p>

                  <div className="flex items-baseline gap-2 pt-2">
                    <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">
                      {formatBdtFromPaisa(pricePaisa)}
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      {plan.tier === "FREE"
                        ? "forever"
                        : BILLING_CYCLE_META[selectedCycle].shortLabel}
                    </span>
                    {savingsPct > 0 && (
                      <Badge variant="success" className="ml-auto">
                        Save {savingsPct}%
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-5">
                  {/* Compact Quota Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-foreground">
                      {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                    </span>
                    <span className="rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-foreground">
                      {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor")}
                    </span>
                    <span className="rounded-full bg-secondary/75 px-3 py-1 text-xs font-medium text-foreground">
                      {formatLimitLabel(
                        plan.maxFriendChallengesPerDay,
                        "Battles"
                      )}
                    </span>
                  </div>

                  <Separator className="bg-border/50" />

                  <ul className="flex flex-1 flex-col gap-3 text-sm text-foreground">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                          <Check
                            className="size-3"
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="leading-snug">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    size="lg"
                    className="mt-2 h-12 w-full rounded-full text-[15px] font-medium"
                    variant={
                      isCurrent && plan.tier === "FREE"
                        ? "secondary"
                        : plan.isPopular
                          ? "default"
                          : "outline"
                    }
                    disabled={
                      isPaidCycleUnavailable ||
                      (isCurrent && plan.tier === "FREE")
                    }
                    onClick={() => openCheckout(plan)}
                  >
                    {isCurrent && plan.tier === "FREE" ? (
                      <>
                        <CheckCircle2 data-icon="inline-start" />
                        Active Plan
                      </>
                    ) : isCurrent ? (
                      <>
                        <Sparkles data-icon="inline-start" />
                        Renew / Extend
                      </>
                    ) : isHigherTier ? (
                      <>
                        Upgrade to {plan.name}
                        <ArrowRight data-icon="inline-end" />
                      </>
                    ) : (
                      <>
                        Select {plan.name}
                        <ArrowRight data-icon="inline-end" />
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* Row 4: Clean Billing & Invoice History Card */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle>
            <h2>Billing History</h2>
          </CardTitle>
          <CardAction>
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-secondary/70 px-2.5 text-xs font-semibold text-muted-foreground tabular-nums">
              {ordersPagination?.total ?? orders.length}
            </span>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {orders.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileText />
                </EmptyMedia>
                <EmptyTitle>No invoices yet</EmptyTitle>
                <EmptyDescription>
                  Your subscription receipts and bKash, Nagad, or Rocket
                  verification records will show here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-border/50">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/35 hover:bg-secondary/35">
                      <TableHead>Invoice</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Receipt</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((order) => {
                      const statusMeta = ORDER_STATUS_LABELS[order.status]
                      return (
                        <TableRow key={order.id}>
                          <TableCell className="font-mono text-xs font-medium">
                            {order.invoiceNumber}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {order.planName}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {BILLING_CYCLE_META[order.billingCycle].label}
                                {order.couponCode
                                  ? ` · ${order.couponCode}`
                                  : ""}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm font-medium">
                                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              </span>
                              {order.transactionId && (
                                <span className="font-mono text-xs text-muted-foreground">
                                  {order.transactionId}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-semibold tabular-nums">
                            {formatBdtFromPaisa(order.finalAmountPaisa)}
                            {order.discountPaisa > 0 && (
                              <span className="block text-xs font-normal text-muted-foreground line-through">
                                {formatBdtFromPaisa(order.subtotalPaisa)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={statusMeta.variant} dot>
                                {statusMeta.label}
                              </Badge>
                              {order.rejectionReason && (
                                <span className="max-w-44 truncate text-xs text-destructive">
                                  {order.rejectionReason}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {formatDateShort(order.createdAtMs)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 rounded-full px-3 text-xs"
                              onClick={() => setReceiptOrder(order)}
                            >
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {ordersPagination && ordersPagination.totalPages > 1 && (
                <PaginationBar
                  pagination={ordersPagination}
                  onPageChange={setOrdersPage}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modern Rounded Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutPlan)}
        onOpenChange={(open) => {
          if (!open) setCheckoutPlan(null)
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto rounded-3xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 text-xl">
              <span className="flex size-9 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              {checkoutPlan?.name}
            </DialogTitle>
            <DialogDescription>
              {BILLING_CYCLE_META[selectedCycle].label} billing · Server-verified
              pricing
            </DialogDescription>
          </DialogHeader>

          {checkoutPlan && (
            <form onSubmit={handleSubmitCheckout} className="flex flex-col gap-5">
              {/* Order Summary */}
              <div className="flex flex-col gap-2.5 rounded-2xl bg-secondary/40 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {checkoutPlan.name} (
                    {BILLING_CYCLE_META[selectedCycle].label})
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatBdtFromPaisa(checkoutSubtotal)}
                  </span>
                </div>
                {checkoutDiscount > 0 && (
                  <div className="flex items-center justify-between text-success">
                    <span>Promo ({appliedQuote?.coupon?.code})</span>
                    <span className="font-medium tabular-nums">
                      -{formatBdtFromPaisa(checkoutDiscount)}
                    </span>
                  </div>
                )}
                <Separator className="bg-border/60" />
                <div className="flex items-center justify-between text-base font-semibold text-foreground">
                  <span>Total Payable</span>
                  <span className="text-lg tabular-nums">
                    {formatBdtFromPaisa(checkoutFinal)}
                  </span>
                </div>
              </div>

              {/* Promo Code */}
              {checkoutPlan.tier !== "FREE" && (
                <FieldGroup>
                  <Field data-invalid={Boolean(quoteError)}>
                    <FieldLabel htmlFor="checkout-promo">
                      Promo Code
                    </FieldLabel>
                    <InputGroup className="h-12 rounded-2xl border-border/70 bg-secondary/35">
                      <InputGroupAddon align="inline-start">
                        <Tag />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="checkout-promo"
                        placeholder="e.g. WELCOME25"
                        value={couponInput}
                        onChange={(e) =>
                          setCouponInput(e.target.value.toUpperCase())
                        }
                        aria-invalid={Boolean(quoteError)}
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          variant="secondary"
                          className="rounded-xl"
                          onClick={handleApplyCoupon}
                          disabled={quoteMutation.isPending}
                        >
                          {quoteMutation.isPending ? <Spinner /> : "Apply"}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                    {quoteError && (
                      <FieldDescription className="text-destructive">
                        {quoteError}
                      </FieldDescription>
                    )}
                    {appliedQuote?.coupon && (
                      <FieldDescription className="text-success">
                        Applied: {appliedQuote.coupon.title}
                      </FieldDescription>
                    )}
                  </Field>
                </FieldGroup>
              )}

              {/* Payment Method */}
              {isInstantActivation ? (
                <Alert className="rounded-2xl border-success/30 bg-success-subtle/50">
                  <Sparkles className="text-success" />
                  <AlertTitle>Ready for Instant Activation</AlertTitle>
                  <AlertDescription>
                    Total payable is {formatBdtFromPaisa(0)}. Activate{" "}
                    {checkoutPlan.name} immediately with no waiting time.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-foreground">
                      Payment Method
                    </span>
                    <div className="rounded-2xl bg-secondary/45 p-1.5">
                      <ToggleGroup
                        type="single"
                        value={mfsMethod}
                        onValueChange={(v) => {
                          if (v) setMfsMethod(v as "BKASH" | "NAGAD" | "ROCKET")
                        }}
                        className="grid w-full grid-cols-3 gap-1"
                      >
                        <ToggleGroupItem
                          value="BKASH"
                          className="h-10 rounded-xl border-0 font-medium data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                        >
                          bKash
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="NAGAD"
                          className="h-10 rounded-xl border-0 font-medium data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                        >
                          Nagad
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="ROCKET"
                          className="h-10 rounded-xl border-0 font-medium data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                        >
                          Rocket
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>
                  </div>

                  {activeMfs && (
                    <div className="flex flex-col gap-3 rounded-2xl bg-accent/35 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Wallet
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span>
                            Send {formatBdtFromPaisa(checkoutFinal)} ·{" "}
                            {activeMfs.label} ({activeMfs.accountType})
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-8 rounded-full bg-card px-3 font-mono text-xs shadow-xs"
                          onClick={() =>
                            handleCopyNumber(activeMfs.accountNumber)
                          }
                        >
                          <Copy data-icon="inline-start" />
                          {activeMfs.accountNumber}
                        </Button>
                      </div>
                      <ol className="flex list-decimal flex-col gap-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                        {activeMfs.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <FieldGroup>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="mfs-sender">
                          Your {mfsMethod} Number
                        </FieldLabel>
                        <Input
                          id="mfs-sender"
                          placeholder="017XXXXXXXX"
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          className={MODAL_INPUT_CLASS}
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="mfs-trx">
                          Transaction ID (TrxID)
                        </FieldLabel>
                        <Input
                          id="mfs-trx"
                          placeholder="BKS8H2K9PQ"
                          value={transactionId}
                          onChange={(e) =>
                            setTransactionId(e.target.value.toUpperCase())
                          }
                          className={cn(MODAL_INPUT_CLASS, "font-mono")}
                          required
                        />
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel htmlFor="mfs-note">
                        Note (Optional)
                      </FieldLabel>
                      <Textarea
                        id="mfs-note"
                        rows={2}
                        placeholder="Optional reference for verification"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        className={MODAL_TEXTAREA_CLASS}
                      />
                    </Field>
                  </FieldGroup>
                </div>
              )}

              {checkoutError && (
                <Alert variant="destructive" className="rounded-2xl">
                  <AlertTitle>Checkout Error</AlertTitle>
                  <AlertDescription>{checkoutError}</AlertDescription>
                </Alert>
              )}

              <DialogFooter className="gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-full px-6"
                  onClick={() => setCheckoutPlan(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="h-11 rounded-full px-6"
                  disabled={checkoutMutation.isPending}
                >
                  {checkoutMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {isInstantActivation
                    ? `Activate ${checkoutPlan.name}`
                    : `Submit Payment (${formatBdtFromPaisa(checkoutFinal)})`}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Clean Invoice Receipt Dialog */}
      <Dialog
        open={Boolean(receiptOrder)}
        onOpenChange={(open) => {
          if (!open) setReceiptOrder(null)
        }}
      >
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 text-lg">
              <span className="flex size-9 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <Receipt className="size-4" aria-hidden="true" />
              </span>
              Invoice Receipt
            </DialogTitle>
            <DialogDescription>
              Vittimul MCQ · Official Payment Record
            </DialogDescription>
          </DialogHeader>

          {receiptOrder && (
            <div className="flex flex-col gap-3 rounded-2xl bg-secondary/35 p-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Invoice</span>
                <span className="font-mono font-semibold">
                  {receiptOrder.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge
                  variant={ORDER_STATUS_LABELS[receiptOrder.status].variant}
                  dot
                >
                  {ORDER_STATUS_LABELS[receiptOrder.status].label}
                </Badge>
              </div>
              <Separator className="bg-border/60" />
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Plan</span>
                <span className="font-medium">
                  {receiptOrder.planName} ·{" "}
                  {BILLING_CYCLE_META[receiptOrder.billingCycle].label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Method</span>
                <span>{PAYMENT_METHOD_LABELS[receiptOrder.paymentMethod]}</span>
              </div>
              {receiptOrder.senderNumber && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Sender</span>
                  <span className="font-mono">{receiptOrder.senderNumber}</span>
                </div>
              )}
              {receiptOrder.transactionId && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">TrxID</span>
                  <span className="font-mono font-medium">
                    {receiptOrder.transactionId}
                  </span>
                </div>
              )}
              <Separator className="bg-border/60" />
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.subtotalPaisa)}
                </span>
              </div>
              {receiptOrder.discountPaisa > 0 && (
                <div className="flex items-center justify-between text-success">
                  <span>Discount ({receiptOrder.couponCode ?? "Promo"})</span>
                  <span className="tabular-nums">
                    -{formatBdtFromPaisa(receiptOrder.discountPaisa)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-base font-semibold text-foreground">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.finalAmountPaisa)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Date</span>
                <span className="tabular-nums">
                  {formatDateShort(receiptOrder.createdAtMs)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-full px-5"
              onClick={() => window.print()}
            >
              <Printer data-icon="inline-start" />
              Print
            </Button>
            <Button
              type="button"
              className="h-10 rounded-full px-5"
              onClick={() => setReceiptOrder(null)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
