"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import * as React from "react"
import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth-provider"
import { Controller, useWatch } from "react-hook-form"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  buildCheckoutPaymentFormSchema,
  type CheckoutPaymentFormValues,
} from "@/lib/validators/forms"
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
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

type OrderStatusFilter = "ALL" | "PAID" | "PENDING" | "REJECTED"

const CYCLES: BillingCycle[] = [
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUAL",
  "YEARLY",
  "LIFETIME",
]
const EMPTY_PLANS: SubscriptionPlanDto[] = []
const EMPTY_ORDERS: PaymentOrderDto[] = []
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

type PlansVariant = "workspace" | "public" | "landing"
interface PlansExperienceProps {
  variant?: PlansVariant
  initialCycle?: BillingCycle
  initialPlanId?: string
}

export function PlansHubClient({
  variant = "workspace",
  initialCycle = "YEARLY",
  initialPlanId,
}: PlansExperienceProps) {
  const { user } = useAuth()
  return (
    <PlansExperience
      key={`${user?.id ?? "public"}:${initialPlanId ?? ""}:${initialCycle}`}
      variant={variant}
      initialCycle={initialCycle}
      initialPlanId={initialPlanId}
    />
  )
}

function PlansExperience({
  variant,
  initialCycle = "YEARLY",
  initialPlanId,
}: PlansExperienceProps) {
  const { status, user } = useAuth()
  const router = useRouter()
  const isAuthenticated = status === "authenticated"
  const showAccount = isAuthenticated && variant !== "landing"
  const quoteRequestRef = useRef(0)
  const checkoutOwnerRef = useRef<string | null>(null)
  const queryClient = useQueryClient()
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(initialCycle)
  const [ordersPage, setOrdersPage] = useState(1)
  const [orderStatusFilter, setOrderStatusFilter] =
    useState<OrderStatusFilter>("ALL")
  const [orderSearch, setOrderSearch] = useState("")

  // Checkout dialog state
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlanDto | null>(
    null
  )
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState("")
  const [appliedQuote, setAppliedQuote] = useState<CheckoutQuoteDto | null>(
    null
  )
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  const checkoutSubtotal =
    appliedQuote?.subtotalPaisa ??
    (checkoutPlan ? getPlanPriceForCycle(checkoutPlan, selectedCycle) : 0)
  const checkoutDiscount = appliedQuote?.discountPaisa ?? 0
  const checkoutFinal = appliedQuote
    ? appliedQuote.finalAmountPaisa
    : checkoutSubtotal
  const isInstantActivation = Boolean(appliedQuote && checkoutFinal === 0)

  const checkoutSchema = useMemo(
    () => buildCheckoutPaymentFormSchema(isInstantActivation),
    [isInstantActivation]
  )
  const checkoutForm = useZodForm<CheckoutPaymentFormValues>(checkoutSchema, {
    defaultValues: {
      mfsMethod: "BKASH",
      couponInput: "",
      senderNumber: "",
      transactionId: "",
      paymentNote: "",
    },
  })
  const mfsMethod =
    useWatch({ control: checkoutForm.control, name: "mfsMethod" }) ?? "BKASH"

  // Invoice receipt modal
  const [receiptOrder, setReceiptOrder] = useState<PaymentOrderDto | null>(null)

  const {
    data: catalogData,
    isLoading: catalogLoading,
    isError: catalogError,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: [...queryKeys.plans.catalog, user?.id ?? "public"],
    enabled: status !== "loading",
    queryFn: async ({ signal }) => {
      const res = await api.get<PlansCatalogResponse>("/plans", { signal })
      return res.data
    },
    staleTime: 60 * 1000,
  })

  const {
    data: billingData,
    isError: billingError,
    refetch: refetchBilling,
  } = useQuery({
    queryKey: [
      ...queryKeys.plans.subscription({ page: ordersPage, pageSize: 8 }),
      user?.id,
    ],
    enabled: showAccount,
    queryFn: async ({ signal }) => {
      const res = await api.get<BillingSummaryResponse>(
        `/plans/subscription?page=${ordersPage}&pageSize=8`,
        { signal }
      )
      return res.data
    },
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey.at(-1) === user?.id
        ? keepPreviousData(previousData)
        : undefined,
  })

  const plans = catalogData?.plans ?? EMPTY_PLANS
  const mfsOptions =
    billingData?.mfsOptions ?? catalogData?.mfsOptions ?? EMPTY_MFS_OPTIONS
  const entitlements = isAuthenticated
    ? (billingData?.entitlements ?? catalogData?.entitlements ?? null)
    : null
  const orders = billingData?.orders ?? EMPTY_ORDERS
  const ordersPagination = billingData?.ordersPagination

  const activeMfs = useMemo(
    () => mfsOptions.find((m) => m.method === mfsMethod) ?? mfsOptions[0],
    [mfsOptions, mfsMethod]
  )
  const effectiveMfsMethod = activeMfs?.method ?? mfsMethod
  const maxYearlySavingsPct = useMemo(() => {
    let best = 0
    for (const p of plans) {
      if (p.tier === "FREE") continue
      const pct = computeCycleSavingsPercent(
        p.monthlyPricePaisa,
        getPlanPriceForCycle(p, "YEARLY"),
        "YEARLY"
      )
      if (pct > best) best = pct
    }
    return best
  }, [plans])

  const orderStatusCounts = useMemo(
    () => ({
      paid: orders.filter((o) => o.status === "PAID").length,
      pending: orders.filter(
        (o) => o.status === "PENDING" || o.status === "UNDER_REVIEW"
      ).length,
      rejected: orders.filter((o) => o.status === "REJECTED").length,
    }),
    [orders]
  )

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return orders.filter((order) => {
      if (orderStatusFilter === "PAID" && order.status !== "PAID") return false
      if (
        orderStatusFilter === "PENDING" &&
        order.status !== "PENDING" &&
        order.status !== "UNDER_REVIEW"
      ) {
        return false
      }
      if (orderStatusFilter === "REJECTED" && order.status !== "REJECTED") {
        return false
      }
      if (!q) return true
      return (
        order.invoiceNumber.toLowerCase().includes(q) ||
        order.planName.toLowerCase().includes(q) ||
        (order.transactionId?.toLowerCase().includes(q) ?? false) ||
        PAYMENT_METHOD_LABELS[order.paymentMethod].toLowerCase().includes(q)
      )
    })
  }, [orders, orderStatusFilter, orderSearch])

  const orderFilterChips: ActiveFilterChip[] = []
  if (orderStatusFilter !== "ALL") {
    const labelMap: Record<OrderStatusFilter, string> = {
      ALL: "All",
      PAID: "Status: Paid",
      PENDING: "Status: Pending",
      REJECTED: "Status: Rejected",
    }
    orderFilterChips.push({
      key: "orderStatus",
      label: labelMap[orderStatusFilter],
      onClear: () => setOrderStatusFilter("ALL"),
    })
  }
  if (orderSearch.trim()) {
    orderFilterChips.push({
      key: "orderSearch",
      label: `Search: "${orderSearch.trim()}"`,
      onClear: () => setOrderSearch(""),
    })
  }

  const resetOrderFilters = () => {
    setOrderStatusFilter("ALL")
    setOrderSearch("")
  }

  const quoteMutation = useMutation({
    mutationFn: async (vars: {
      planId: string
      billingCycle: BillingCycle
      couponCode?: string
      requestId: number
    }) => {
      const res = await api.post<{ quote: CheckoutQuoteDto }>("/plans/quote", {
        planId: vars.planId,
        billingCycle: vars.billingCycle,
        couponCode: vars.couponCode,
      })
      return res.data.quote
    },
    onSuccess: (quote, variables) => {
      if (variables.requestId !== quoteRequestRef.current) return
      setAppliedQuote(quote)
      setQuoteError(null)
      if (quote.coupon) {
        toast.success(
          `Promo "${quote.coupon.code}" applied — saved ${formatBdtFromPaisa(quote.discountPaisa)}`
        )
      }
    },
    onError: (err, variables) => {
      if (variables.requestId !== quoteRequestRef.current) return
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
      expectedAmountPaisa: number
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
      quoteRequestRef.current += 1
      setCheckoutPlan(null)
      setCheckoutError(null)
      setAppliedQuote(null)
      checkoutForm.reset({
        mfsMethod: activeMfs?.method ?? "BKASH",
        couponInput: "",
        senderNumber: "",
        transactionId: "",
        paymentNote: "",
      })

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
      if (err instanceof ApiError && err.code === "PRICE_CHANGED") {
        setAppliedQuote(null)
        setQuoteError(msg)
      }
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

  const openCheckout = (plan: SubscriptionPlanDto, cycle = selectedCycle) => {
    if (!isAuthenticated) {
      const callback = `/pricing?plan=${encodeURIComponent(plan.id)}&cycle=${cycle}`
      router.push(
        `${plan.tier === "FREE" ? "/register" : "/login"}?callbackUrl=${encodeURIComponent(callback)}`
      )
      return
    }
    checkoutOwnerRef.current = user?.id ?? null
    setSelectedCycle(cycle)
    setCheckoutPlan(plan)
    setCheckoutIdempotencyKey(makeIdempotencyKey())
    quoteMutation.mutate({
      planId: plan.id,
      billingCycle: cycle,
      requestId: ++quoteRequestRef.current,
    })
    setAppliedQuote(null)
    setQuoteError(null)
    setCheckoutError(null)
    checkoutForm.reset({
      mfsMethod: mfsOptions[0]?.method ?? "BKASH",
      couponInput: "",
      senderNumber: "",
      transactionId: "",
      paymentNote: "",
    })
  }

  const handleApplyCoupon = () => {
    if (!checkoutPlan) return
    const trimmed = checkoutForm.getValues("couponInput").trim().toUpperCase()
    setAppliedQuote(null)
    setQuoteError(null)
    quoteMutation.mutate({
      planId: checkoutPlan.id,
      billingCycle: selectedCycle,
      couponCode: trimmed || undefined,
      requestId: ++quoteRequestRef.current,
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

  const handleSubmitCheckout = (values: CheckoutPaymentFormValues) => {
    if (
      !checkoutPlan ||
      !appliedQuote ||
      quoteMutation.isPending ||
      checkoutMutation.isPending
    )
      return
    if (checkoutOwnerRef.current !== user?.id || !isAuthenticated) {
      setCheckoutError(
        "Your session changed. Close checkout and sign in again."
      )
      return
    }
    setCheckoutError(null)

    const paymentMethod =
      checkoutPlan.tier === "FREE"
        ? "FREE_TIER"
        : checkoutFinal === 0
          ? "PROMO_FULL"
          : effectiveMfsMethod

    checkoutMutation.mutate({
      planId: checkoutPlan.id,
      billingCycle: selectedCycle,
      paymentMethod,
      expectedAmountPaisa: appliedQuote.finalAmountPaisa,
      couponCode: appliedQuote.coupon?.code,
      senderNumber: isInstantActivation
        ? undefined
        : values.senderNumber.trim(),
      transactionId: isInstantActivation
        ? undefined
        : values.transactionId.trim().toUpperCase(),
      paymentNote: values.paymentNote.trim() || undefined,
      idempotencyKey: checkoutIdempotencyKey,
    })
  }

  if (catalogLoading || status === "loading") {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading plans"
        aria-busy="true"
      >
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-lg" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-112 rounded-lg" />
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
    <div className="flex w-full min-w-0 flex-col gap-5">
      {variant === "workspace" ? (
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Plans &amp; billing
        </h1>
      ) : null}

      {(catalogError || (showAccount && billingError)) && (
        <QueryErrorAlert
          title="Could not load billing information"
          description="Plan details or invoice history could not be fetched right now."
          onRetry={() => {
            if (catalogError) void refetchCatalog()
            if (billingError) void refetchBilling()
          }}
        />
      )}

      {/* Row 1: Bold Active Plan + 3 Live Daily Quota KPI Cards */}
      {showAccount && entitlements && currentPlan && (
        <section
          aria-label="Subscription status and daily usage"
          className="grid grid-cols-2 gap-4 xl:grid-cols-4"
        >
          <div
            className={cn(
              CARD_SURFACE_CLASS,
              "flex min-w-0 flex-col justify-between gap-3 border-t-4 border-t-primary p-4 sm:p-5"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-muted-foreground">
                Active Plan
              </span>
              <Crown
                className="size-5 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-display text-3xl leading-none font-semibold tracking-tight text-foreground sm:text-4xl">
                  {currentPlan.tier === "FREE"
                    ? "Starter"
                    : currentPlan.tier === "PRO"
                      ? "Pro"
                      : "Ultimate"}
                </p>
                {isStaffBypass ? (
                  <Badge
                    variant="success"
                    className="rounded-sm px-2 py-0.5 text-xs font-semibold sm:text-sm"
                  >
                    Staff
                  </Badge>
                ) : currentSub?.cancelAtPeriodEnd ? (
                  <Badge
                    variant="warning"
                    className="rounded-sm px-2 py-0.5 text-xs font-semibold sm:text-sm"
                  >
                    Ending
                  </Badge>
                ) : (
                  <Badge
                    variant={
                      currentPlan.tier === "FREE" ? "outline" : "success"
                    }
                    className="rounded-sm px-2 py-0.5 text-xs font-semibold sm:text-sm"
                  >
                    Active
                  </Badge>
                )}
              </div>
              <p className="truncate text-sm font-semibold text-muted-foreground">
                {currentSub?.currentPeriodEndMs
                  ? `${currentSub.daysRemaining ?? 0} days left · ${formatDateShort(currentSub.currentPeriodEndMs)}`
                  : currentPlan.tier === "FREE"
                    ? "Free forever"
                    : "Lifetime access"}
              </p>
            </div>
          </div>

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
                  CARD_SURFACE_CLASS,
                  "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-muted-foreground">
                    {label}
                  </span>
                  <Icon
                    className={cn(
                      "size-5 shrink-0",
                      nearCap ? "text-warning" : "text-accent-text"
                    )}
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <p
                      className={cn(
                        "font-display text-3xl leading-none font-semibold tracking-tight tabular-nums sm:text-4xl",
                        nearCap ? "text-warning" : "text-foreground"
                      )}
                    >
                      {used}
                    </p>
                    <span className="text-sm font-semibold text-muted-foreground tabular-nums">
                      {unlimited ? "/ ∞" : `/ ${limit}`}
                    </span>
                  </div>
                  <Progress
                    value={unlimited ? 100 : pct}
                    label={label}
                    className="h-2 rounded-sm"
                    indicatorClassName={nearCap ? "bg-warning" : "bg-primary"}
                  />
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Row 2: Entitlement Perks Bar + Cancel Renewal Action */}
      {showAccount && entitlements && currentPlan && (
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            {perkPills.map((perk) => (
              <Badge
                key={perk.label}
                variant={perk.enabled ? "success" : "outline"}
                dot={perk.enabled}
                className="rounded-sm px-2.5 py-1 text-xs font-semibold sm:text-sm"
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
                    className="h-9 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:text-destructive-text"
                  >
                    Cancel renewal
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-lg p-6">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-display text-xl font-semibold">
                      Cancel subscription renewal?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-sm font-semibold sm:text-base">
                      Your {currentPlan.name} access remains active until{" "}
                      {formatDateShort(currentSub.currentPeriodEndMs)}. All
                      progress and exam scores stay completely safe.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="h-10 rounded-md font-bold">
                      Keep Plan
                    </AlertDialogCancel>
                    <AlertDialogAction
                      className="h-10 rounded-md font-semibold"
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

      {/* Row 3: Plans Grid with Unified FilterToolbar Billing Cycle Switcher */}
      <section aria-label="Subscription plans" className="flex flex-col gap-5">
        <FilterToolbar aria-label="Select billing cycle">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
              Choose your plan
            </h2>
            <span className="text-sm font-semibold text-muted-foreground sm:text-base">
              One clear price. More room to learn.
            </span>
          </div>

          <FilterSegmentGroup
            value={selectedCycle}
            onValueChange={(val) => {
              if (!checkoutPlan) setSelectedCycle(val as BillingCycle)
            }}
            ariaLabel="Billing cycle"
            options={CYCLES.map((cycle) => ({
              value: cycle,
              label:
                cycle === "YEARLY" && maxYearlySavingsPct > 0
                  ? `${BILLING_CYCLE_META[cycle].labelBn} (-${maxYearlySavingsPct}%)`
                  : BILLING_CYCLE_META[cycle].labelBn,
            }))}
          />
        </FilterToolbar>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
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
              <article
                key={plan.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "flex flex-col justify-between gap-6 p-4",
                  plan.isPopular || plan.id === initialPlanId
                    ? "border-primary ring-1 ring-primary/20"
                    : "border-border"
                )}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                        {plan.name}
                      </h3>
                      {plan.id === initialPlanId ? (
                        <Badge variant="outline">Selected</Badge>
                      ) : (
                        plan.badgeText && (
                          <Badge
                            variant={plan.isPopular ? "default" : "accent"}
                            className="rounded-sm px-2.5 py-0.5 text-xs font-semibold sm:text-sm"
                          >
                            {plan.badgeText}
                          </Badge>
                        )
                      )}
                    </div>

                    <p className="text-sm font-semibold text-muted-foreground sm:text-base">
                      {plan.tagline}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-display text-3xl leading-none font-semibold tracking-tight text-foreground tabular-nums sm:text-4xl">
                      {isPaidCycleUnavailable
                        ? "Unavailable"
                        : formatBdtFromPaisa(pricePaisa)}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">
                      {plan.tier === "FREE"
                        ? "forever"
                        : BILLING_CYCLE_META[selectedCycle].shortLabel}
                    </span>
                    {savingsPct > 0 && (
                      <Badge
                        variant="success"
                        className="ml-auto rounded-sm px-2.5 py-0.5 text-xs font-semibold sm:text-sm"
                      >
                        Save {savingsPct}%
                      </Badge>
                    )}
                  </div>

                  {/* Clean Quota Summary Pills */}
                  <div className="flex flex-wrap gap-2">
                    <Badge
                      variant="secondary"
                      className="rounded-sm px-2.5 py-1 text-xs font-semibold sm:text-sm"
                    >
                      {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                    </Badge>
                    <Badge
                      variant="secondary"
                      className="rounded-sm px-2.5 py-1 text-xs font-semibold sm:text-sm"
                    >
                      {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor")}
                    </Badge>
                    <Badge
                      variant="secondary"
                      className="rounded-sm px-2.5 py-1 text-xs font-semibold sm:text-sm"
                    >
                      {formatLimitLabel(
                        plan.maxFriendChallengesPerDay,
                        "Battles"
                      )}
                    </Badge>
                  </div>

                  <ul className="flex flex-1 flex-col gap-2.5 border-t border-border/75 pt-4 text-sm text-foreground sm:text-base">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check
                          className="mt-0.5 size-5 shrink-0 text-success"
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                        <span className="leading-snug font-semibold">
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  size="sm"
                  className="h-11 w-full rounded-md text-sm font-semibold sm:text-base"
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
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Select {plan.name}
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </article>
            )
          })}
        </div>
      </section>

      {variant !== "landing" && plans.length > 0 && (
        <section
          aria-label="Compare plan features"
          className="overflow-hidden rounded-2xl border bg-card"
        >
          <div className="px-6 py-5">
            <h2 className="text-xl font-semibold">Everything, side by side</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose the access that fits your preparation.
            </p>
          </div>
          <Table aria-label="Plan feature comparison">
            <TableHeader>
              <TableRow>
                <TableHead>Included access</TableHead>
                {plans.map((plan) => (
                  <TableHead key={plan.id}>{plan.name}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Daily exams</TableCell>
                {plans.map((plan) => (
                  <TableCell key={plan.id}>
                    {formatLimitLabel(plan.dailyExamLimit, "exams")}
                  </TableCell>
                ))}
              </TableRow>
              <TableRow>
                <TableCell>Daily AI tutor</TableCell>
                {plans.map((plan) => (
                  <TableCell key={plan.id}>
                    {formatLimitLabel(plan.dailyAiTutorLimit, "questions")}
                  </TableCell>
                ))}
              </TableRow>
              {(
                [
                  {
                    key: "canAccessPremiumQuestionBank",
                    label: "Premium question bank",
                  },
                  {
                    key: "canAccessDetailedAnalytics",
                    label: "Detailed analytics",
                  },
                  { key: "adFree", label: "Ad-free learning" },
                  {
                    key: "canAccessPrioritySupport",
                    label: "Priority support",
                  },
                ] as const
              ).map(({ key, label }) => (
                <TableRow key={key}>
                  <TableCell>{label}</TableCell>
                  {plans.map((plan) => (
                    <TableCell key={plan.id}>
                      {plan[key] ? "Included" : "Not included"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {variant === "landing" && (
        <Button variant="link" asChild>
          <Link href="/pricing">
            Compare plans and billing details{" "}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      )}

      {/* Row 4: Billing & Invoice History */}
      {showAccount && (
        <section
          aria-label="Billing history"
          className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-5 p-4 sm:p-5")}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Receipt
                className="size-6 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                Billing History
              </h2>
            </div>
            <span className="text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
              {ordersPagination?.total ?? orders.length} records
            </span>
          </div>

          {orders.length > 0 && (
            <FilterToolbar
              aria-label="Filter billing history"
              chips={orderFilterChips}
              onResetAll={resetOrderFilters}
            >
              <FilterSegmentGroup
                value={orderStatusFilter}
                onValueChange={(v) =>
                  setOrderStatusFilter(v as OrderStatusFilter)
                }
                ariaLabel="Filter invoices by status"
                options={[
                  { value: "ALL", label: "All", count: orders.length },
                  {
                    value: "PAID",
                    label: "Paid",
                    count: orderStatusCounts.paid,
                  },
                  {
                    value: "PENDING",
                    label: "Pending",
                    count: orderStatusCounts.pending,
                  },
                  {
                    value: "REJECTED",
                    label: "Rejected",
                    count: orderStatusCounts.rejected,
                  },
                ]}
              />
              <div className="flex flex-1 sm:max-w-sm">
                <FilterSearchInput
                  value={orderSearch}
                  onChange={setOrderSearch}
                  placeholder="Search invoice, plan, or TrxID..."
                  ariaLabel="Search billing history"
                />
              </div>
            </FilterToolbar>
          )}

          {filteredOrders.length === 0 ? (
            <EmptyState
              icon={<FileText aria-hidden="true" />}
              title={
                orders.length === 0
                  ? "No invoices yet"
                  : "No invoices match your filter"
              }
              description={
                orders.length === 0
                  ? "Your subscription receipts and bKash, Nagad, or Rocket verification records will show here."
                  : "Try clearing your search or status filter."
              }
              className="border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="flex flex-col gap-4 border-t border-border/75 pt-2">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Invoice
                      </TableHead>
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Plan
                      </TableHead>
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Payment
                      </TableHead>
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Amount
                      </TableHead>
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Status
                      </TableHead>
                      <TableHead className="py-3 text-sm font-semibold text-muted-foreground">
                        Date
                      </TableHead>
                      <TableHead className="py-3 text-right text-sm font-semibold text-muted-foreground">
                        Receipt
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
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
                          <TableCell className="py-3.5 font-mono text-sm font-semibold">
                            {order.invoiceNumber}
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex flex-col">
                              <span className="text-sm font-semibold text-foreground sm:text-base">
                                {order.planName}
                              </span>
                              <span className="text-sm font-semibold text-muted-foreground">
                                {BILLING_CYCLE_META[order.billingCycle].label}
                                {order.couponCode
                                  ? ` · ${order.couponCode}`
                                  : ""}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-foreground sm:text-base">
                                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              </span>
                              {order.transactionId && (
                                <span className="font-mono text-xs font-semibold text-muted-foreground sm:text-sm">
                                  {order.transactionId}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-sm font-semibold tabular-nums sm:text-base">
                            {formatBdtFromPaisa(order.finalAmountPaisa)}
                            {order.discountPaisa > 0 && (
                              <span className="block text-xs font-bold text-muted-foreground line-through sm:text-sm">
                                {formatBdtFromPaisa(order.subtotalPaisa)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex flex-col gap-1">
                              <Badge
                                variant={badgeVariant}
                                dot
                                className="w-fit rounded-sm px-2.5 py-0.5 text-xs font-semibold sm:text-sm"
                              >
                                {statusMeta.label}
                              </Badge>
                              {order.rejectionReason && (
                                <span className="max-w-44 truncate text-xs font-bold text-destructive-text sm:text-sm">
                                  {order.rejectionReason}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-sm font-semibold text-muted-foreground tabular-nums">
                            {formatDateShort(order.createdAtMs)}
                          </TableCell>
                          <TableCell className="py-3.5 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9 rounded-md px-3.5 text-sm font-semibold"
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
            </div>
          )}
        </section>
      )}

      {/* Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutPlan)}
        onOpenChange={(open) => {
          if (!open && !checkoutMutation.isPending) {
            quoteRequestRef.current += 1
            setCheckoutPlan(null)
          }
        }}
      >
        <DialogContent
          showCloseButton={!checkoutMutation.isPending}
          className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl sm:p-0"
        >
          <DialogHeader className="shrink-0 border-b px-5 py-5 sm:px-6">
            <DialogTitle className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight sm:text-2xl">
              <ShieldCheck
                className="size-5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              Complete your upgrade
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              {checkoutPlan?.name} · {BILLING_CYCLE_META[selectedCycle].label}{" "}
              billing
            </DialogDescription>
          </DialogHeader>

          {checkoutPlan && (
            <form
              onSubmit={(event) => {
                void checkoutForm.handleSubmit(handleSubmitCheckout)(event)
              }}
              noValidate
              className="flex min-h-0 flex-1 flex-col"
              aria-busy={checkoutMutation.isPending}
            >
              <fieldset
                disabled={checkoutMutation.isPending}
                className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6"
              >
                <legend className="sr-only">Payment details</legend>
                {/* Order Summary */}
                <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-muted-foreground">
                      {checkoutPlan.name} (
                      {BILLING_CYCLE_META[selectedCycle].label})
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatBdtFromPaisa(checkoutSubtotal)}
                    </span>
                  </div>
                  {checkoutDiscount > 0 && (
                    <div className="flex items-center justify-between font-bold text-success">
                      <span>Promo ({appliedQuote?.coupon?.code})</span>
                      <span className="font-semibold tabular-nums">
                        -{formatBdtFromPaisa(checkoutDiscount)}
                      </span>
                    </div>
                  )}
                  <Separator />
                  <div className="flex items-center justify-between font-display text-lg font-semibold text-foreground">
                    <span>Total Payable</span>
                    <span className="text-2xl text-accent-text tabular-nums">
                      {appliedQuote
                        ? formatBdtFromPaisa(checkoutFinal)
                        : "Confirming…"}
                    </span>
                  </div>
                </div>

                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                  {appliedQuote
                    ? "Price confirmed. Manual payments activate after review."
                    : "Confirming your price before you pay."}
                </p>

                {/* Promo Code */}
                {checkoutPlan.tier !== "FREE" && (
                  <FieldGroup>
                    <Field data-invalid={Boolean(quoteError) || undefined}>
                      <FieldLabel
                        htmlFor="checkout-promo"
                        className="text-sm font-semibold"
                      >
                        Promo Code
                      </FieldLabel>
                      <InputGroup className="h-11 rounded-md border-border bg-surface-elevated">
                        <InputGroupAddon align="inline-start">
                          <Tag aria-hidden="true" />
                        </InputGroupAddon>
                        <Controller
                          control={checkoutForm.control}
                          name="couponInput"
                          render={({ field }) => (
                            <InputGroupInput
                              id="checkout-promo"
                              placeholder="e.g. WELCOME25"
                              className="font-mono text-sm font-bold sm:text-base"
                              value={field.value}
                              onChange={(e) => {
                                field.onChange(e.target.value.toUpperCase())
                                quoteRequestRef.current += 1
                                setAppliedQuote(null)
                                setQuoteError(null)
                              }}
                              aria-invalid={Boolean(quoteError) || undefined}
                            />
                          )}
                        />
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton
                            type="button"
                            variant="outline"
                            className="h-8 rounded-md px-3 text-sm font-semibold"
                            onClick={handleApplyCoupon}
                            disabled={quoteMutation.isPending}
                          >
                            {quoteMutation.isPending ? (
                              <Spinner />
                            ) : appliedQuote?.coupon ? (
                              "Reapply"
                            ) : (
                              "Apply"
                            )}
                          </InputGroupButton>
                        </InputGroupAddon>
                      </InputGroup>
                      {quoteError && (
                        <FieldDescription
                          role="alert"
                          className="text-sm font-bold text-destructive-text"
                        >
                          {quoteError}
                        </FieldDescription>
                      )}
                      {appliedQuote?.coupon && (
                        <FieldDescription className="text-sm font-bold text-success">
                          Applied: {appliedQuote.coupon.title}
                        </FieldDescription>
                      )}
                    </Field>
                  </FieldGroup>
                )}

                {/* Payment Method */}
                {!appliedQuote ? (
                  <Alert>
                    <ShieldCheck aria-hidden="true" />
                    <AlertTitle>Confirm the total first</AlertTitle>
                    <AlertDescription>
                      {quoteError
                        ? "Check your connection or promo code, then confirm the price again."
                        : quoteMutation.isPending
                          ? "Getting the latest price…"
                          : "Choose Apply to confirm your total after changing the promo code."}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={quoteMutation.isPending}
                        onClick={handleApplyCoupon}
                      >
                        {quoteMutation.isPending ? (
                          <Spinner data-icon="inline-start" />
                        ) : null}
                        Confirm price
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : isInstantActivation ? (
                  <Alert className="rounded-lg border-success/30 bg-success-subtle">
                    <Sparkles className="text-success" aria-hidden="true" />
                    <AlertTitle className="text-base font-semibold text-success">
                      Ready for Instant Activation
                    </AlertTitle>
                    <AlertDescription className="text-sm font-semibold text-foreground sm:text-base">
                      Total payable is {formatBdtFromPaisa(0)}. Activate{" "}
                      {checkoutPlan.name} immediately with no waiting time.
                    </AlertDescription>
                  </Alert>
                ) : mfsOptions.length === 0 ? (
                  <Alert className="rounded-lg border-warning/30 bg-warning-subtle">
                    <Wallet className="text-warning" aria-hidden="true" />
                    <AlertTitle className="text-base font-semibold text-foreground">
                      Mobile Payment Temporarily Unavailable
                    </AlertTitle>
                    <AlertDescription className="text-sm font-semibold text-muted-foreground sm:text-base">
                      Manual bKash / Nagad / Rocket merchant accounts are
                      currently being configured. You can still activate a plan
                      instantly with a 100% promo code, or check back shortly.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        Payment Method
                      </span>
                      <Controller
                        control={checkoutForm.control}
                        name="mfsMethod"
                        render={({ field }) => (
                          <FilterSegmentGroup
                            value={activeMfs?.method ?? field.value}
                            onValueChange={(v) =>
                              field.onChange(v as "BKASH" | "NAGAD" | "ROCKET")
                            }
                            ariaLabel="Mobile financial service method"
                            className={cn(
                              "grid w-full",
                              mfsOptions.length === 1
                                ? "grid-cols-1"
                                : mfsOptions.length === 2
                                  ? "grid-cols-2"
                                  : "grid-cols-3"
                            )}
                            options={mfsOptions.map((opt) => ({
                              value: opt.method,
                              label: opt.label,
                            }))}
                          />
                        )}
                      />
                    </div>

                    {activeMfs && (
                      <div className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-accent/45 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-foreground sm:text-base">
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
                            size="sm"
                            className="h-9 rounded-md bg-surface-elevated px-3 font-mono text-sm font-semibold"
                            onClick={() =>
                              handleCopyNumber(activeMfs.accountNumber)
                            }
                          >
                            <Copy data-icon="inline-start" aria-hidden="true" />
                            {activeMfs.accountNumber}
                          </Button>
                        </div>
                        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed font-semibold text-muted-foreground">
                          {activeMfs.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <FieldGroup className="gap-4">
                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <Field
                          data-invalid={
                            Boolean(
                              checkoutForm.formState.errors.senderNumber
                            ) || undefined
                          }
                        >
                          <FieldLabel
                            htmlFor="mfs-sender"
                            className="text-sm font-semibold"
                          >
                            Your {activeMfs?.label ?? effectiveMfsMethod} Number
                          </FieldLabel>
                          <Input
                            id="mfs-sender"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            maxLength={24}
                            placeholder="017XXXXXXXX"
                            aria-invalid={
                              Boolean(
                                checkoutForm.formState.errors.senderNumber
                              ) || undefined
                            }
                            className="h-11 rounded-md text-sm font-bold sm:text-base"
                            {...checkoutForm.register("senderNumber")}
                          />
                          <FieldError
                            errors={[
                              checkoutForm.formState.errors.senderNumber,
                            ]}
                          />
                        </Field>

                        <Field
                          data-invalid={
                            Boolean(
                              checkoutForm.formState.errors.transactionId
                            ) || undefined
                          }
                        >
                          <FieldLabel
                            htmlFor="mfs-trx"
                            className="text-sm font-semibold"
                          >
                            Transaction ID (TrxID)
                          </FieldLabel>
                          <Controller
                            control={checkoutForm.control}
                            name="transactionId"
                            render={({ field, fieldState }) => (
                              <>
                                <Input
                                  id="mfs-trx"
                                  autoComplete="off"
                                  spellCheck={false}
                                  maxLength={40}
                                  placeholder="e.g. BKS8H2K9PQ"
                                  value={field.value}
                                  onChange={(e) =>
                                    field.onChange(e.target.value.toUpperCase())
                                  }
                                  aria-invalid={fieldState.invalid || undefined}
                                  className="h-11 rounded-md font-mono text-sm font-bold sm:text-base"
                                />
                                <FieldError errors={[fieldState.error]} />
                              </>
                            )}
                          />
                        </Field>
                      </div>

                      <Field
                        data-invalid={
                          Boolean(checkoutForm.formState.errors.paymentNote) ||
                          undefined
                        }
                      >
                        <FieldLabel
                          htmlFor="mfs-note"
                          className="text-sm font-semibold"
                        >
                          Note (Optional)
                        </FieldLabel>
                        <Textarea
                          id="mfs-note"
                          rows={2}
                          placeholder="Optional reference for verification"
                          aria-invalid={
                            Boolean(
                              checkoutForm.formState.errors.paymentNote
                            ) || undefined
                          }
                          className="rounded-md text-sm font-semibold sm:text-base"
                          {...checkoutForm.register("paymentNote")}
                        />
                        <FieldError
                          errors={[checkoutForm.formState.errors.paymentNote]}
                        />
                      </Field>
                    </FieldGroup>
                  </div>
                )}

                {checkoutError && (
                  <Alert variant="destructive" className="rounded-lg">
                    <AlertTitle className="text-base font-semibold">
                      Checkout Error
                    </AlertTitle>
                    <AlertDescription className="text-sm font-semibold sm:text-base">
                      {checkoutError}
                    </AlertDescription>
                  </Alert>
                )}

                <p className="text-xs leading-relaxed text-muted-foreground">
                  By submitting payment you agree to our{" "}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    Terms
                  </a>{" "}
                  and{" "}
                  <a
                    href="/refund-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    Refund Policy
                  </a>
                  .
                </p>
              </fieldset>
              <DialogFooter className="shrink-0 gap-2.5 bg-background px-5 py-4 sm:px-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 rounded-md px-5 text-sm font-semibold sm:text-base"
                  disabled={checkoutMutation.isPending}
                  onClick={() => {
                    quoteRequestRef.current += 1
                    setCheckoutPlan(null)
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-11 rounded-md px-5 text-sm font-semibold sm:text-base"
                  disabled={
                    !appliedQuote ||
                    quoteMutation.isPending ||
                    checkoutMutation.isPending ||
                    !isAuthenticated ||
                    (!isInstantActivation && mfsOptions.length === 0)
                  }
                >
                  {checkoutMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  {isInstantActivation
                    ? `Activate ${checkoutPlan.name}`
                    : `Submit for verification · ${formatBdtFromPaisa(checkoutFinal)}`}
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
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight sm:text-2xl">
              <Receipt
                className="size-5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              Invoice Receipt
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Vittimul MCQ · Official Payment Record
            </DialogDescription>
          </DialogHeader>

          {receiptOrder && (
            <div className="flex flex-col gap-3 border-y border-border/75 py-4 text-sm sm:text-base">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">
                  Invoice
                </span>
                <span className="font-mono font-semibold text-foreground">
                  {receiptOrder.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">
                  Status
                </span>
                <Badge
                  variant={
                    ORDER_STATUS_LABELS[receiptOrder.status].variant ===
                    "secondary"
                      ? "outline"
                      : ORDER_STATUS_LABELS[receiptOrder.status].variant
                  }
                  dot
                  className="rounded-sm px-2.5 py-0.5 text-xs font-semibold sm:text-sm"
                >
                  {ORDER_STATUS_LABELS[receiptOrder.status].label}
                </Badge>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">
                  Plan
                </span>
                <span className="font-semibold text-foreground">
                  {receiptOrder.planName} ·{" "}
                  {BILLING_CYCLE_META[receiptOrder.billingCycle].label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">
                  Method
                </span>
                <span className="font-bold text-foreground">
                  {PAYMENT_METHOD_LABELS[receiptOrder.paymentMethod]}
                </span>
              </div>
              {receiptOrder.senderNumber && (
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground">
                    Sender
                  </span>
                  <span className="font-mono font-bold">
                    {receiptOrder.senderNumber}
                  </span>
                </div>
              )}
              {receiptOrder.transactionId && (
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-muted-foreground">
                    TrxID
                  </span>
                  <span className="font-mono font-semibold">
                    {receiptOrder.transactionId}
                  </span>
                </div>
              )}
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">
                  Subtotal
                </span>
                <span className="font-bold tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.subtotalPaisa)}
                </span>
              </div>
              {receiptOrder.discountPaisa > 0 && (
                <div className="flex items-center justify-between font-bold text-success">
                  <span>Discount ({receiptOrder.couponCode ?? "Promo"})</span>
                  <span className="font-semibold tabular-nums">
                    -{formatBdtFromPaisa(receiptOrder.discountPaisa)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between font-display text-lg font-semibold text-foreground">
                <span>Total</span>
                <span className="text-xl text-accent-text tabular-nums">
                  {formatBdtFromPaisa(receiptOrder.finalAmountPaisa)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
                <span>Date</span>
                <span className="tabular-nums">
                  {formatDateShort(receiptOrder.createdAtMs)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="no-print gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-md px-4 text-sm font-semibold"
              onClick={() => window.print()}
            >
              <Printer data-icon="inline-start" aria-hidden="true" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-md px-5 text-sm font-semibold"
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
