"use client"

import * as React from "react"
import { useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import {
  BILLING_CYCLE_META,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatBdtFromPaisa,
  formatLimitLabel,
} from "@/lib/plans"
import type {
  AdminBillingOverviewDto,
  BillingCycle,
  CouponDiscountType,
  PaymentOrderDto,
  PlanTier,
  PromoCouponDto,
  SubscriptionPlanDto,
} from "@/types/plans"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { Switch } from "@/components/ui/switch"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
} from "@/components/ui/alert-dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Gift,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Tag,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react"

interface AdminPlansResponse {
  overview: AdminBillingOverviewDto
  plans: SubscriptionPlanDto[]
  coupons: PromoCouponDto[]
}

interface AdminPaymentsResponse {
  orders: PaymentOrderDto[]
  pagination: PaginationMeta
}

const MODAL_INPUT_CLASS =
  "h-10 rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
const MODAL_SELECT_CLASS =
  "w-full rounded-md border-border bg-surface-elevated text-sm font-semibold"
const MODAL_TEXTAREA_CLASS =
  "rounded-md border-border bg-surface-elevated px-3 py-2 text-sm font-semibold"

function formatDateShort(ms: number | null): string {
  if (!ms) return "—"
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function parseOptionalInt(val: string): number | null {
  const trimmed = val.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : null
}

function takaToPaisa(val: string): number {
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.round(num * 100)
}

export function AdminBillingPanel() {
  const queryClient = useQueryClient()

  // Payment list filters
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [paymentSearch, setPaymentSearch] = useState("")
  const debouncedSearch = useDebouncedValue(paymentSearch, 300)
  const [paymentsPage, setPaymentsPage] = useResettablePage(
    `${statusFilter}:${debouncedSearch}`
  )

  // Approve / Reject / Refund modals
  const [approveTarget, setApproveTarget] = useState<PaymentOrderDto | null>(
    null
  )
  const [rejectTarget, setRejectTarget] = useState<{
    order: PaymentOrderDto
    mode: "REJECT" | "REFUND"
  } | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  // Plan editor dialog
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDto | null>(
    null
  )
  const [createPlanOpen, setCreatePlanOpen] = useState(false)
  const [planForm, setPlanForm] = useState({
    code: "",
    slug: "",
    name: "",
    tagline: "",
    tier: "PRO" as PlanTier,
    badgeText: "",
    monthlyTaka: "299",
    quarterlyTaka: "799",
    yearlyTaka: "2499",
    lifetimeTaka: "4999",
    dailyExamLimit: "",
    dailyAiTutorLimit: "50",
    maxFriendChallengesPerDay: "15",
    canAccessPremiumQuestionBank: true,
    canAccessLiveModelTests: true,
    canAccessDetailedAnalytics: true,
    canAccessCustomDrills: true,
    canAccessPrioritySupport: false,
    adFree: true,
    isPopular: false,
    isActive: true,
    featuresText: "",
  })

  // Coupon dialog
  const [couponOpen, setCouponOpen] = useState(false)
  const [couponForm, setCouponForm] = useState({
    code: "",
    title: "",
    discountType: "PERCENT" as CouponDiscountType,
    discountValue: "20",
    minOrderTaka: "0",
    maxDiscountTaka: "",
    maxRedemptions: "100",
    maxPerUser: "1",
    expiresAt: "",
  })

  // Direct Grant form
  const [grantForm, setGrantForm] = useState({
    userEmail: "",
    planId: "",
    billingCycle: "MONTHLY" as BillingCycle,
    notes: "",
  })

  const {
    data: plansData,
    isLoading: plansLoading,
    error: plansError,
  } = useQuery({
    queryKey: queryKeys.admin.billingPlans,
    queryFn: async ({ signal }) => {
      const res = await api.get<AdminPlansResponse>("/admin/plans", { signal })
      return res.data
    },
  })

  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: queryKeys.admin.billingPayments({
      status: statusFilter,
      q: debouncedSearch,
      page: paymentsPage,
      pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({
        page: String(paymentsPage),
        pageSize: "12",
      })
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (debouncedSearch.trim()) qs.set("q", debouncedSearch.trim())
      const res = await api.get<AdminPaymentsResponse>(
        `/admin/payments?${qs.toString()}`,
        { signal }
      )
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const invalidateBilling = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.plans.all })
  }

  const reviewMutation = useMutation({
    mutationFn: async (vars: {
      orderId: string
      decision: "APPROVE" | "REJECT" | "REFUND"
      rejectionReason?: string
    }) => {
      const res = await api.patch(`/admin/payments/${vars.orderId}`, {
        decision: vars.decision,
        rejectionReason: vars.rejectionReason,
      })
      return res.data
    },
    onSuccess: (_data, vars) => {
      setApproveTarget(null)
      setRejectTarget(null)
      setRejectReason("")
      invalidateBilling()
      toast.success(
        vars.decision === "APPROVE"
          ? "Payment approved and subscription activated!"
          : vars.decision === "REJECT"
            ? "Payment order rejected."
            : "Payment refunded and subscription revoked."
      )
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update order."
      )
    },
  })

  const savePlanMutation = useMutation({
    mutationFn: async () => {
      const features = planForm.featuresText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)

      const shared = {
        name: planForm.name.trim(),
        tagline: planForm.tagline.trim(),
        tier: planForm.tier,
        badgeText: planForm.badgeText.trim() || null,
        monthlyPricePaisa: takaToPaisa(planForm.monthlyTaka),
        quarterlyPricePaisa: takaToPaisa(planForm.quarterlyTaka),
        yearlyPricePaisa: takaToPaisa(planForm.yearlyTaka),
        lifetimePricePaisa: takaToPaisa(planForm.lifetimeTaka),
        dailyExamLimit: parseOptionalInt(planForm.dailyExamLimit),
        dailyAiTutorLimit: parseOptionalInt(planForm.dailyAiTutorLimit),
        maxFriendChallengesPerDay: parseOptionalInt(
          planForm.maxFriendChallengesPerDay
        ),
        canAccessPremiumQuestionBank: planForm.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: planForm.canAccessLiveModelTests,
        canAccessDetailedAnalytics: planForm.canAccessDetailedAnalytics,
        canAccessCustomDrills: planForm.canAccessCustomDrills,
        canAccessPrioritySupport: planForm.canAccessPrioritySupport,
        adFree: planForm.adFree,
        isPopular: planForm.isPopular,
        isActive: planForm.isActive,
        features: features.length > 0 ? features : ["Platform access"],
      }

      if (editingPlan) {
        return api.patch(`/admin/plans/${editingPlan.id}`, shared)
      }
      return api.post("/admin/plans", {
        ...shared,
        code: planForm.code.trim().toUpperCase(),
        slug: planForm.slug.trim().toLowerCase(),
      })
    },
    onSuccess: () => {
      setEditingPlan(null)
      setCreatePlanOpen(false)
      invalidateBilling()
      toast.success(editingPlan ? "Plan updated." : "New plan created.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not save plan."
      )
    },
  })

  const togglePlanActiveMutation = useMutation({
    mutationFn: async (vars: { planId: string; isActive: boolean }) =>
      api.patch(`/admin/plans/${vars.planId}`, { isActive: vars.isActive }),
    onSuccess: () => {
      invalidateBilling()
      toast.success("Plan visibility updated.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to update plan."
      )
    },
  })

  const createCouponMutation = useMutation({
    mutationFn: async () => {
      const discountValue =
        couponForm.discountType === "PERCENT"
          ? Math.round(Number(couponForm.discountValue))
          : takaToPaisa(couponForm.discountValue)

      return api.post("/admin/coupons", {
        code: couponForm.code.trim().toUpperCase(),
        title: couponForm.title.trim(),
        discountType: couponForm.discountType,
        discountValue,
        minOrderPaisa: takaToPaisa(couponForm.minOrderTaka),
        maxDiscountPaisa: couponForm.maxDiscountTaka.trim()
          ? takaToPaisa(couponForm.maxDiscountTaka)
          : null,
        maxRedemptions: parseOptionalInt(couponForm.maxRedemptions),
        maxPerUser: Math.max(1, Number(couponForm.maxPerUser) || 1),
        expiresAt: couponForm.expiresAt
          ? new Date(couponForm.expiresAt).toISOString()
          : null,
        isActive: true,
      })
    },
    onSuccess: () => {
      setCouponOpen(false)
      setCouponForm({
        code: "",
        title: "",
        discountType: "PERCENT",
        discountValue: "20",
        minOrderTaka: "0",
        maxDiscountTaka: "",
        maxRedemptions: "100",
        maxPerUser: "1",
        expiresAt: "",
      })
      invalidateBilling()
      toast.success("Promo coupon created.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create coupon."
      )
    },
  })

  const toggleCouponMutation = useMutation({
    mutationFn: async (vars: { couponId: string; isActive: boolean }) =>
      api.patch(`/admin/coupons/${vars.couponId}`, { isActive: vars.isActive }),
    onSuccess: () => {
      invalidateBilling()
      toast.success("Coupon status updated.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update coupon."
      )
    },
  })

  const grantMutation = useMutation({
    mutationFn: async () =>
      api.post("/admin/subscriptions/grant", {
        userEmail: grantForm.userEmail.trim(),
        planId: grantForm.planId,
        billingCycle: grantForm.billingCycle,
        notes: grantForm.notes.trim() || undefined,
      }),
    onSuccess: () => {
      setGrantForm({
        userEmail: "",
        planId: "",
        billingCycle: "MONTHLY",
        notes: "",
      })
      invalidateBilling()
      toast.success("Subscription granted successfully!")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not grant subscription."
      )
    },
  })

  const openEditPlan = (plan: SubscriptionPlanDto) => {
    setEditingPlan(plan)
    setCreatePlanOpen(true)
    setPlanForm({
      code: plan.code,
      slug: plan.slug,
      name: plan.name,
      tagline: plan.tagline,
      tier: plan.tier,
      badgeText: plan.badgeText ?? "",
      monthlyTaka: String(plan.monthlyPricePaisa / 100),
      quarterlyTaka: String(plan.quarterlyPricePaisa / 100),
      yearlyTaka: String(plan.yearlyPricePaisa / 100),
      lifetimeTaka: String(plan.lifetimePricePaisa / 100),
      dailyExamLimit:
        plan.dailyExamLimit === null ? "" : String(plan.dailyExamLimit),
      dailyAiTutorLimit:
        plan.dailyAiTutorLimit === null ? "" : String(plan.dailyAiTutorLimit),
      maxFriendChallengesPerDay:
        plan.maxFriendChallengesPerDay === null
          ? ""
          : String(plan.maxFriendChallengesPerDay),
      canAccessPremiumQuestionBank: plan.canAccessPremiumQuestionBank,
      canAccessLiveModelTests: plan.canAccessLiveModelTests,
      canAccessDetailedAnalytics: plan.canAccessDetailedAnalytics,
      canAccessCustomDrills: plan.canAccessCustomDrills,
      canAccessPrioritySupport: plan.canAccessPrioritySupport,
      adFree: plan.adFree,
      isPopular: plan.isPopular,
      isActive: plan.isActive,
      featuresText: plan.features.join("\n"),
    })
  }

  const openNewPlan = () => {
    setEditingPlan(null)
    setCreatePlanOpen(true)
    setPlanForm({
      code: "",
      slug: "",
      name: "",
      tagline: "",
      tier: "PRO",
      badgeText: "",
      monthlyTaka: "399",
      quarterlyTaka: "999",
      yearlyTaka: "2999",
      lifetimeTaka: "5999",
      dailyExamLimit: "",
      dailyAiTutorLimit: "60",
      maxFriendChallengesPerDay: "20",
      canAccessPremiumQuestionBank: true,
      canAccessLiveModelTests: true,
      canAccessDetailedAnalytics: true,
      canAccessCustomDrills: true,
      canAccessPrioritySupport: false,
      adFree: true,
      isPopular: false,
      isActive: true,
      featuresText:
        "আনলিমিটেড মডেল টেস্ট\nপূর্ণাঙ্গ প্রশ্নব্যাংক অ্যাক্সেস\nAI Tutor সহায়তা",
    })
  }

  const overview = plansData?.overview
  const plans = plansData?.plans ?? []
  const coupons = plansData?.coupons ?? []
  const orders = paymentsData?.orders ?? []
  const ordersPagination = paymentsData?.pagination

  if (plansError instanceof ApiError && plansError.statusCode === 403) {
    return (
      <Alert className="rounded-lg border border-border bg-surface-elevated shadow-2xs">
        <CreditCard aria-hidden="true" />
        <AlertTitle>Administrator Access Required</AlertTitle>
        <AlertDescription>
          Subscription plans, promo codes, and MFS payment approvals are
          restricted to Administrator accounts.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Row 1: Compact Bold KPI Strip */}
      {plansLoading ? (
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-18 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : (
        <section
          aria-label="Billing metrics"
          className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
        >
          <StatCard
            label="Paid Subscribers"
            value={(overview?.activePaidSubscribers ?? 0).toLocaleString()}
            tone="primary"
            icon={<Users strokeWidth={2.2} />}
          />
          <StatCard
            label="Verified Revenue"
            value={formatBdtFromPaisa(overview?.totalRevenuePaisa ?? 0)}
            tone="success"
            icon={<TrendingUp strokeWidth={2.2} />}
          />
          <StatCard
            label="Pending MFS"
            value={(overview?.pendingReviewOrders ?? 0).toLocaleString()}
            tone={
              (overview?.pendingReviewOrders ?? 0) > 0 ? "warning" : "primary"
            }
            icon={<Clock strokeWidth={2.2} />}
          />
          <StatCard
            label="Active Coupons"
            value={(overview?.activeCouponsCount ?? 0).toLocaleString()}
            tone="default"
            icon={<Tag strokeWidth={2.2} />}
          />
        </section>
      )}

      {/* Row 2: Compact Swiss Sub-Tabs */}
      <Tabs defaultValue="orders" className="flex min-w-0 flex-col gap-3">
        <div className="max-w-full overflow-x-auto pb-0.5">
          <TabsList className="h-auto w-fit gap-1 rounded-md border border-border bg-muted/45 p-1 group-data-horizontal/tabs:h-auto">
            <TabsTrigger
              value="orders"
              className="h-8 flex-none gap-1.5 rounded-sm px-3 text-xs font-extrabold sm:text-sm"
            >
              Orders
              {(overview?.pendingReviewOrders ?? 0) > 0 && (
                <Badge
                  variant="warning"
                  className="rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums"
                >
                  {overview?.pendingReviewOrders}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger
              value="plans"
              className="h-8 flex-none rounded-sm px-3 text-xs font-extrabold sm:text-sm"
            >
              Plans ({plans.length})
            </TabsTrigger>
            <TabsTrigger
              value="coupons"
              className="h-8 flex-none rounded-sm px-3 text-xs font-extrabold sm:text-sm"
            >
              Coupons ({coupons.length})
            </TabsTrigger>
            <TabsTrigger
              value="grant"
              className="h-8 flex-none rounded-sm px-3 text-xs font-extrabold sm:text-sm"
            >
              Direct Grant
            </TabsTrigger>
          </TabsList>
        </div>

        {/* 1. PAYMENT ORDERS */}
        <TabsContent value="orders" className="flex flex-col gap-3">
          <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:items-center">
            <div className="max-w-full overflow-x-auto rounded-md border border-border bg-muted/40 p-1">
              <ToggleGroup
                type="single"
                value={statusFilter}
                onValueChange={(v) => {
                  if (v) setStatusFilter(v)
                }}
                className="gap-1"
              >
                {[
                  { value: "ALL", label: "All" },
                  { value: "UNDER_REVIEW", label: "Under Review" },
                  { value: "PAID", label: "Paid" },
                  { value: "REJECTED", label: "Rejected" },
                  { value: "REFUNDED", label: "Refunded" },
                ].map((item) => (
                  <ToggleGroupItem
                    key={item.value}
                    value={item.value}
                    className="h-7 rounded-sm border-0 px-2.5 text-xs font-extrabold text-muted-foreground hover:bg-surface-elevated hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {item.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:w-80">
              <InputGroupAddon align="inline-start" className="pl-3">
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                placeholder="Search invoice, TrxID, email..."
                aria-label="Search payment orders"
                className="h-full text-sm font-semibold"
              />
              {paymentSearch && (
                <InputGroupAddon align="inline-end" className="pr-1.5">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => setPaymentSearch("")}
                    className="rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  >
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              {paymentsLoading ? (
                <Skeleton className="h-52 w-full rounded-md" />
              ) : orders.length === 0 ? (
                <Empty className="py-5">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CreditCard aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>No payment orders</EmptyTitle>
                    <EmptyDescription>
                      Try clearing your filter or search query.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invoice</TableHead>
                          <TableHead>Student</TableHead>
                          <TableHead>Plan</TableHead>
                          <TableHead>MFS / TrxID</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((order) => {
                          const meta = ORDER_STATUS_LABELS[order.status]
                          const canReview =
                            order.status === "UNDER_REVIEW" ||
                            order.status === "PENDING"

                          return (
                            <TableRow key={order.id}>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="font-mono text-xs font-extrabold text-foreground">
                                    {order.invoiceNumber}
                                  </span>
                                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                                    {formatDateShort(order.createdAtMs)}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-foreground">
                                    {order.userName || "Student"}
                                  </span>
                                  <span className="text-xs font-semibold text-muted-foreground">
                                    {order.userEmail}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-foreground">
                                    {order.planName}
                                  </span>
                                  <span className="text-xs font-semibold text-muted-foreground">
                                    {BILLING_CYCLE_META[order.billingCycle].label}
                                    {order.couponCode
                                      ? ` · ${order.couponCode}`
                                      : ""}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-xs font-bold text-foreground">
                                    {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                                  </span>
                                  {order.transactionId && (
                                    <span className="font-mono text-xs font-bold text-foreground">
                                      {order.transactionId}
                                    </span>
                                  )}
                                  {order.senderNumber && (
                                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                                      {order.senderNumber}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-sm font-extrabold text-foreground tabular-nums">
                                {formatBdtFromPaisa(order.finalAmountPaisa)}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={meta.variant}
                                  dot
                                  className="rounded-sm text-xs font-extrabold"
                                >
                                  {meta.label}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {canReview && (
                                    <>
                                      <Button
                                        size="xs"
                                        className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                                        onClick={() => setApproveTarget(order)}
                                      >
                                        <CheckCircle2
                                          data-icon="inline-start"
                                          aria-hidden="true"
                                        />
                                        Approve
                                      </Button>
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        className="h-8 rounded-md border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                                        onClick={() => {
                                          setRejectReason("")
                                          setRejectTarget({
                                            order,
                                            mode: "REJECT",
                                          })
                                        }}
                                      >
                                        <XCircle
                                          data-icon="inline-start"
                                          aria-hidden="true"
                                        />
                                        Reject
                                      </Button>
                                    </>
                                  )}
                                  {order.status === "PAID" && (
                                    <Button
                                      size="xs"
                                      variant="ghost"
                                      className="h-8 rounded-md px-2.5 text-xs font-extrabold text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                                      onClick={() => {
                                        setRejectReason("")
                                        setRejectTarget({
                                          order,
                                          mode: "REFUND",
                                        })
                                      }}
                                    >
                                      <RotateCcw
                                        data-icon="inline-start"
                                        aria-hidden="true"
                                      />
                                      Refund
                                    </Button>
                                  )}
                                </div>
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
                      onPageChange={setPaymentsPage}
                    />
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. PLANS & QUOTAS */}
        <TabsContent value="plans" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
              Subscription Tiers
            </h2>
            <Button
              size="sm"
              className="h-9 rounded-md px-3.5 text-xs font-extrabold sm:text-sm"
              onClick={openNewPlan}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              New Plan
            </Button>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card
                key={plan.id}
                className={cn(
                  "flex flex-col justify-between rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40",
                  plan.isPopular &&
                    "border-primary/40 bg-linear-to-br from-surface-elevated via-surface-elevated to-accent/35"
                )}
              >
                <CardHeader className="flex flex-col gap-2 px-3.5 sm:px-4">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                        <Crown
                          className="size-4"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="truncate">{plan.name}</span>
                    </CardTitle>
                    <Switch
                      checked={plan.isActive}
                      onCheckedChange={(checked) =>
                        togglePlanActiveMutation.mutate({
                          planId: plan.id,
                          isActive: checked,
                        })
                      }
                      aria-label={`Toggle ${plan.name} active`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="rounded-sm border-border bg-muted/45 font-mono text-xs font-extrabold text-foreground"
                    >
                      {plan.code}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {plan.tier}
                    </Badge>
                    <Badge
                      variant="success"
                      className="rounded-sm text-xs font-extrabold tabular-nums"
                    >
                      {plan.activeSubscriberCount ?? 0} active
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
                  <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/35 p-3 text-xs">
                    <div>
                      <span className="font-bold text-muted-foreground">
                        Monthly
                      </span>
                      <p className="mt-0.5 text-sm font-extrabold text-foreground tabular-nums">
                        {formatBdtFromPaisa(plan.monthlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground">
                        Quarterly
                      </span>
                      <p className="mt-0.5 text-sm font-extrabold text-foreground tabular-nums">
                        {formatBdtFromPaisa(plan.quarterlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground">
                        Yearly
                      </span>
                      <p className="mt-0.5 text-sm font-extrabold text-foreground tabular-nums">
                        {formatBdtFromPaisa(plan.yearlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground">
                        Lifetime
                      </span>
                      <p className="mt-0.5 text-sm font-extrabold text-foreground tabular-nums">
                        {formatBdtFromPaisa(plan.lifetimePricePaisa)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-xs font-bold text-foreground">
                      {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                    </span>
                    <span className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-xs font-bold text-foreground">
                      {formatLimitLabel(plan.dailyAiTutorLimit, "AI")}
                    </span>
                    <span className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-xs font-bold text-foreground">
                      {formatLimitLabel(plan.maxFriendChallengesPerDay, "Rooms")}
                    </span>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 w-full rounded-md border-border bg-surface-elevated text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40 sm:text-sm"
                    onClick={() => openEditPlan(plan)}
                  >
                    <Pencil data-icon="inline-start" aria-hidden="true" />
                    Edit Plan
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 3. PROMO COUPONS */}
        <TabsContent value="coupons">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center justify-between gap-3 px-3.5 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Tag
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Promo Coupons
                </CardTitle>
              </div>
              <CardAction className="self-center">
                <Button
                  size="sm"
                  className="h-9 rounded-md px-3.5 text-xs font-extrabold sm:text-sm"
                  onClick={() => setCouponOpen(true)}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  New Coupon
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              {coupons.length === 0 ? (
                <Empty className="py-5">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Tag aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>No promo coupons yet</EmptyTitle>
                    <EmptyDescription>
                      Create a promo coupon to offer seasonal or scholarship
                      discounts.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead>Discount</TableHead>
                        <TableHead>Redemptions</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead className="text-right">Active</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {coupons.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono text-xs font-extrabold text-foreground sm:text-sm">
                            {c.code}
                          </TableCell>
                          <TableCell className="font-bold text-foreground">
                            {c.title}
                          </TableCell>
                          <TableCell className="font-extrabold text-foreground tabular-nums">
                            {c.discountType === "PERCENT"
                              ? `${c.discountValue}%`
                              : formatBdtFromPaisa(c.discountValue)}
                            {c.minOrderPaisa > 0 && (
                              <span className="block text-xs font-semibold text-muted-foreground">
                                Min {formatBdtFromPaisa(c.minOrderPaisa)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-foreground tabular-nums sm:text-sm">
                            {c.redeemedCount} /{" "}
                            {c.maxRedemptions === null ? "∞" : c.maxRedemptions}
                            <span className="block text-xs font-semibold text-muted-foreground">
                              Max {c.maxPerUser}/user
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                            {formatDateShort(c.expiresAtMs)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Switch
                              checked={c.isActive}
                              onCheckedChange={(checked) =>
                                toggleCouponMutation.mutate({
                                  couponId: c.id,
                                  isActive: checked,
                                })
                              }
                              aria-label={`Toggle coupon ${c.code}`}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. DIRECT GRANT */}
        <TabsContent value="grant">
          <Card className="max-w-xl rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="px-3.5 sm:px-4">
              <CardTitle className="flex items-center gap-2 font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Gift
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                Grant Subscription
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  grantMutation.mutate()
                }}
                className="flex flex-col gap-3.5"
              >
                <FieldGroup className="gap-3.5">
                  <Field>
                    <FieldLabel htmlFor="grant-email">Student Email</FieldLabel>
                    <Input
                      id="grant-email"
                      type="email"
                      placeholder="student@vittimul.com"
                      value={grantForm.userEmail}
                      onChange={(e) =>
                        setGrantForm((prev) => ({
                          ...prev,
                          userEmail: e.target.value,
                        }))
                      }
                      className={MODAL_INPUT_CLASS}
                      required
                    />
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="grant-plan">Plan</FieldLabel>
                      <Select
                        value={grantForm.planId}
                        onValueChange={(v) =>
                          setGrantForm((prev) => ({ ...prev, planId: v }))
                        }
                      >
                        <SelectTrigger
                          id="grant-plan"
                          size="sm"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue placeholder="Select plan" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {plans.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="grant-cycle">Duration</FieldLabel>
                      <Select
                        value={grantForm.billingCycle}
                        onValueChange={(v) =>
                          setGrantForm((prev) => ({
                            ...prev,
                            billingCycle: v as BillingCycle,
                          }))
                        }
                      >
                        <SelectTrigger
                          id="grant-cycle"
                          size="sm"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="MONTHLY">
                              Monthly (30d)
                            </SelectItem>
                            <SelectItem value="QUARTERLY">
                              Quarterly (90d)
                            </SelectItem>
                            <SelectItem value="YEARLY">
                              Yearly (365d)
                            </SelectItem>
                            <SelectItem value="LIFETIME">Lifetime</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel htmlFor="grant-notes">Audit Note</FieldLabel>
                    <Textarea
                      id="grant-notes"
                      rows={2}
                      placeholder="e.g. Scholarship or support grant"
                      value={grantForm.notes}
                      onChange={(e) =>
                        setGrantForm((prev) => ({
                          ...prev,
                          notes: e.target.value,
                        }))
                      }
                      className={MODAL_TEXTAREA_CLASS}
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  size="sm"
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
                  disabled={
                    grantMutation.isPending ||
                    !grantForm.userEmail.trim() ||
                    !grantForm.planId
                  }
                >
                  {grantMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Grant Plan Now
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Approve Confirmation */}
      <AlertDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null)
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Approve MFS Payment?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm{" "}
              <strong>
                {formatBdtFromPaisa(approveTarget?.finalAmountPaisa ?? 0)}
              </strong>{" "}
              via{" "}
              <strong>
                {approveTarget
                  ? PAYMENT_METHOD_LABELS[approveTarget.paymentMethod]
                  : ""}
              </strong>{" "}
              (TrxID: <strong>{approveTarget?.transactionId ?? "N/A"}</strong>)
              for <strong>{approveTarget?.userEmail}</strong>. This activates{" "}
              <strong>{approveTarget?.planName}</strong> immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md font-bold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-md font-bold"
              onClick={() => {
                if (!approveTarget) return
                reviewMutation.mutate({
                  orderId: approveTarget.id,
                  decision: "APPROVE",
                })
              }}
              disabled={reviewMutation.isPending}
            >
              {reviewMutation.isPending && <Spinner data-icon="inline-start" />}
              Approve &amp; Activate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject / Refund Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null)
        }}
      >
        <DialogContent className="rounded-lg sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {rejectTarget?.mode === "REFUND"
                ? "Refund Paid Order"
                : "Reject Payment Order"}
            </DialogTitle>
            <DialogDescription>
              {rejectTarget?.order.invoiceNumber} ·{" "}
              {rejectTarget?.order.userEmail}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="reject-reason">Reason</FieldLabel>
              <Textarea
                id="reject-reason"
                rows={3}
                placeholder="Enter a clear reason for the student"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className={MODAL_TEXTAREA_CLASS}
              />
            </Field>
          </FieldGroup>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-md px-4 font-bold"
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-9 rounded-md px-4 font-bold"
              disabled={
                reviewMutation.isPending || rejectReason.trim().length < 4
              }
              onClick={() => {
                if (!rejectTarget) return
                reviewMutation.mutate({
                  orderId: rejectTarget.order.id,
                  decision: rejectTarget.mode,
                  rejectionReason: rejectReason.trim(),
                })
              }}
            >
              {reviewMutation.isPending && <Spinner data-icon="inline-start" />}
              {rejectTarget?.mode === "REFUND" ? "Confirm Refund" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Plan Dialog */}
      <Dialog open={createPlanOpen} onOpenChange={setCreatePlanOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? `Edit ${editingPlan.name}` : "Create Plan"}
            </DialogTitle>
            <DialogDescription>
              Leave daily limit inputs blank for unlimited access.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              savePlanMutation.mutate()
            }}
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              {!editingPlan && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="plan-code">Code</FieldLabel>
                    <Input
                      id="plan-code"
                      placeholder="PRO_PLUS"
                      value={planForm.code}
                      onChange={(e) =>
                        setPlanForm((p) => ({
                          ...p,
                          code: e.target.value.toUpperCase(),
                        }))
                      }
                      className={MODAL_INPUT_CLASS}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="plan-slug">Slug</FieldLabel>
                    <Input
                      id="plan-slug"
                      placeholder="pro-plus"
                      value={planForm.slug}
                      onChange={(e) =>
                        setPlanForm((p) => ({
                          ...p,
                          slug: e.target.value.toLowerCase(),
                        }))
                      }
                      className={MODAL_INPUT_CLASS}
                      required
                    />
                  </Field>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="plan-name">Name</FieldLabel>
                  <Input
                    id="plan-name"
                    value={planForm.name}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className={MODAL_INPUT_CLASS}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="plan-tier">Tier</FieldLabel>
                  <Select
                    value={planForm.tier}
                    onValueChange={(v) =>
                      setPlanForm((p) => ({ ...p, tier: v as PlanTier }))
                    }
                  >
                    <SelectTrigger
                      id="plan-tier"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="FREE">FREE</SelectItem>
                        <SelectItem value="PRO">PRO</SelectItem>
                        <SelectItem value="ULTIMATE">ULTIMATE</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="plan-tagline">Tagline</FieldLabel>
                  <Input
                    id="plan-tagline"
                    value={planForm.tagline}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, tagline: e.target.value }))
                    }
                    className={MODAL_INPUT_CLASS}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="plan-badge">Badge</FieldLabel>
                  <Input
                    id="plan-badge"
                    placeholder="সবচেয়ে জনপ্রিয়"
                    value={planForm.badgeText}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, badgeText: e.target.value }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Field>
                  <FieldLabel htmlFor="p-mo">Monthly (৳)</FieldLabel>
                  <Input
                    id="p-mo"
                    type="number"
                    min="0"
                    value={planForm.monthlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        monthlyTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-q">Quarterly (৳)</FieldLabel>
                  <Input
                    id="p-q"
                    type="number"
                    min="0"
                    value={planForm.quarterlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        quarterlyTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-yr">Yearly (৳)</FieldLabel>
                  <Input
                    id="p-yr"
                    type="number"
                    min="0"
                    value={planForm.yearlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        yearlyTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-lt">Lifetime (৳)</FieldLabel>
                  <Input
                    id="p-lt"
                    type="number"
                    min="0"
                    value={planForm.lifetimeTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        lifetimeTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="l-exam">Daily Exams</FieldLabel>
                  <Input
                    id="l-exam"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.dailyExamLimit}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        dailyExamLimit: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="l-ai">Daily AI</FieldLabel>
                  <Input
                    id="l-ai"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.dailyAiTutorLimit}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        dailyAiTutorLimit: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="l-ch">Daily Battles</FieldLabel>
                  <Input
                    id="l-ch"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.maxFriendChallengesPerDay}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        maxFriendChallengesPerDay: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <div className="grid gap-2.5 rounded-md border border-border bg-muted/35 p-3.5 sm:grid-cols-2">
                {[
                  {
                    key: "canAccessPremiumQuestionBank" as const,
                    label: "Premium Question Bank",
                  },
                  {
                    key: "canAccessDetailedAnalytics" as const,
                    label: "Detailed Analytics",
                  },
                  { key: "adFree" as const, label: "Ad-Free Mode" },
                  {
                    key: "canAccessPrioritySupport" as const,
                    label: "Priority Support",
                  },
                  { key: "isPopular" as const, label: "Highlight Popular" },
                ].map((flag) => (
                  <label
                    key={flag.key}
                    className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground"
                  >
                    <span>{flag.label}</span>
                    <Switch
                      checked={planForm[flag.key]}
                      onCheckedChange={(checked) =>
                        setPlanForm((p) => ({ ...p, [flag.key]: checked }))
                      }
                    />
                  </label>
                ))}
              </div>

              <Field>
                <FieldLabel htmlFor="plan-features">
                  Features (one per line)
                </FieldLabel>
                <Textarea
                  id="plan-features"
                  rows={4}
                  value={planForm.featuresText}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      featuresText: e.target.value,
                    }))
                  }
                  className={MODAL_TEXTAREA_CLASS}
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-md px-4 font-bold"
                onClick={() => setCreatePlanOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-9 rounded-md px-4 font-bold"
                disabled={savePlanMutation.isPending}
              >
                {savePlanMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                {editingPlan ? "Save Changes" : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Coupon Dialog */}
      <Dialog open={couponOpen} onOpenChange={setCouponOpen}>
        <DialogContent className="rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Promo Coupon</DialogTitle>
            <DialogDescription>
              Validated and redeemed atomically on the server.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              createCouponMutation.mutate()
            }}
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="c-code">Code</FieldLabel>
                  <Input
                    id="c-code"
                    placeholder="EID2026"
                    value={couponForm.code}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                    className={cn(MODAL_INPUT_CLASS, "font-mono")}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-type">Type</FieldLabel>
                  <Select
                    value={couponForm.discountType}
                    onValueChange={(v) =>
                      setCouponForm((c) => ({
                        ...c,
                        discountType: v as CouponDiscountType,
                      }))
                    }
                  >
                    <SelectTrigger
                      id="c-type"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="PERCENT">Percentage (%)</SelectItem>
                        <SelectItem value="FIXED_PAISA">
                          Fixed Taka (৳)
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="c-title">Title</FieldLabel>
                <Input
                  id="c-title"
                  placeholder="ঈদ স্পেশাল ২০% ডিসকাউন্ট"
                  value={couponForm.title}
                  onChange={(e) =>
                    setCouponForm((c) => ({ ...c, title: e.target.value }))
                  }
                  className={MODAL_INPUT_CLASS}
                  required
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="c-val">
                    {couponForm.discountType === "PERCENT"
                      ? "Percent (%)"
                      : "Amount (৳)"}
                  </FieldLabel>
                  <Input
                    id="c-val"
                    type="number"
                    min="1"
                    max={
                      couponForm.discountType === "PERCENT" ? "100" : undefined
                    }
                    value={couponForm.discountValue}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        discountValue: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-min">Min Order (৳)</FieldLabel>
                  <Input
                    id="c-min"
                    type="number"
                    min="0"
                    value={couponForm.minOrderTaka}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        minOrderTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-cap">Max Cap (৳)</FieldLabel>
                  <Input
                    id="c-cap"
                    type="number"
                    min="1"
                    placeholder="No cap"
                    value={couponForm.maxDiscountTaka}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxDiscountTaka: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="c-max">Total Uses</FieldLabel>
                  <Input
                    id="c-max"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={couponForm.maxRedemptions}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxRedemptions: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-user">Per User</FieldLabel>
                  <Input
                    id="c-user"
                    type="number"
                    min="1"
                    value={couponForm.maxPerUser}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxPerUser: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-exp">Expires</FieldLabel>
                  <Input
                    id="c-exp"
                    type="date"
                    value={couponForm.expiresAt}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        expiresAt: e.target.value,
                      }))
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-md px-4 font-bold"
                onClick={() => setCouponOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-9 rounded-md px-4 font-bold"
                disabled={createCouponMutation.isPending}
              >
                {createCouponMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                Create Coupon
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
