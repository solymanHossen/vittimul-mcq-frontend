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
  CardContent,
  CardDescription,
  CardFooter,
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
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  FileText,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  Tag,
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

function formatDateBn(ms: number | null): string {
  if (!ms) return "—"
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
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
          `Promo "${quote.coupon.code}" applied — saved ${formatBdtFromPaisa(quote.discountPaisa)}!`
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
          `পেমেন্ট জমা হয়েছে (${data.order.invoiceNumber})। অ্যাডমিন যাচাইয়ের পর প্ল্যান চালু হবে।`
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
        "Auto-renewal cancelled. Your current plan remains active until the end of this period."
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
      <div className="flex flex-col gap-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    )
  }

  const currentPlan = entitlements?.plan
  const currentSub = entitlements?.subscription
  const usage = entitlements?.usage
  const ent = entitlements?.entitlements

  const usageMeters = [
    {
      label: "Daily Exams & Drills",
      used: usage?.examsUsedToday ?? 0,
      limit: ent?.dailyExamLimit ?? null,
    },
    {
      label: "AI Tutor Queries",
      used: usage?.aiTutorUsedToday ?? 0,
      limit: ent?.dailyAiTutorLimit ?? null,
    },
    {
      label: "Friend Challenge Rooms",
      used: usage?.challengesCreatedToday ?? 0,
      limit: ent?.maxFriendChallengesPerDay ?? null,
    },
  ]

  return (
    <div className="flex flex-col gap-8">
      {/* Current Subscription & Quota Overview */}
      {entitlements && currentPlan && (
        <Card className="border-border/70">
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Crown className="size-5 text-primary" aria-hidden="true" />
                  {currentPlan.name}
                </CardTitle>
                <Badge
                  variant={currentPlan.tier === "FREE" ? "secondary" : "default"}
                >
                  {currentPlan.tier}
                </Badge>
                {entitlements.isStaffBypass && (
                  <Badge variant="outline">Staff Full Access</Badge>
                )}
                {currentSub?.cancelAtPeriodEnd && (
                  <Badge variant="destructive">Ends at Period Close</Badge>
                )}
              </div>
              <CardDescription>
                {currentSub
                  ? currentSub.currentPeriodEndMs
                    ? `${BILLING_CYCLE_META[currentSub.billingCycle].label} plan · Active until ${formatDateBn(currentSub.currentPeriodEndMs)} (${currentSub.daysRemaining ?? 0} days left)`
                    : `${BILLING_CYCLE_META[currentSub.billingCycle].label} access · No expiration`
                  : "You are on the Starter free plan. Upgrade anytime using bKash, Nagad, Rocket, or a promo voucher."}
              </CardDescription>
            </div>

            {currentSub &&
              currentPlan.tier !== "FREE" &&
              !currentSub.cancelAtPeriodEnd &&
              currentSub.currentPeriodEndMs !== null && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm">
                      Cancel Renewal
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Cancel subscription renewal?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Your {currentPlan.name} access will remain active until{" "}
                        {formatDateBn(currentSub.currentPeriodEndMs)}. After
                        that, your account will safely return to the Starter
                        free tier with all progress preserved.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep Plan</AlertDialogCancel>
                      <AlertDialogAction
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
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 md:grid-cols-3">
              {usageMeters.map((meter) => {
                const isUnlimited =
                  meter.limit === null || entitlements.isStaffBypass
                const pct =
                  isUnlimited || !meter.limit
                    ? 100
                    : Math.min(100, Math.round((meter.used / meter.limit) * 100))

                return (
                  <div
                    key={meter.label}
                    className="flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/30 p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-foreground">
                        {meter.label}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        {isUnlimited
                          ? `${meter.used} used · Unlimited`
                          : `${meter.used} / ${meter.limit} today`}
                      </span>
                    </div>
                    <Progress value={isUnlimited ? 100 : pct} />
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  ent?.canAccessPremiumQuestionBank ? "default" : "secondary"
                }
              >
                {ent?.canAccessPremiumQuestionBank ? "✓ " : "○ "}Premium
                Question Bank
              </Badge>
              <Badge
                variant={
                  ent?.canAccessDetailedAnalytics ? "default" : "secondary"
                }
              >
                {ent?.canAccessDetailedAnalytics ? "✓ " : "○ "}Detailed
                Analytics
              </Badge>
              <Badge variant={ent?.adFree ? "default" : "secondary"}>
                {ent?.adFree ? "✓ " : "○ "}Ad-Free Focus Mode
              </Badge>
              <Badge
                variant={
                  ent?.canAccessPrioritySupport ? "default" : "secondary"
                }
              >
                {ent?.canAccessPrioritySupport ? "✓ " : "○ "}Priority Support
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Billing Cycle Switcher & Plan Cards */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Choose Your Plan
            </h2>
            <p className="text-sm text-muted-foreground">
              Pay safely in BDT via bKash, Nagad, Rocket, or promo voucher.
            </p>
          </div>

          <ToggleGroup
            type="single"
            variant="outline"
            value={selectedCycle}
            onValueChange={(val) => {
              if (val) setSelectedCycle(val as BillingCycle)
            }}
            className="self-start sm:self-auto"
          >
            {CYCLES.map((cycle) => (
              <ToggleGroupItem
                key={cycle}
                value={cycle}
                className="px-3 text-xs sm:text-sm"
              >
                {BILLING_CYCLE_META[cycle].labelBn}
                {cycle === "YEARLY" && (
                  <Badge variant="secondary" className="ml-1.5 text-[10px]">
                    Save 30%
                  </Badge>
                )}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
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
                  "flex flex-col justify-between transition-shadow",
                  plan.isPopular && "border-primary shadow-sm ring-1 ring-primary/20"
                )}
              >
                <CardHeader className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    {plan.badgeText && (
                      <Badge variant={plan.isPopular ? "default" : "secondary"}>
                        {plan.badgeText}
                      </Badge>
                    )}
                  </div>
                  <CardDescription>{plan.tagline}</CardDescription>

                  <div className="flex items-baseline gap-2 pt-2">
                    <span className="text-3xl font-bold tracking-tight text-foreground">
                      {formatBdtFromPaisa(pricePaisa)}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {plan.tier === "FREE"
                        ? "forever"
                        : BILLING_CYCLE_META[selectedCycle].shortLabel}
                    </span>
                    {savingsPct > 0 && (
                      <Badge variant="outline" className="ml-auto text-xs">
                        Save {savingsPct}%
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-4">
                  <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground">
                    <span>
                      • {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                    </span>
                    <span>
                      • {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor queries")}
                    </span>
                    <span>
                      •{" "}
                      {formatLimitLabel(
                        plan.maxFriendChallengesPerDay,
                        "Challenges"
                      )}
                    </span>
                  </div>

                  <Separator />

                  <ul className="flex flex-col gap-2.5 text-sm text-foreground">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <CardFooter>
                  <Button
                    className="w-full"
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
                        Renew / Extend Plan
                      </>
                    ) : isHigherTier ? (
                      <>
                        <Crown data-icon="inline-start" />
                        Upgrade to {plan.name}
                      </>
                    ) : (
                      <>
                        <CreditCard data-icon="inline-start" />
                        Select {plan.name}
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      </section>

      {/* Billing & Invoice History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Receipt className="size-5 text-primary" aria-hidden="true" />
            Billing & Payment History
          </CardTitle>
          <CardDescription>
            Track MFS verification status, applied promo discounts, and
            downloadable receipts.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {orders.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileText />
                </EmptyMedia>
                <EmptyTitle>No billing orders yet</EmptyTitle>
                <EmptyDescription>
                  Your subscription invoices and bKash/Nagad/Rocket verification
                  records will appear here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Plan & Cycle</TableHead>
                      <TableHead>Method & TrxID</TableHead>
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
                              <span className="font-medium">
                                {order.planName}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {BILLING_CYCLE_META[order.billingCycle].label}
                                {order.couponCode
                                  ? ` · Promo: ${order.couponCode}`
                                  : ""}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm">
                                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              </span>
                              {order.transactionId && (
                                <span className="font-mono text-xs text-muted-foreground">
                                  {order.transactionId}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">
                            {formatBdtFromPaisa(order.finalAmountPaisa)}
                            {order.discountPaisa > 0 && (
                              <span className="block text-xs text-muted-foreground line-through">
                                {formatBdtFromPaisa(order.subtotalPaisa)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={statusMeta.variant}>
                                {statusMeta.label}
                              </Badge>
                              {order.rejectionReason && (
                                <span className="max-w-44 truncate text-xs text-destructive">
                                  {order.rejectionReason}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateBn(order.createdAtMs)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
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

      {/* Secure Bangladeshi Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutPlan)}
        onOpenChange={(open) => {
          if (!open) setCheckoutPlan(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              Checkout · {checkoutPlan?.name}
            </DialogTitle>
            <DialogDescription>
              {BILLING_CYCLE_META[selectedCycle].label} billing · Price and
              discounts are verified securely on the server.
            </DialogDescription>
          </DialogHeader>

          {checkoutPlan && (
            <form onSubmit={handleSubmitCheckout} className="flex flex-col gap-5">
              {/* Order Summary Box */}
              <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/30 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {checkoutPlan.name} (
                    {BILLING_CYCLE_META[selectedCycle].label})
                  </span>
                  <span className="font-medium">
                    {formatBdtFromPaisa(checkoutSubtotal)}
                  </span>
                </div>
                {checkoutDiscount > 0 && (
                  <div className="flex items-center justify-between text-primary">
                    <span>
                      Promo Discount ({appliedQuote?.coupon?.code})
                    </span>
                    <span>-{formatBdtFromPaisa(checkoutDiscount)}</span>
                  </div>
                )}
                <Separator />
                <div className="flex items-center justify-between text-base font-semibold text-foreground">
                  <span>Total Payable</span>
                  <span>{formatBdtFromPaisa(checkoutFinal)}</span>
                </div>
              </div>

              {/* Promo Code Box (Paid Plans Only) */}
              {checkoutPlan.tier !== "FREE" && (
                <FieldGroup>
                  <Field data-invalid={Boolean(quoteError)}>
                    <FieldLabel htmlFor="checkout-promo">
                      Promo / Scholarship Code (Optional)
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupAddon align="inline-start">
                        <Tag />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="checkout-promo"
                        placeholder="Enter promo code (e.g., WELCOME25)"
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
                          onClick={handleApplyCoupon}
                          disabled={quoteMutation.isPending}
                        >
                          {quoteMutation.isPending ? (
                            <Spinner />
                          ) : (
                            "Apply"
                          )}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                    {quoteError && (
                      <FieldDescription className="text-destructive">
                        {quoteError}
                      </FieldDescription>
                    )}
                    {appliedQuote?.coupon && (
                      <FieldDescription className="text-primary">
                        Applied: {appliedQuote.coupon.title}
                      </FieldDescription>
                    )}
                  </Field>
                </FieldGroup>
              )}

              {/* Payment Instructions & Manual MFS Form */}
              {isInstantActivation ? (
                <Alert>
                  <Sparkles />
                  <AlertTitle>Instant Activation Ready</AlertTitle>
                  <AlertDescription>
                    Total payable is {formatBdtFromPaisa(0)}. Click below to
                    activate {checkoutPlan.name} immediately with zero waiting
                    time.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-foreground">
                      Select Bangladeshi MFS Payment Method
                    </span>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={mfsMethod}
                      onValueChange={(v) => {
                        if (v) setMfsMethod(v as "BKASH" | "NAGAD" | "ROCKET")
                      }}
                      className="grid grid-cols-3"
                    >
                      <ToggleGroupItem value="BKASH">bKash</ToggleGroupItem>
                      <ToggleGroupItem value="NAGAD">Nagad</ToggleGroupItem>
                      <ToggleGroupItem value="ROCKET">Rocket</ToggleGroupItem>
                    </ToggleGroup>
                  </div>

                  {activeMfs && (
                    <Alert>
                      <Wallet />
                      <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Send {formatBdtFromPaisa(checkoutFinal)} to{" "}
                          {activeMfs.label} ({activeMfs.accountType})
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleCopyNumber(activeMfs.accountNumber)
                          }
                        >
                          <Copy data-icon="inline-start" />
                          {activeMfs.accountNumber}
                        </Button>
                      </AlertTitle>
                      <AlertDescription>
                        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-4 text-xs">
                          {activeMfs.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </AlertDescription>
                    </Alert>
                  )}

                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="mfs-sender">
                        Your {mfsMethod} Mobile Number
                      </FieldLabel>
                      <Input
                        id="mfs-sender"
                        placeholder="017XXXXXXXX"
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        required
                      />
                      <FieldDescription>
                        11-digit Bangladeshi mobile number used for Send Money.
                      </FieldDescription>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="mfs-trx">
                        Transaction ID (TrxID)
                      </FieldLabel>
                      <Input
                        id="mfs-trx"
                        placeholder="e.g., BKS8H2K9PQ"
                        value={transactionId}
                        onChange={(e) =>
                          setTransactionId(e.target.value.toUpperCase())
                        }
                        required
                      />
                      <FieldDescription>
                        Each TrxID can only be verified once for security.
                      </FieldDescription>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="mfs-note">
                        Reference / Note (Optional)
                      </FieldLabel>
                      <Textarea
                        id="mfs-note"
                        rows={2}
                        placeholder="Any extra note for the billing verification team"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                      />
                    </Field>
                  </FieldGroup>
                </div>
              )}

              {checkoutError && (
                <Alert variant="destructive">
                  <AlertTitle>Checkout Error</AlertTitle>
                  <AlertDescription>{checkoutError}</AlertDescription>
                </Alert>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCheckoutPlan(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={checkoutMutation.isPending}>
                  {checkoutMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {isInstantActivation
                    ? `Activate ${checkoutPlan.name}`
                    : `Submit ${mfsMethod} Payment (${formatBdtFromPaisa(checkoutFinal)})`}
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-5 text-primary" aria-hidden="true" />
              Invoice Receipt
            </DialogTitle>
            <DialogDescription>
              Official Vittimul MCQ billing record
            </DialogDescription>
          </DialogHeader>

          {receiptOrder && (
            <div className="flex flex-col gap-3 rounded-xl border border-border/70 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Invoice #</span>
                <span className="font-mono font-semibold">
                  {receiptOrder.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={ORDER_STATUS_LABELS[receiptOrder.status].variant}>
                  {ORDER_STATUS_LABELS[receiptOrder.status].label}
                </Badge>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Plan</span>
                <span className="font-medium">
                  {receiptOrder.planName} (
                  {BILLING_CYCLE_META[receiptOrder.billingCycle].label})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Payment Method</span>
                <span>{PAYMENT_METHOD_LABELS[receiptOrder.paymentMethod]}</span>
              </div>
              {receiptOrder.senderNumber && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Sender Number</span>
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
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatBdtFromPaisa(receiptOrder.subtotalPaisa)}</span>
              </div>
              {receiptOrder.discountPaisa > 0 && (
                <div className="flex items-center justify-between text-primary">
                  <span>Discount ({receiptOrder.couponCode ?? "Promo"})</span>
                  <span>-{formatBdtFromPaisa(receiptOrder.discountPaisa)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-base font-semibold">
                <span>Total Paid</span>
                <span>{formatBdtFromPaisa(receiptOrder.finalAmountPaisa)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Date</span>
                <span>{formatDateBn(receiptOrder.createdAtMs)}</span>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
            >
              <Printer data-icon="inline-start" />
              Print Receipt
            </Button>
            <Button type="button" onClick={() => setReceiptOrder(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
