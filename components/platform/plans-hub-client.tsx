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
import { PageHeader } from "@/components/ui/page-header"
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
import { EmptyState } from "@/components/ui/empty-state"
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
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading plans"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-40 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-lg" />
          ))}
        </div>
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
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Plans & Billing"
        subtitle="সাবস্ক্রিপশন প্ল্যান, ডেইলি লিমিট ও পেমেন্ট ইনভয়েস হিস্ট্রি"
        icon={<Crown strokeWidth={2.2} />}
        badge={
          currentPlan && (
            <Badge
              variant={currentPlan.tier === "FREE" ? "outline" : "success"}
              className="rounded-sm text-xs font-extrabold"
            >
              {currentPlan.name}
            </Badge>
          )
        }
      />

      {/* Row 1: Compact 4 KPI Cards (Active Plan + 3 Live Daily Quotas) */}
      {entitlements && currentPlan && (
        <section
          aria-label="Subscription status and daily usage"
          className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
        >
          {/* Active Plan Metric Card */}
          <div className="flex min-w-0 flex-col justify-between gap-2 rounded-lg border border-border border-l-4 border-l-primary bg-surface-elevated px-3.5 py-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-extrabold text-muted-foreground">
                Active Plan
              </span>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Crown className="size-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  {currentPlan.tier === "FREE"
                    ? "Starter"
                    : currentPlan.tier === "PRO"
                      ? "Pro"
                      : "Ultimate"}
                </p>
                {isStaffBypass ? (
                  <Badge
                    variant="success"
                    className="rounded-sm text-xs font-extrabold"
                  >
                    Staff
                  </Badge>
                ) : currentSub?.cancelAtPeriodEnd ? (
                  <Badge
                    variant="warning"
                    className="rounded-sm text-xs font-extrabold"
                  >
                    Ending
                  </Badge>
                ) : (
                  <Badge
                    variant={
                      currentPlan.tier === "FREE" ? "outline" : "success"
                    }
                    className="rounded-sm text-xs font-extrabold"
                  >
                    Active
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs font-bold text-muted-foreground">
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
                className="flex min-w-0 flex-col justify-between gap-2 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-extrabold text-muted-foreground">
                    {label}
                  </span>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-md",
                      nearCap
                        ? "bg-warning-subtle text-warning"
                        : "bg-muted text-foreground"
                    )}
                  >
                    <Icon
                      className="size-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline gap-1">
                    <p
                      className={cn(
                        "text-2xl leading-none font-extrabold tracking-tight tabular-nums",
                        nearCap ? "text-warning" : "text-foreground"
                      )}
                    >
                      {used}
                    </p>
                    <span className="text-xs font-extrabold text-muted-foreground tabular-nums">
                      {unlimited ? "/ ∞" : `/ ${limit}`}
                    </span>
                  </div>
                  <Progress
                    value={unlimited ? 100 : pct}
                    label={label}
                    className="h-1.5 rounded-sm"
                    indicatorClassName={nearCap ? "bg-warning" : "bg-primary"}
                  />
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Row 2: Entitlement Perks Strip + Cancel Renewal Action */}
      {entitlements && currentPlan && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 shadow-2xs sm:px-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {perkPills.map((perk) => (
              <Badge
                key={perk.label}
                variant={perk.enabled ? "success" : "outline"}
                dot={perk.enabled}
                className="rounded-sm text-xs font-extrabold"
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
                    size="xs"
                    className="h-7 rounded-md px-2.5 text-xs font-extrabold text-muted-foreground hover:text-destructive"
                  >
                    Cancel renewal
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-lg">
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
                    <AlertDialogCancel className="rounded-md font-bold">
                      Keep Plan
                    </AlertDialogCancel>
                    <AlertDialogAction
                      className="rounded-md font-extrabold"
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

      {/* Row 3: Plans Grid with Compact Billing Cycle Switcher */}
      <section aria-label="Subscription plans" className="flex flex-col gap-3">
        <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              Choose Your Plan
            </h2>
            <Badge
              variant="outline"
              className="rounded-sm text-xs font-extrabold tabular-nums"
            >
              {plans.length} plans
            </Badge>
          </div>

          <div className="max-w-full overflow-x-auto rounded-md border border-border bg-muted/45 p-1">
            <ToggleGroup
              type="single"
              value={selectedCycle}
              onValueChange={(val) => {
                if (val) setSelectedCycle(val as BillingCycle)
              }}
              className="gap-1"
              aria-label="Billing cycle"
            >
              {CYCLES.map((cycle) => (
                <ToggleGroupItem
                  key={cycle}
                  value={cycle}
                  size="sm"
                  className="h-8 rounded-sm border-0 px-3 text-xs font-extrabold text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {BILLING_CYCLE_META[cycle].labelBn}
                  {cycle === "YEARLY" && (
                    <span className="ml-1 rounded-sm bg-surface-elevated/20 px-1 py-0.5 text-xs leading-none font-extrabold">
                      -30%
                    </span>
                  )}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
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
                  "flex flex-col justify-between rounded-lg border bg-surface-elevated py-3 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40",
                  plan.isPopular
                    ? "border-primary/50 border-t-4 border-t-primary"
                    : "border-border"
                )}
              >
                <CardHeader className="flex flex-col gap-2 px-3.5 sm:px-4">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                      {plan.name}
                    </CardTitle>
                    {plan.badgeText && (
                      <Badge
                        variant={plan.isPopular ? "default" : "outline"}
                        className="rounded-sm text-xs font-extrabold"
                      >
                        {plan.badgeText}
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                    {plan.tagline}
                  </p>

                  <div className="flex flex-wrap items-baseline gap-1.5 pt-1">
                    <span className="font-display text-3xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
                      {formatBdtFromPaisa(pricePaisa)}
                    </span>
                    <span className="text-xs font-extrabold text-muted-foreground">
                      {plan.tier === "FREE"
                        ? "forever"
                        : BILLING_CYCLE_META[selectedCycle].shortLabel}
                    </span>
                    {savingsPct > 0 && (
                      <Badge
                        variant="success"
                        className="ml-auto rounded-sm text-xs font-extrabold"
                      >
                        Save {savingsPct}%
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-3 px-3.5 sm:px-4">
                  {/* Compact Quota Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/40 text-xs font-extrabold text-foreground"
                    >
                      {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/40 text-xs font-extrabold text-foreground"
                    >
                      {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor")}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/40 text-xs font-extrabold text-foreground"
                    >
                      {formatLimitLabel(
                        plan.maxFriendChallengesPerDay,
                        "Battles"
                      )}
                    </Badge>
                  </div>

                  <Separator />

                  <ul className="flex flex-1 flex-col gap-2 text-sm text-foreground">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <span className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-sm bg-success-subtle text-success">
                          <Check
                            className="size-3"
                            strokeWidth={2.8}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="text-xs leading-snug font-bold sm:text-sm">
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    size="sm"
                    className="mt-2 h-10 w-full rounded-md text-sm font-extrabold"
                    variant={
                      isCurrent && plan.tier === "FREE"
                        ? "outline"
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
                        <CheckCircle2
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        Active Plan
                      </>
                    ) : isCurrent ? (
                      <>
                        <Sparkles data-icon="inline-start" aria-hidden="true" />
                        Renew / Extend
                      </>
                    ) : isHigherTier ? (
                      <>
                        Upgrade to {plan.name}
                        <ArrowRight
                          data-icon="inline-end"
                          aria-hidden="true"
                        />
                      </>
                    ) : (
                      <>
                        Select {plan.name}
                        <ArrowRight
                          data-icon="inline-end"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* Row 4: Compact Billing & Invoice History Card */}
      <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
              <Receipt className="size-4" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
              <h2>Billing History</h2>
            </CardTitle>
          </div>
          <CardAction className="self-center">
            <Badge
              variant="outline"
              className="rounded-sm text-xs font-extrabold tabular-nums"
            >
              {ordersPagination?.total ?? orders.length} records
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
          {orders.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title="No invoices yet"
              description="Your subscription receipts and bKash, Nagad, or Rocket verification records will show here."
              className="py-5"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/45 hover:bg-muted/45">
                      <TableHead className="text-xs font-extrabold">
                        Invoice
                      </TableHead>
                      <TableHead className="text-xs font-extrabold">
                        Plan
                      </TableHead>
                      <TableHead className="text-xs font-extrabold">
                        Payment
                      </TableHead>
                      <TableHead className="text-xs font-extrabold">
                        Amount
                      </TableHead>
                      <TableHead className="text-xs font-extrabold">
                        Status
                      </TableHead>
                      <TableHead className="text-xs font-extrabold">
                        Date
                      </TableHead>
                      <TableHead className="text-right text-xs font-extrabold">
                        Receipt
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((order) => {
                      const statusMeta = ORDER_STATUS_LABELS[order.status]
                      const badgeVariant =
                        statusMeta.variant === "secondary"
                          ? "outline"
                          : statusMeta.variant
                      return (
                        <TableRow
                          key={order.id}
                          className="transition-[background-color] duration-150 ease-out hover:bg-muted/35"
                        >
                          <TableCell className="font-mono text-xs font-extrabold">
                            {order.invoiceNumber}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm font-extrabold text-foreground">
                                {order.planName}
                              </span>
                              <span className="text-xs font-bold text-muted-foreground">
                                {BILLING_CYCLE_META[order.billingCycle].label}
                                {order.couponCode
                                  ? ` · ${order.couponCode}`
                                  : ""}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-foreground">
                                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              </span>
                              {order.transactionId && (
                                <span className="font-mono text-xs font-semibold text-muted-foreground">
                                  {order.transactionId}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-extrabold tabular-nums">
                            {formatBdtFromPaisa(order.finalAmountPaisa)}
                            {order.discountPaisa > 0 && (
                              <span className="block text-xs font-bold text-muted-foreground line-through">
                                {formatBdtFromPaisa(order.subtotalPaisa)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge
                                variant={badgeVariant}
                                dot
                                className="w-fit rounded-sm text-xs font-extrabold"
                              >
                                {statusMeta.label}
                              </Badge>
                              {order.rejectionReason && (
                                <span className="max-w-44 truncate text-xs font-bold text-destructive-text">
                                  {order.rejectionReason}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                            {formatDateShort(order.createdAtMs)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="xs"
                              className="h-7 rounded-md px-2.5 text-xs font-extrabold"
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

      {/* Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutPlan)}
        onOpenChange={(open) => {
          if (!open) setCheckoutPlan(null)
        }}
      >
        <DialogContent className="max-h-screen overflow-y-auto rounded-lg sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              {checkoutPlan?.name}
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold">
              {BILLING_CYCLE_META[selectedCycle].label} billing · Server-verified
              pricing
            </DialogDescription>
          </DialogHeader>

          {checkoutPlan && (
            <form onSubmit={handleSubmitCheckout} className="flex flex-col gap-3.5">
              {/* Order Summary */}
              <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/35 p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-muted-foreground">
                    {checkoutPlan.name} (
                    {BILLING_CYCLE_META[selectedCycle].label})
                  </span>
                  <span className="font-extrabold tabular-nums">
                    {formatBdtFromPaisa(checkoutSubtotal)}
                  </span>
                </div>
                {checkoutDiscount > 0 && (
                  <div className="flex items-center justify-between font-bold text-success">
                    <span>Promo ({appliedQuote?.coupon?.code})</span>
                    <span className="font-extrabold tabular-nums">
                      -{formatBdtFromPaisa(checkoutDiscount)}
                    </span>
                  </div>
                )}
                <Separator />
                <div className="flex items-center justify-between text-base font-extrabold text-foreground">
                  <span>Total Payable</span>
                  <span className="text-lg text-accent-text tabular-nums">
                    {formatBdtFromPaisa(checkoutFinal)}
                  </span>
                </div>
              </div>

              {/* Promo Code */}
              {checkoutPlan.tier !== "FREE" && (
                <FieldGroup>
                  <Field data-invalid={Boolean(quoteError)}>
                    <FieldLabel
                      htmlFor="checkout-promo"
                      className="text-xs font-extrabold"
                    >
                      Promo Code
                    </FieldLabel>
                    <InputGroup className="h-10 rounded-md border-border bg-surface-elevated">
                      <InputGroupAddon align="inline-start">
                        <Tag aria-hidden="true" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="checkout-promo"
                        placeholder="e.g. WELCOME25"
                        className="font-mono text-sm font-bold"
                        value={couponInput}
                        onChange={(e) =>
                          setCouponInput(e.target.value.toUpperCase())
                        }
                        aria-invalid={Boolean(quoteError)}
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          variant="outline"
                          className="rounded-md font-extrabold"
                          onClick={handleApplyCoupon}
                          disabled={quoteMutation.isPending}
                        >
                          {quoteMutation.isPending ? <Spinner /> : "Apply"}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                    {quoteError && (
                      <FieldDescription className="font-bold text-destructive-text">
                        {quoteError}
                      </FieldDescription>
                    )}
                    {appliedQuote?.coupon && (
                      <FieldDescription className="font-bold text-success">
                        Applied: {appliedQuote.coupon.title}
                      </FieldDescription>
                    )}
                  </Field>
                </FieldGroup>
              )}

              {/* Payment Method */}
              {isInstantActivation ? (
                <Alert className="rounded-lg border-success/30 bg-success-subtle">
                  <Sparkles className="text-success" aria-hidden="true" />
                  <AlertTitle className="font-extrabold text-success">
                    Ready for Instant Activation
                  </AlertTitle>
                  <AlertDescription className="font-semibold text-foreground">
                    Total payable is {formatBdtFromPaisa(0)}. Activate{" "}
                    {checkoutPlan.name} immediately with no waiting time.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-extrabold text-foreground">
                      Payment Method
                    </span>
                    <div className="rounded-md border border-border bg-muted/45 p-1">
                      <ToggleGroup
                        type="single"
                        value={mfsMethod}
                        onValueChange={(v) => {
                          if (v) setMfsMethod(v as "BKASH" | "NAGAD" | "ROCKET")
                        }}
                        className="grid w-full grid-cols-3 gap-1"
                        aria-label="Mobile financial service method"
                      >
                        <ToggleGroupItem
                          value="BKASH"
                          size="sm"
                          className="h-9 rounded-sm border-0 text-xs font-extrabold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                        >
                          bKash
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="NAGAD"
                          size="sm"
                          className="h-9 rounded-sm border-0 text-xs font-extrabold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                        >
                          Nagad
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="ROCKET"
                          size="sm"
                          className="h-9 rounded-sm border-0 text-xs font-extrabold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                        >
                          Rocket
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>
                  </div>

                  {activeMfs && (
                    <div className="flex flex-col gap-2.5 rounded-md border border-primary/25 bg-accent/45 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-foreground sm:text-sm">
                          <Wallet
                            className="size-4 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>
                            Send {formatBdtFromPaisa(checkoutFinal)} ·{" "}
                            {activeMfs.label} ({activeMfs.accountType})
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="h-7 rounded-md bg-surface-elevated px-2.5 font-mono text-xs font-extrabold"
                          onClick={() =>
                            handleCopyNumber(activeMfs.accountNumber)
                          }
                        >
                          <Copy data-icon="inline-start" aria-hidden="true" />
                          {activeMfs.accountNumber}
                        </Button>
                      </div>
                      <ol className="flex list-decimal flex-col gap-1 pl-4 text-xs leading-relaxed font-semibold text-muted-foreground">
                        {activeMfs.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <FieldGroup className="gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field>
                        <FieldLabel
                          htmlFor="mfs-sender"
                          className="text-xs font-extrabold"
                        >
                          Your {mfsMethod} Number
                        </FieldLabel>
                        <Input
                          id="mfs-sender"
                          placeholder="017XXXXXXXX"
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          className="h-10 rounded-md text-sm font-bold"
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel
                          htmlFor="mfs-trx"
                          className="text-xs font-extrabold"
                        >
                          Transaction ID (TrxID)
                        </FieldLabel>
                        <Input
                          id="mfs-trx"
                          placeholder="BKS8H2K9PQ"
                          value={transactionId}
                          onChange={(e) =>
                            setTransactionId(e.target.value.toUpperCase())
                          }
                          className="h-10 rounded-md font-mono text-sm font-bold"
                          required
                        />
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel
                        htmlFor="mfs-note"
                        className="text-xs font-extrabold"
                      >
                        Note (Optional)
                      </FieldLabel>
                      <Textarea
                        id="mfs-note"
                        rows={2}
                        placeholder="Optional reference for verification"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        className="rounded-md text-sm font-medium"
                      />
                    </Field>
                  </FieldGroup>
                </div>
              )}

              {checkoutError && (
                <Alert variant="destructive" className="rounded-lg">
                  <AlertTitle className="font-extrabold">
                    Checkout Error
                  </AlertTitle>
                  <AlertDescription className="font-semibold">
                    {checkoutError}
                  </AlertDescription>
                </Alert>
              )}

              <DialogFooter className="gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-md px-4 text-sm font-bold"
                  onClick={() => setCheckoutPlan(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-10 rounded-md px-5 text-sm font-extrabold"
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

      {/* Invoice Receipt Dialog */}
      <Dialog
        open={Boolean(receiptOrder)}
        onOpenChange={(open) => {
          if (!open) setReceiptOrder(null)
        }}
      >
        <DialogContent className="rounded-lg sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Receipt className="size-4" aria-hidden="true" />
              </span>
              Invoice Receipt
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold">
              Vittimul MCQ · Official Payment Record
            </DialogDescription>
          </DialogHeader>

          {receiptOrder && (
            <div className="flex flex-col gap-2.5 rounded-md border border-border bg-muted/35 p-3.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-bold text-muted-foreground">Invoice</span>
                <span className="font-mono font-extrabold text-foreground">
                  {receiptOrder.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-muted-foreground">Status</span>
                <Badge
                  variant={
                    ORDER_STATUS_LABELS[receiptOrder.status].variant ===
                    "secondary"
                      ? "outline"
                      : ORDER_STATUS_LABELS[receiptOrder.status].variant
                  }
                  dot
                  className="rounded-sm text-xs font-extrabold"
                >
                  {ORDER_STATUS_LABELS[receiptOrder.status].label}
                </Badge>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-bold text-muted-foreground">Plan</span>
                <span className="font-extrabold text-foreground">
                  {receiptOrder.planName} ·{" "}
                  {BILLING_CYCLE_META[receiptOrder.billingCycle].label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-muted-foreground">Method</span>
                <span className="font-bold text-foreground">
                  {PAYMENT_METHOD_LABELS[receiptOrder.paymentMethod]}
                </span>
              </div>
              {receiptOrder.senderNumber && (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-muted-foreground">
                    Sender
                  </span>
                  <span className="font-mono font-bold">
                    {receiptOrder.senderNumber}
                  </span>
                </div>
              )}
              {receiptOrder.transactionId && (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-muted-foreground">TrxID</span>
                  <span className="font-mono font-extrabold">
                    {receiptOrder.transactionId}
                  </span>
                </div>
              )}
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-bold text-muted-foreground">
                  Subtotal
                </span>
                <span className="font-bold tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.subtotalPaisa)}
                </span>
              </div>
              {receiptOrder.discountPaisa > 0 && (
                <div className="flex items-center justify-between font-bold text-success">
                  <span>Discount ({receiptOrder.couponCode ?? "Promo"})</span>
                  <span className="font-extrabold tabular-nums">
                    -{formatBdtFromPaisa(receiptOrder.discountPaisa)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-base font-extrabold text-foreground">
                <span>Total</span>
                <span className="text-accent-text tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.finalAmountPaisa)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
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
              size="sm"
              className="h-9 rounded-md px-4 text-sm font-extrabold"
              onClick={() => window.print()}
            >
              <Printer data-icon="inline-start" aria-hidden="true" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-md px-4 text-sm font-extrabold"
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
